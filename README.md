# Pageflow

本機 PWA。把 EPUB、PDF、TXT 拆成一段一段，做成可滑動的閱讀串。書與進度存在你的瀏覽器。備份可存進 iPhone「檔案」裡的 iCloud 雲碟。

## iPhone

1. 用 **Safari** 打開網站。iPhone 的 Chrome 不能「加入主畫面」。
2. 點底部分享，選「加入主畫面」。
3. 從主畫面的 Pageflow 打開。

加到主畫面之後，資料會跟 Safari 分頁分開存，比較不容易被 iOS 清掉。還是請定期備份。

## iCloud 能做與不能做的事

PWA 不能在背景自動寫入 iCloud。Pageflow 拆成兩層：

**書檔**放在 iCloud 雲碟。匯入時從「檔案」選那些 EPUB / PDF / TXT。原檔仍在雲碟。

**進度、喜歡、筆記、正文副本**存在本機 IndexedDB。要換機或怕被清掉時，用選單「備份到 iCloud」。

備份步驟：

1. 選單 → 備份到 iCloud。
2. 分享選單選「儲存到檔案」。
3. 位置選 iCloud 雲碟。建議建一個 Pageflow 資料夾。
4. 換裝置時選「從檔案還原」，打開 `pageflow-backup-….json`。舊的 `ye-liu-backup-….json` 也可以。

在 Mac 上下載的備份檔，丟進同一層 iCloud 雲碟即可。

封面優先用 EPUB 內建圖。沒有圖時，會向 [Open Library Covers](https://openlibrary.org/dev/docs/api/covers) 查書名。查不到就用書名畫書衣。不會爬書店。

## 本機執行

在專案目錄：

```bash
python3 -m http.server 8766
```

打開 http://127.0.0.1:8766 。Service Worker 需要 http(s) 來源，不要用 `file://`。

iPhone 實機要用 HTTPS。本機可用 Cloudflare Tunnel 或部署到 Workers。

## 部署到 Cloudflare Workers

這是靜態網站：

```bash
npx wrangler deploy --assets=./ --name pageflow
```

打開印出的 `*.workers.dev` 網址。用 iPhone Safari 打開後再加入主畫面。

## 閱讀字型

選單「閱讀設定」可改正文的字型。介面選單仍用系統字。本專案不把字型檔放進 repo。第一次選用時才下載，之後由 Service Worker 快取。

### jf open 粉圓（Huninn）

來源：[justfont/open-huninn-font](https://github.com/justfont/open-huninn-font)

Copyright (c) 2020–2024 justfont Co., LTD.，保留名稱 `open huninn`、`huninn`。漢字部分源自 [Kosugi Maru](https://github.com/fontworks-fonts/KosugiMaru)（Apache-2.0）。另含 Varela Round 與 MOTOYA Kosugi Maru 成分。

以 [SIL Open Font License 1.1](https://openfontlicense.org/) 釋出。第一次選用會從 jsDelivr 下載 `jf-openhuninn-2.1.ttf`（約 5 MB）。

### 源樣明體（GenYoMin TW）

來源：[ButTaiwan/genyo-font](https://github.com/ButTaiwan/genyo-font)

ButTaiwan 基於思源宋體（Source Han Serif）改作。以 SIL Open Font License 1.1 釋出。第一次選用會從 jsDelivr 下載 `GenYoMin2TW-R.otf`（TW Regular，約 16 MB）。

### SIL OFL 1.1 你能做與不能做的事

兩套字型都適用同一套條款：

- 可免費使用、研究、改作、嵌入與散布，包含商業使用。
- 不可把字型檔本身當成商品賣。
- 可把字型與軟體綁在一起散布或販售。散布字型時須附上版權聲明與 OFL 全文（獨立檔、檔頭或可讀的 metadata 皆可）。
- 改作後仍須用 OFL。不可改用其他授權。
- 改作不可用保留名稱當呈現給使用者的主名稱，除非原作者書面同意。
- 用這些字寫出來的文件、網頁、書籍不受 OFL 限制。
- 字型依「現況」提供，無擔保。

授權全文：[openfontlicense.org](https://openfontlicense.org/)，或各字型專案的 LICENSE。Pageflow 只載入未改作的原檔，沒有改名、沒有再散布二進位檔。

## 授權

Pageflow 程式碼為 MIT。見 [LICENSE](LICENSE)。閱讀字型見上一節，不是 MIT。
