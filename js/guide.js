const posts = [
  {
    chapter: "開始",
    text: "Pageflow 把 EPUB、PDF、TXT 拆成一段一段，做成可滑動的閱讀串。書檔只在你這台裝置解析，不經過我們的伺服器。這本說明會一直留在書架，可隨時刪。",
  },
  {
    chapter: "裝到 iPhone",
    text: "用 Safari 打開這個網站（Chrome 在 iPhone 上無法加到主畫面）。點底部分享按鈕，選「加入主畫面」，再點右上角「加入」。從主畫面的圖示打開，就是離線也能讀的 PWA。",
  },
  {
    chapter: "匯入書",
    text: "點中央的「＋」。在檔案選擇器選「瀏覽」，進 iCloud 雲碟或「下載項目」。選 EPUB、PDF 或 TXT。匯入後正文會複製進本機書庫；原本的書檔仍在你放的地方。",
  },
  {
    chapter: "封面",
    text: "EPUB 會優先用書檔裡的封面。沒有封面時，會向 Open Library 的公開封面接口查一次書名。查不到就用書名畫一張書衣。不會去爬書店網站。",
  },
  {
    chapter: "iCloud 能做什麼",
    text: "網頁 PWA 不能在背景自動寫入 iCloud。可行的做法是：書檔放在 iCloud 雲碟，用「檔案」匯入；閱讀進度、喜歡、筆記用選單「備份到 iCloud」存成 JSON。",
  },
  {
    chapter: "備份到 iCloud",
    text: "打開選單，點「備份到 iCloud」。iPhone 會跳出分享選單。選「儲存到檔案」，位置選 iCloud 雲碟裡的資料夾，例如 Pageflow。換手機時用「從檔案還原」再選這份 JSON。",
  },
  {
    chapter: "從檔案還原",
    text: "選單裡的「從檔案還原」會打開檔案選擇器。選 iCloud 雲碟中的 pageflow-backup-….json。舊檔 ye-liu-backup-….json 也可以。還原會合併書架、進度、喜歡和筆記。書的正文在備份裡，不必再匯入同一本，除非你當時沒備份成功。",
  },
  {
    chapter: "為什麼要加到主畫面",
    text: "只在 Safari 分頁讀的話，iOS 比較容易清掉網站資料。加到主畫面之後，資料會進獨立儲存。還是請定期備份到 iCloud，換機或清 App 才找得回來。",
  },
  {
    chapter: "閱讀方式",
    text: "「為你推薦」會從各書抽出段落穿插。「已關注」只顯示你按過關注的書。「依序讀」從上次停下的地方接著。點「讀原文」會跳到那本書的依序讀。",
  },
  {
    chapter: "書架上的已讀進度",
    text: "「我的書架」會顯示每本書讀了多少。順序閱讀時，段落進到畫面就算讀過。在「為你推薦」對一段點愛心或收藏，也算這本書讀到該段。百分比只會往前加，跳回前面不會變少。點書架仍從上次停下的位置接著讀。讀完的書不會出現在「順序閱讀」和「已關注」。為你推薦在一個半月內最多再抽出兩段。",
  },
  {
    chapter: "隱私",
    text: "解析與儲存在瀏覽器的 IndexedDB。備份檔只在你按分享或下載時離開裝置。查封面時才會向 Open Library 送書名與作者。沒有帳號，沒有雲端書櫃。",
  },
  {
    chapter: "正文的字型",
    text: "選單打開「閱讀設定」，可改字號和正文的字型。系統＝手機內建字。粉圓＝justfont 的 jf open 粉圓（Huninn）。源樣＝ButTaiwan 的源樣明體 TW Regular。介面選單仍用系統字。只有段落正文和筆記會換成你選的字。第一次選粉圓會下載約 5 MB。第一次選源樣會下載約 16 MB。之後由本機快取。",
  },
  {
    chapter: "字型授權",
    text: "粉圓與源樣明體都以 SIL Open Font License 1.1 釋出。你可以免費使用、研究、改作、嵌入與散布，包含商業使用。你不能把字型檔本身當成商品賣。改作後仍須用同一授權。也不可用保留名稱當改作的主名稱，除非原作者書面同意。粉圓的保留名稱是 open huninn 與 huninn。用這些字寫出來的文章不受 OFL 限制。粉圓：github.com/justfont/open-huninn-font。源樣明體：github.com/ButTaiwan/genyo-font。授權全文：openfontlicense.org。",
  },
];

export const GUIDE_ID = "guide";

export function guidePayload() {
  const now = Date.now();
  const book = {
    id: GUIDE_ID,
    title: "How to use Pageflow",
    author: "Pageflow",
    cover: "",
    format: "guide",
    fileName: "guide",
    created: now,
    postCount: posts.length,
  };
  const rows = posts.map((p, seq) => ({
    id: `${GUIDE_ID}:${seq}`,
    bookId: GUIDE_ID,
    chapter: p.chapter,
    seq,
    text: p.text,
  }));
  return { book, posts: rows };
}
