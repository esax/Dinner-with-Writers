# 文豪の食卓 / Dinner with Writers

文豪が通った飲食店を地図で見る静的サイトです。姉妹サイトは [首相的餐桌 / PM-Table](https://github.com/esax/PM-Table) です。

画面の言語は日本語（既定）、簡体字中国語、繁体字中国語です。サイト名はどの言語でも「文豪の食卓」です。起動画面にだけ、小さな副題として Dinner with Writers を出します。

## 公開

GitHub Pages: [https://esax.github.io/Dinner-with-Writers/](https://esax.github.io/Dinner-with-Writers/)

`main` への push で `.github/workflows/pages.yml` がサイトを公開します。ビルド作業はありません。

このリポジトリで Pages がまだ有効でない場合は、リポジトリの **Settings → Pages** を開き、**Build and deployment** の **Source** を **GitHub Actions** にしてください。そのあと Actions の “Deploy GitHub Pages” を実行するか、`main` に push します。

## 手元で見る

リポジトリのルートで静的サーバを起動します。

```bash
python3 -m http.server 8080
```

`http://localhost:8080/` を開きます。パスは相対なので、`/Dinner-with-Writers/` の下でも同じファイルで動きます。

## データ

データは次の3つの JSON です。文豪や店を足すときは、このファイルだけを増やします。

| ファイル | 内容 |
| --- | --- |
| `data/writers.json` | 文豪。名前（日本語・簡体字・繁体字）、読み、生没年、肖像の id |
| `data/restaurants.json` | 店。名前、住所、緯度経度、料理の種類、営業中か閉店か、任意の食べログ URL |
| `data/visits.json` | 文豪と店のつながり。時期または年、食べたもの、3言語の短いメモ、出典 |

出典には、ページの題と URL、または『断腸亭日乗』のような書誌を書きます。確認できた事実だけを入れてください。

### 文豪を1人足す

1. `data/writers.json` に1件追加する。`id` は英小文字の短い名前にする（例: `soseki`）。
2. 肖像写真から 24×24 のドット絵を作る。

```bash
python3 tools/make_portrait.py \
  --src tools/sources/soseki.jpg \
  --out assets/pixel24/soseki_24.png \
  --preview /tmp/soseki_preview.png \
  --data-uri
```

3. 出力された `<img class="px24" ...>` を `js/portraits.js` の `window.DW_PIXELS` に、同じ `id` で追加する。
4. その文豪が通った店を、下の手順で `restaurants.json` と `visits.json` に足す。

肖像は 24×24 です。細かく描き込む必要はなく、誰か分かる程度で足ります。表示は `image-rendering: pixelated` で拡大します。

写真の背景が白くない場合は、先に背景を白くしてからこの道具に渡します。荷風の肖像は、1927年のパブリックドメイン写真（Wikimedia Commons の `Kafū Nagai 1927.jpg`）を使っています。

### 店を1軒足す

1. `data/restaurants.json` に1件追加する。`id` は重複しない名前にする。
2. 住所から緯度経度を入れる。国土地理院の住所検索などが使えます。
3. `category` は `japanese` / `sushi` / `western` / `chinese` / `noodles` / `meat` / `cafe` / `other` のいずれか。
4. `status` は `open` か `closed`。閉店なら `closed` に年月を入れる。
5. 食べログのページがあれば `tabelog_url` に入れる。
6. `data/visits.json` に、文豪の `writer_id` と店の `restaurant_id` をつなぐ記録を追加する。`years` は年の絞り込みに使います。確認できた年だけを入れてください。

画面は記録の件数から年の範囲、文豪の一覧、店の一覧を組み立てます。件数が少ないあいだは「収録の店」として一覧を出し、記録が増えても同じ仕組みで足せます。

## 肖像の出典

- 永井荷風: Wikimedia Commons [Kafū Nagai 1927.jpg](https://commons.wikimedia.org/wiki/File:Kaf%C5%AB_Nagai_1927.jpg)。1927年刊『現代日本文学全集』によるパブリックドメイン写真。
