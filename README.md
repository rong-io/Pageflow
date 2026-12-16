# Pageflow

[中文](#pageflow) · [English](#english)

把 EPUB、PDF、TXT 拆成段落，做成可以一直滑的閱讀串。書和進度存在這台裝置的瀏覽器。備份可以存進 iPhone「檔案」裡的 iCloud。

Demo：[page-stream.rong-io.workers.dev](https://page-stream.rong-io.workers.dev)

![為你推薦](docs/screenshots/feed.png)

「為你推薦」從各書抽段穿插。「已關注」只顯示你關注、還沒讀完的書。「順序閱讀」從上次停下的地方接著。

![我的書架](docs/screenshots/shelf.png)

書架上每一本會標已讀百分比。讀完的書不會出現在「順序閱讀」和「已關注」。為你推薦在一個半月內，同一本最多再抽出兩段。

![閱讀設定](docs/screenshots/settings.png)

選單「閱讀設定」可改字號。正文可換成粉圓或源樣明體。選單本身仍用系統字。

## 使用

### 本機

在專案目錄執行：

```bash
python3 -m http.server 8766
```

用瀏覽器打開 http://127.0.0.1:8766 。Service Worker 需要 http(s) 來源，不要用 `file://`。

### iPhone

用 **Safari** 打開 [page-stream.rong-io.workers.dev](https://page-stream.rong-io.workers.dev)。iPhone 上的 Chrome 不能加入主畫面。

1. 點底部分享，選「加入主畫面」
2. 從主畫面的 Pageflow 打開

加到主畫面之後，資料會跟 Safari 分頁分開存，比較不容易被 iOS 清掉。還是請定期備份。

## 備份與 iCloud

網頁 PWA 不能在背景自動寫入 iCloud。Pageflow 拆成兩層：

**書檔**放在 iCloud。匯入時從「檔案」選 EPUB、PDF 或 TXT。原檔仍在 iCloud。

**進度、喜歡、筆記、正文副本**存在本機 IndexedDB。換機或怕被清掉時，用選單「備份到 iCloud」。

1. 選單 → 備份到 iCloud
2. 分享選單選「儲存到檔案」
3. 位置選 iCloud 雲碟。建議建一個 Pageflow 資料夾
4. 換裝置時選「從檔案還原」，打開 `pageflow-backup-….json`。舊檔 `ye-liu-backup-….json` 也可以

在 Mac 上下載的備份，丟進同一層 iCloud 雲碟即可。

## 授權

程式碼為 MIT。見 [LICENSE](LICENSE)。

閱讀字型以 [SIL Open Font License 1.1](https://openfontlicense.org/) 釋出。可免費使用、改作、嵌入。不可把字型檔當成商品賣。改作後仍須同一授權。用這些字寫出來的文章不受 OFL 限制。本專案不把字型檔放進 repo。第一次選用才下載。

### jf open 粉圓（Huninn）

來源：[justfont/open-huninn-font](https://github.com/justfont/open-huninn-font)

Copyright (c) 2020–2024 justfont Co., LTD. Reserved Font Names: `open huninn`, `huninn`. 漢字部分源自 [Kosugi Maru](https://github.com/fontworks-fonts/KosugiMaru)（Apache-2.0）。另含 Varela Round 與 MOTOYA Kosugi Maru 成分。第一次選用會從 jsDelivr 下載 `jf-openhuninn-2.1.ttf`（約 5 MB）。

### 源樣明體（GenYoMin TW）

來源：[ButTaiwan/genyo-font](https://github.com/ButTaiwan/genyo-font)

ButTaiwan 基於思源宋體（Source Han Serif）改作。第一次選用會從 jsDelivr 下載 `GenYoMin2TW-R.otf`（TW Regular，約 16 MB）。

---

# English

Pageflow splits EPUB, PDF, and TXT files into short passages and shows them as a scrollable feed. Books and progress stay in the browser on this device. You can save a backup to iCloud through the iPhone Files app.

Try it: [page-stream.rong-io.workers.dev](https://page-stream.rong-io.workers.dev). Visitors see an empty library, not yours. Each person’s books stay in their own browser.

![For You feed](docs/screenshots/feed.png)

**For You** mixes passages from different books. **Following** shows books you follow that you have not finished. **Read in order** continues from where you stopped.

![Shelf](docs/screenshots/shelf.png)

The shelf shows how far you have read. Finished books leave **Read in order** and **Following**. In **For You**, a finished book appears at most twice in a month and a half.

![Reading settings](docs/screenshots/settings.png)

**Reading settings** change type size. Body text can use Huninn or GenYoMin. Menus stay on the system font.

## Use

### Local

From the project directory:

```bash
python3 -m http.server 8766
```

Open http://127.0.0.1:8766 . The service worker needs an http(s) origin. Do not use `file://`.

### iPhone

Open [page-stream.rong-io.workers.dev](https://page-stream.rong-io.workers.dev) in **Safari**. Chrome on iPhone cannot add it to the Home Screen.

1. Tap Share, then Add to Home Screen
2. Open Pageflow from the Home Screen

Home Screen storage is separate from a Safari tab, so iOS is less likely to wipe it. Still back up now and then.

## Backup and iCloud

A web PWA cannot write to iCloud in the background. Pageflow uses two layers:

**Book files** live in iCloud. Import EPUB, PDF, or TXT from Files. The originals stay in iCloud.

**Progress, likes, notes, and the text copy** live in IndexedDB on this device. Use **Backup to iCloud** in the menu before you switch phones or if you worry iOS will clear the site.

1. Menu → Backup to iCloud
2. In the share sheet, choose Save to Files
3. Pick iCloud Drive. A Pageflow folder helps
4. On the new device, choose Restore from file and open `pageflow-backup-….json`. Older `ye-liu-backup-….json` files work too

A backup downloaded on a Mac can sit in the same iCloud Drive folder.

## License

The app code is MIT. See [LICENSE](LICENSE).

The reading fonts are [SIL Open Font License 1.1](https://openfontlicense.org/). You may use, modify, and embed them. You may not sell the font files as a product. Derivatives must stay under OFL. Documents you write with the fonts are not under OFL. This repo does not vendor the font files. They download on first use.

### jf open Huninn

Source: [justfont/open-huninn-font](https://github.com/justfont/open-huninn-font)

Copyright (c) 2020–2024 justfont Co., LTD. Reserved Font Names: `open huninn`, `huninn`. Hanzi derives from [Kosugi Maru](https://github.com/fontworks-fonts/KosugiMaru) (Apache-2.0), with Varela Round and MOTOYA Kosugi Maru. First use downloads `jf-openhuninn-2.1.ttf` from jsDelivr (about 5 MB).

### GenYoMin TW

Source: [ButTaiwan/genyo-font](https://github.com/ButTaiwan/genyo-font)

A Source Han Serif derivative by ButTaiwan. First use downloads `GenYoMin2TW-R.otf` (TW Regular, about 16 MB) from jsDelivr.
