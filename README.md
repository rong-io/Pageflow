# Pageflow
把 EPUB、PDF、TXT 拆成一段一段，做成可滑動的閱讀串。書與進度存在你的瀏覽器。備份可存進 iPhone「檔案」裡的 iCloud。

## Use
### 本機執行

在專案目錄：

```bash
python3 -m http.server 8766
```

打開 http://127.0.0.1:8766 。Service Worker 需要 http(s) 來源，不要用 `file://`。

### iPhone

1. 用 **Safari** 打開網站（需自行另外部屬）
2. 點底部分享，選「加入主畫面」
3. 從主畫面的 Pageflow 打開

加到主畫面之後，資料會跟 Safari 分頁分開存，比較不容易被 iOS 清除，但還是請定期備份。

## Notice

PWA 不能在背景自動寫入 iCloud。Pageflow 拆成兩層：

**書檔**放在 iCloud。匯入時從「檔案」選那些 EPUB / PDF / TXT。原檔仍在iCloud。

**進度、喜歡、筆記、正文副本**存在本機 IndexedDB。要換機或怕被清掉時，用選單「備份到 iCloud」。

備份步驟：

1. 選單 → 備份到 iCloud
2. 分享選單選「儲存到檔案」
3. 位置選 iCloud 雲碟。建議建一個 Pageflow 資料夾
4. 換裝置時選「從檔案還原」，打開 `pageflow-backup-….json`。舊的 `ye-liu-backup-….json` 也可以

在 Mac 上下載的備份檔，丟進同一層 iCloud 雲碟即可。

## License
MIT. See [LICENSE](LICENSE).
jf open 粉圓（Huninn）

### Fonts
#### jf open 粉圓（Huninn）

來源：[justfont/open-huninn-font](https://github.com/justfont/open-huninn-font)

Copyright (c) 2020–2024 justfont Co., LTD.，保留名稱 `open huninn`、`huninn`。漢字部分源自 [Kosugi Maru](https://github.com/fontworks-fonts/KosugiMaru)（Apache-2.0）。另含 Varela Round 與 MOTOYA Kosugi Maru 成分。

以 [SIL Open Font License 1.1](https://openfontlicense.org/) 釋出。第一次選用會從 jsDelivr 下載 `jf-openhuninn-2.1.ttf`（約 5 MB）。

#### 源樣明體（GenYoMin TW）

來源：[ButTaiwan/genyo-font](https://github.com/ButTaiwan/genyo-font)

ButTaiwan 基於思源宋體（Source Han Serif）改作。以 SIL Open Font License 1.1 釋出。第一次選用會從 jsDelivr 下載 `GenYoMin2TW-R.otf`（TW Regular，約 16 MB）。