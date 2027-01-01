/* Pixel splash: a writer at a low desk, steam, and a calico cat behind the garden wall. */
(() => {
  const canvas = document.getElementById("splash-scene");
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext("2d");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

  const WRITE = 3.6;
  const LOOK = 1.8;
  const CYCLE = WRITE + LOOK;

  const C = {
    wall: "#f4e6cc",
    wallShade: "#ead7b6",
    sky: "#f7e7c2",
    leaf: "#7fb56f",
    leafDark: "#5e9658",
    wallOut: "#d7be96",
    wallTop: "#f0e0c2",
    wood: "#b8884e",
    woodDark: "#8d6234",
    tatami: "#e6d4a2",
    tatamiAlt: "#dcc890",
    line: "#cbb57a",
    ink: "#3b2c22",
    hair: "#2a221c",
    kimono: "#4f7384",
    kimonoDark: "#3d5c6b",
    skin: "#e4bc9a",
    desk: "#c49255",
    deskDark: "#9a6c38",
    bowl: "#fffaf2",
    rim: "#c46b4a",
    broth: "#efd09a",
    steam: "#ffffff",
    paper: "#fffdf8",
    bottle: "#31465f",
    books: ["#c46b4a", "#5f8f78", "#d08a4c", "#6d628f", "#b7812e", "#8a6232"]
  };

  let W = 180;
  let H = 320;
  let u = 3;
  let g = 1;
  let raf = 0;
  let start = 0;
  let paused = false;

  function fit() {
    const cssW = Math.max(1, canvas.clientWidth || window.innerWidth);
    const cssH = Math.max(1, canvas.clientHeight || window.innerHeight);
    // Same scene scale as before, drawn on a grid about twice as fine.
    const coarse = Math.max(2, Math.round(Math.min(cssW / 120, cssH / 200)));
    u = Math.max(1, coarse / 2);
    g = coarse / u;
    W = Math.ceil(cssW / u);
    H = Math.ceil(cssH / u);
    canvas.width = W;
    canvas.height = H;
    ctx.imageSmoothingEnabled = false;
  }

  function gp(n) {
    return n * g;
  }

  function px(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
  }

  function ease(v) {
    const t = Math.max(0, Math.min(1, v));
    return t * t * (3 - 2 * t);
  }

  function phase(t) {
    const uTime = ((t % CYCLE) + CYCLE) % CYCLE;
    if (uTime < WRITE) {
      const settle = uTime < 0.4 ? 1 - ease(uTime / 0.4) : 0;
      return { writing: true, headUp: settle, cat: ease(Math.min(1, uTime / 1.05)), hand: uTime };
    }
    const v = uTime - WRITE;
    return { writing: false, headUp: ease(Math.min(1, v / 0.4)), cat: 1 - ease(Math.min(1, v / 0.85)), hand: 0 };
  }

  function drawCat(x, y, s) {
    const white = "#fffaf2";
    const orange = "#e08a3c";
    const black = "#3a322c";
    px(x + 3 * s, y + 4 * s, 10 * s, 4 * s, white);
    px(x + 5 * s, y + 4 * s, 3 * s, 3 * s, orange);
    px(x + 9 * s, y + 5 * s, 3 * s, 2 * s, black);
    px(x + 12 * s, y + 2 * s, 5 * s, 5 * s, white);
    px(x + 12 * s, y + 2 * s, 2 * s, 2 * s, orange);
    px(x + 15 * s, y + 3 * s, 2 * s, 2 * s, black);
    px(x + 12 * s, y, 2 * s, 2 * s, orange);
    px(x + 15 * s, y, 2 * s, 2 * s, black);
    px(x + 16 * s, y + 4 * s, s, s, C.ink);
    px(x, y + 3 * s, 3 * s, 2 * s, orange);
    px(x - s, y + s, 2 * s, 2 * s, black);
    px(x + 4 * s, y + 8 * s, 2 * s, 2 * s, white);
    px(x + 10 * s, y + 8 * s, 2 * s, 2 * s, black);
  }

  function drawHair(cx, seatY, s, drop, shorter) {
    const top = seatY - 20 * s + drop;
    const headTop = seatY - 18 * s + drop;
    const headH = 7 * s - shorter;
    // Same head outline, seen from behind, with scalp showing through thin hair.
    px(cx - 5 * s, headTop, 10 * s, headH, C.skin);
    px(cx - 3 * s, top, 6 * s, 3 * s, C.skin);
    // Sides and nape stay covered. The crown is thin, with scalp showing through.
    px(cx - 5 * s, headTop, 2 * s, headH, C.hair);
    px(cx + 3 * s, headTop, 2 * s, headH, C.hair);
    px(cx - 4 * s, headTop + headH - 2 * s, 8 * s, 2 * s, C.hair);
    px(cx - 3 * s, top, 2 * s, 3 * s, C.hair);
    px(cx + s, top, 2 * s, 3 * s, C.hair);
    px(cx - s, top + s, 2 * s, s, C.hair);
    px(cx - 3 * s, headTop + s, 2 * s, s, C.hair);
    px(cx + s, headTop + s, 2 * s, s, C.hair);
    px(cx - 2 * s, headTop + 2 * s, s, s, C.hair);
    px(cx + s, headTop + 3 * s, s, s, C.hair);
  }

  function drawWriter(cx, seatY, s, headUp, hand, writing, brushX, brushY) {
    const tilt = Math.max(0, Math.min(1, headUp));
    // Writing stays hunched. Looking up straightens the shoulders by one pixel.
    const lift = Math.round(tilt * s);
    // Pivot at the neck: hair shifts down and the head reads a pixel shorter.
    const drop = Math.round(tilt * s);
    const shorter = tilt >= 0.5 ? s : 0;

    px(cx - 6 * s, seatY - 12 * s - lift, 12 * s, 12 * s + lift, C.kimono);
    px(cx - 4 * s, seatY - 10 * s - lift, 8 * s, 8 * s, C.kimonoDark);
    drawHair(cx, seatY, s, drop, shorter);
    px(cx - 8 * s, seatY - 8 * s - lift, 4 * s, 2 * s, C.kimono);

    const swing = writing ? Math.round(Math.sin(hand * 7.2) * s) : 0;
    px(cx + 4 * s, seatY - 9 * s - lift + swing, 5 * s, 2 * s, C.kimono);
    px(cx + 8 * s, seatY - 9 * s - lift + swing, 2 * s, 2 * s, C.skin);
    px(brushX, brushY + swing, s, 4 * s, C.ink);
  }

  function drawBowl(bx, by, s, t) {
    // Same bowl drawing, scaled to about the writer's head.
    px(bx, by, 9 * s, 5 * s, C.bowl);
    px(bx + s, by + s, 7 * s, 2 * s, C.broth);
    px(bx, by, 9 * s, s, C.rim);
    px(bx + s, by + 5 * s, 7 * s, s, "#eadcc8");
    for (let i = 0; i < 3; i++) {
      const rise = (t * 0.22 + i * 1.35) % 4.4;
      if (rise > 3.6) continue;
      const dx = [1, 4, 7][i] + Math.round(Math.sin(t * 0.35 + i * 1.4));
      const dy = -2 - Math.round(rise * 1.5);
      px(bx + dx * s, by + dy * s, s, 2 * s, C.steam);
    }
  }

  function drawScene(t) {
    const still = reduce.matches;
    const p = still ? { writing: true, headUp: 0, cat: 1, hand: 0.45 } : phase(t);
    const steamT = still ? 0.6 : t;

    px(0, 0, W, H, C.wall);

    const floorY = Math.round(H * 0.64);
    const winW = Math.round(W * 0.78);
    const winH = Math.round(H * 0.26);
    const winX = Math.round((W - winW) / 2);
    const winY = Math.round(H * 0.28);

    px(0, floorY - gp(2), W, gp(2), C.wallShade);
    px(winX, winY, winW, winH, C.sky);
    px(winX + gp(3), winY + gp(4), gp(8), gp(5), C.leaf);
    px(winX + gp(10), winY + gp(3), gp(6), gp(4), C.leafDark);
    px(winX + winW - gp(16), winY + gp(6), gp(10), gp(5), C.leaf);

    const ledge = winY + winH - gp(8);
    const catS = Math.max(1, Math.round(W / 72));
    // Head faces right. Hidden, the head stays behind the left window frame.
    const catY = ledge - 7 * catS;
    const hiddenX = winX - 18 * catS;
    const peekX = winX - 8 * catS;
    const catX = Math.round(hiddenX + (peekX - hiddenX) * p.cat);
    ctx.save();
    ctx.beginPath();
    ctx.rect(winX, winY, winW, winH);
    ctx.clip();
    drawCat(catX, catY, catS);
    ctx.restore();

    px(winX, ledge, winW, gp(8), C.wallOut);
    px(winX, ledge, winW, gp(2), C.wallTop);

    px(winX - gp(2), winY - gp(2), winW + gp(4), gp(2), C.woodDark);
    px(winX - gp(2), winY + winH, winW + gp(4), gp(2), C.woodDark);
    px(winX - gp(2), winY, gp(2), winH, C.woodDark);
    px(winX + winW, winY, gp(2), winH, C.woodDark);
    for (let i = 1; i < 4; i++) px(winX + Math.round((winW / 4) * i), winY, Math.max(1, Math.round(g)), winH, C.wood);
    px(winX, winY + Math.round(winH / 2), winW, Math.max(1, Math.round(g)), C.wood);

    px(0, floorY, W, H - floorY, C.tatami);
    const row = Math.max(gp(8), Math.round(H * 0.035));
    for (let y = floorY; y < H; y += row) px(0, y, W, Math.max(1, Math.round(g)), C.line);
    const col = Math.max(gp(16), Math.round(W / 5));
    for (let x = 0; x < W; x += col) px(x, floorY, Math.max(1, Math.round(g)), H - floorY, C.tatamiAlt);

    let s = Math.max(2, Math.round(W / 78));
    let deskW = 46 * s;
    while (s > 2 && deskW + 18 * s > W - 4) {
      s -= 1;
      deskW = 46 * s;
    }
    const deskX = Math.round((W - deskW) / 2) - 2 * s;
    const deskY = floorY - 12 * s;
    const topH = 6 * s;

    // bookshelf and ink, right of the desk
    const shelfX = Math.min(W - 16 * s, deskX + deskW + 2 * s);
    const shelfY = deskY - 14 * s;
    px(shelfX, shelfY, 14 * s, 22 * s, C.wood);
    px(shelfX + s, shelfY + s, 12 * s, 20 * s, "#f7edd8");
    px(shelfX, shelfY + 8 * s, 14 * s, s, C.woodDark);
    px(shelfX, shelfY + 15 * s, 14 * s, s, C.woodDark);
    for (let i = 0; i < 4; i++) {
      px(shelfX + s + i * 3 * s, shelfY + 2 * s, 2 * s, 6 * s, C.books[i]);
      px(shelfX + 2 * s + i * 3 * s, shelfY + 9 * s, 2 * s, 6 * s, C.books[i + 2]);
    }
    px(shelfX + 5 * s, shelfY - 6 * s, 4 * s, 6 * s, C.bottle);
    px(shelfX + 6 * s, shelfY - 8 * s, 2 * s, 2 * s, C.woodDark);

    // wider, deeper low desk, drawn before the writer
    px(deskX, deskY, deskW, topH, C.desk);
    px(deskX, deskY + topH, deskW, s, C.deskDark);
    px(deskX + 2 * s, deskY + topH + s, 2 * s, 4 * s, C.deskDark);
    px(deskX + deskW - 4 * s, deskY + topH + s, 2 * s, 4 * s, C.deskDark);

    const cx = deskX + 28 * s;
    const paperX = cx - 7 * s;
    const paperY = deskY + 2 * s;
    px(paperX, paperY, 10 * s, 3 * s, C.paper);
    const brushX = paperX + 7 * s;
    const brushY = paperY - s;

    // viewer behind the writer: his back covers the near desk and part of the paper
    const seatY = deskY + topH + s;
    drawWriter(cx, seatY, s, p.headUp, p.hand, p.writing, brushX, brushY);

    // bowl on the desk top, to the writer's left, clear of his back
    const bx = deskX + 2 * s;
    const by = deskY + s;
    drawBowl(bx, by, s, steamT);
  }

  function frame(now) {
    if (!start) start = now;
    const splash = document.getElementById("splash");
    if (!splash || splash.hidden) return;
    if (!paused) drawScene((now - start) / 1000);
    raf = requestAnimationFrame(frame);
  }

  function startLoop() {
    cancelAnimationFrame(raf);
    start = 0;
    paused = false;
    fit();
    if (reduce.matches) drawScene(1.4);
    else raf = requestAnimationFrame(frame);
  }

  window.addEventListener("resize", startLoop);
  if (reduce.addEventListener) reduce.addEventListener("change", startLoop);
  window.addEventListener("dw-splash-dismiss", () => cancelAnimationFrame(raf));
  window.DW_SPLASH_DRAW = function (t) {
    paused = true;
    drawScene(t);
  };
  startLoop();
})();
