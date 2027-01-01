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
| `data/writers.json` | 文豪。名前（日本語・簡体字・繁体字）、読み、生没年、肖像の id、略歴、代表作、出典 |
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

3. 出力された `<img class="px24" ...>` を `js/portraits.js` の `window.DW_PIXELS` に、同じ `id` で追加する。肖像がまだ無い文豪は `portrait` を省略するか、`js/portraits.js` にその `id` を書かない。画面は共通の灰色の既定肖像（疑問符）を出す。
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

画面は記録の件数から年の範囲、文豪の一覧、TOP を組み立てます。TOP は、いま地図に出ている店を、文豪の人数と記録の件数が多い順に並べます。

## 収録

キナリノの記事「文豪が愛したお店」を出発点にし、日記・作品・店の公式情報など、記事以外の資料で確認できたつながりだけを入れています。

| 文豪 | 店 |
| --- | --- |
| 永井荷風 | 大黒家（閉店）、竹葉亭 銀座店 |
| 芥川龍之介 | 船橋屋 亀戸天神前本店 |
| 夏目漱石 | 竹葉亭（『吾輩は猫である』の言及）、羽二重団子（『吾輩は猫である』の芋坂の団子） |
| 泉鏡花 | 竹葉亭（『婦系図』の言及） |
| 池波正太郎 | 資生堂パーラー 銀座本店 |
| 三島由紀夫 | 新橋 末げん、かつ吉 水道橋店 |
| 川端康成 | かつ吉 水道橋店 |
| 坂口安吾 | 染太郎 |
| 村上春樹 | いもや 本店（閉店） |
| 太宰治 | 神谷バー（『人間失格』の電気ブラン） |
| 正岡子規 | 羽二重団子 |
| 司馬遼太郎 | 羽二重団子（『坂の上の雲』の言及） |
| 逢坂剛 | ラドリオ |

資生堂パーラーについて記事が挙げる永井荷風と谷崎潤一郎は、本人の日記や公式の記述では確認できなかったので、つないでいません。

## 肖像の出典

- 永井荷風: Wikimedia Commons [Kafū Nagai 1927.jpg](https://commons.wikimedia.org/wiki/File:Kaf%C5%AB_Nagai_1927.jpg)。1927年刊『現代日本文学全集』によるパブリックドメイン写真。
- 芥川龍之介: Wikimedia Commons [Akutagawa Ryūnosuke.jpg](https://commons.wikimedia.org/wiki/File:Akutagawa_Ry%C5%ABnosuke.jpg)。
- 夏目漱石、泉鏡花、正岡子規: 没後に著作権の保護期間を過ぎた写真から作成。
- 三島由紀夫: 1955年、土門拳撮影。Wikimedia Commons は、1957年より前に撮影された写真として日本でのパブリックドメインを示している。
- 川端康成: 1953年、土門拳撮影。写真集『風貌』（1953年）による。
- 坂口安吾: 1946年、林忠彦撮影。
- 太宰治: 1948年2月撮影、同年刊『太宰治全集』第1巻。
- 池波正太郎、司馬遼太郎、村上春樹、逢坂剛: 使える肖像写真がまだ無いため、共通の灰色の既定肖像（疑問符）を使う。
- 既定肖像: `assets/pixel24/default_24.png`。文豪に肖像が無いときの自動の代わり。
