#!/usr/bin/env python3
"""Build a 24x24 writer pixel portrait from a source photo.

Portraits on 文豪の食卓 are 24x24, fewer pixels than the 32x32 set used by
the sister site. A recognizable likeness is enough.

The pipeline:
- optional crop
- BOX (area-average) downscale to 24x24
- key a near-white or flat studio backdrop to a warm paper color
- small Median Cut palette, no dither
- nearest-neighbor preview for checking the likeness

Example:
    python3 tools/make_portrait.py \\
        --src tools/sources/kafu_1927_keyed.jpg \\
        --crop 0,0,860,980 \\
        --out assets/pixel24/kafu_24.png \\
        --preview /tmp/kafu_preview.png \\
        --data-uri
"""

from __future__ import annotations

import argparse
import base64
import io
from pathlib import Path

import numpy as np
from PIL import Image, ImageEnhance

SIZE = 24
# Warm paper backdrop, matching the light site palette.
BG = np.array([243, 230, 204], dtype=np.uint8)
INK = np.array([62, 46, 34], dtype=np.uint8)


def parse_crop(value: str) -> tuple[int, int, int, int]:
    parts = [int(p.strip()) for p in value.split(",")]
    if len(parts) != 4:
        raise argparse.ArgumentTypeError("crop must be left,top,right,bottom")
    return tuple(parts)  # type: ignore[return-value]


def crop_with_pad(src: Image.Image, crop: tuple[int, int, int, int] | None) -> Image.Image:
    if crop is None:
        return src.convert("RGB")
    left, top, right, bottom = crop
    w, h = right - left, bottom - top
    canvas = Image.new("RGB", (w, h), (255, 255, 255))
    src_box = (
        max(left, 0),
        max(top, 0),
        min(right, src.width),
        min(bottom, src.height),
    )
    if src_box[2] > src_box[0] and src_box[3] > src_box[1]:
        canvas.paste(src.convert("RGB").crop(src_box), (src_box[0] - left, src_box[1] - top))
    return canvas


def square_canvas(im: Image.Image) -> Image.Image:
    cw, ch = im.size
    side = max(cw, ch)
    canvas = Image.new("RGB", (side, side), (255, 255, 255))
    canvas.paste(im, ((side - cw) // 2, (side - ch) // 2))
    return canvas


def content_bbox(im: Image.Image, white_min: int = 246) -> tuple[int, int, int, int]:
    """Tight box around non-white pixels, with a small margin."""
    a = np.array(im.convert("RGB"))
    mask = np.any(a < white_min, axis=2)
    ys, xs = np.where(mask)
    if len(xs) == 0:
        return (0, 0, im.width, im.height)
    pad = 8
    left = max(0, int(xs.min()) - pad)
    top = max(0, int(ys.min()) - pad)
    right = min(im.width, int(xs.max()) + 1 + pad)
    bottom = min(im.height, int(ys.max()) + 1 + pad)
    return (left, top, right, bottom)


def grade(im: Image.Image) -> Image.Image:
    """Lift contrast so a small portrait still reads as a face."""
    im = ImageEnhance.Contrast(im).enhance(1.35)
    im = ImageEnhance.Brightness(im).enhance(1.04)
    im = ImageEnhance.Color(im).enhance(1.08)
    im = ImageEnhance.Sharpness(im).enhance(1.4)
    a = np.array(im).astype(np.float32)
    lum = 0.299 * a[:, :, 0] + 0.587 * a[:, :, 1] + 0.114 * a[:, :, 2]
    # Warm the grayscale photo toward ink-and-paper, without the dark navy grade.
    r = np.clip(a[:, :, 0] * 0.55 + lum * 0.42 + 18, 0, 255)
    g = np.clip(a[:, :, 1] * 0.42 + lum * 0.38 + 10, 0, 255)
    b = np.clip(a[:, :, 2] * 0.28 + lum * 0.22 + 6, 0, 255)
    dark = lum < 48
    r = np.where(dark, np.clip(r * 0.55 + 28, 0, 255), r)
    g = np.where(dark, np.clip(g * 0.50 + 20, 0, 255), g)
    b = np.where(dark, np.clip(b * 0.45 + 16, 0, 255), b)
    return Image.fromarray(np.stack([r, g, b], 2).astype(np.uint8))


def backdrop_mask(im: Image.Image) -> np.ndarray:
    a = np.array(im.convert("RGB")).astype(np.int16)
    lum = a.mean(axis=2)
    sat = a.max(axis=2) - a.min(axis=2)
    return (lum >= 236) & (sat <= 22)


def convert(
    src: Image.Image,
    crop: tuple[int, int, int, int] | None = None,
    colors: int = 16,
    trim: bool = True,
) -> Image.Image:
    im = crop_with_pad(src, crop)
    if trim:
        im = im.crop(content_bbox(im))
    im = square_canvas(im)
    bg_hi = backdrop_mask(im)
    graded = grade(im)
    small = graded.resize((SIZE, SIZE), Image.Resampling.BOX)
    bg_s = (
        np.array(
            Image.fromarray(bg_hi.astype(np.uint8) * 255).resize(
                (SIZE, SIZE), Image.Resampling.BOX
            )
        )
        > 96
    )
    a = np.array(small)
    a[bg_s] = BG
    small = Image.fromarray(a)
    if colors:
        small = small.quantize(
            colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE
        ).convert("RGB")
    a = np.array(small)
    a[bg_s] = BG
    return Image.fromarray(a)


def png_bytes(im: Image.Image) -> bytes:
    buf = io.BytesIO()
    im.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def data_uri_img(im: Image.Image) -> str:
    b64 = base64.b64encode(png_bytes(im)).decode("ascii")
    return (
        '<img class="px24" src="data:image/png;base64,'
        + b64
        + '" alt="" width="24" height="24" draggable="false" />'
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--src", required=True, type=Path, help="Source photo")
    parser.add_argument(
        "--crop",
        type=parse_crop,
        help="Optional crop box left,top,right,bottom in source pixels",
    )
    parser.add_argument("--out", required=True, type=Path, help="24x24 PNG output")
    parser.add_argument("--colors", type=int, default=16, help="Median Cut palette size")
    parser.add_argument(
        "--no-trim",
        action="store_true",
        help="Do not trim near-white margins before the square downscale",
    )
    parser.add_argument("--preview", type=Path, help="Optional 8x nearest-neighbor preview PNG")
    parser.add_argument("--data-uri", action="store_true", help="Print the portraits.js <img> snippet")
    args = parser.parse_args()

    src = Image.open(args.src).convert("RGB")
    portrait = convert(src, args.crop, colors=args.colors, trim=not args.no_trim)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    portrait.save(args.out, format="PNG", optimize=True)
    if args.preview:
        args.preview.parent.mkdir(parents=True, exist_ok=True)
        portrait.resize((SIZE * 8, SIZE * 8), Image.Resampling.NEAREST).save(args.preview)
    if args.data_uri:
        print(data_uri_img(portrait))


if __name__ == "__main__":
    main()
