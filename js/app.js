import * as db from "./db.js";
import { parseBook, fileHash } from "./parse.js";
import { generateCover } from "./cover.js";
import { shareOrDownload, toFile, readBackupFile, isIos, isStandalone } from "./backup.js";
import { GUIDE_ID, guidePayload } from "./guide.js";

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));
}

const state = {
  tab: "mix",
  books: [],
  likes: new Set(),
  saves: new Set(),
  follows: new Set(),
  progress: {},
  settings: { fontSize: 17 },
  seqBookId: null,
  feed: [],
  shown: 12,
  search: "",
  thread: null,
};

function toast(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => {
    el.hidden = true;
  }, 2800);
}

async function loadMeta() {
  state.books = (await db.listBooks()).sort((a, b) => b.created - a.created);
  state.likes = new Set(await db.metaGet("likes", []));
  state.saves = new Set(await db.metaGet("saves", []));
  state.follows = new Set(await db.metaGet("follows", []));
  state.progress = await db.metaGet("progress", {});
  state.settings = { fontSize: 17, ...(await db.metaGet("settings", {})) };
  document.documentElement.style.setProperty("--font-body", `${state.settings.fontSize}px`);
}

async function seedGuide() {
  if (await db.getBook(GUIDE_ID)) return;
  const { book, posts } = guidePayload();
  book.cover = generateCover(book.title, book.author);
  await db.putBook(book);
  await db.putPosts(posts);
  const follows = new Set(await db.metaGet("follows", []));
  follows.add(GUIDE_ID);
  await db.metaSet("follows", [...follows]);
}

async function pickMix(limit = 40) {
  const books = state.tab === "follow"
    ? state.books.filter((b) => state.follows.has(b.id))
    : state.books;
  if (!books.length) return [];
  const ids = [];
  for (const book of books) {
    const count = book.postCount || 0;
    if (!count) continue;
    const n = Math.min(8, count);
    const step = Math.max(1, Math.floor(count / n));
    const offset = Math.floor(Math.random() * step);
    for (let i = 0; i < n; i++) {
      const seq = Math.min(count - 1, offset + i * step);
      ids.push(`${book.id}:${seq}`);
    }
  }
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return db.getPostsByIds(ids.slice(0, limit));
}

async function pickSequential() {
  const bookId = state.seqBookId || state.books[0]?.id;
  if (!bookId) return [];
  state.seqBookId = bookId;
  const from = Number(state.progress[bookId] || 0);
  return db.postsAfter(bookId, from, 24);
}

async function rebuildFeed({ reset = true } = {}) {
  if (state.search.trim()) {
    state.feed = await db.searchPosts(state.search, 50);
  } else if (state.tab === "seq") {
    state.feed = await pickSequential();
  } else {
    state.feed = await pickMix(48);
  }
  if (reset) state.shown = 12;
  renderFeed();
  renderChrome();
}

function bookMap() {
  return new Map(state.books.map((b) => [b.id, b]));
}

function renderChrome() {
  $$("[data-tab]").forEach((btn) => {
    btn.setAttribute("aria-current", btn.dataset.tab === state.tab ? "page" : "false");
    btn.classList.toggle("on", btn.dataset.tab === state.tab);
  });
  const hint = $("#install-hint");
  if (hint) hint.hidden = !(isIos() && !isStandalone());
  const seqLabel = $("#seq-book");
  if (seqLabel) {
    const book = state.books.find((b) => b.id === state.seqBookId);
    seqLabel.textContent = state.tab === "seq" && book ? book.title : "";
    seqLabel.hidden = state.tab !== "seq" || !book;
  }
  const chip = $("#search-chip");
  if (chip) {
    chip.hidden = !state.search;
    chip.textContent = state.search ? `搜尋「${state.search}」點此清除` : "";
  }
  $("#search-input").value = state.search;
  const last = state.settings.lastBackupAt;
  const backupMeta = $("#backup-meta");
  if (backupMeta) {
    backupMeta.textContent = last
      ? `上次備份 ${new Date(last).toLocaleString("zh-Hant")}`
      : "還沒備份過。換機前請先備份。";
  }
}

function card(post, books) {
  const book = books.get(post.bookId);
  if (!book) return "";
  const liked = state.likes.has(post.id);
  const saved = state.saves.has(post.id);
  const followed = state.follows.has(book.id);
  return `<article class="card" data-post="${esc(post.id)}" data-book="${esc(book.id)}" data-seq="${post.seq}">
    <header class="card-head">
      <button class="cover-btn" data-act="toc" title="目錄與關注" aria-label="查看《${esc(book.title)}》">
        <img class="cover" alt="" src="${esc(book.cover)}">
      </button>
      <div class="who">
        <button class="who-line" data-act="seq-jump">${esc(book.author)} <span>›</span> ${esc(book.title)}</button>
        <div class="chap">${esc(post.chapter || "")}</div>
      </div>
      <button class="icon-btn" data-act="more-post" aria-label="更多">${dots()}</button>
    </header>
    <p class="body">${esc(post.text)}</p>
    <footer class="card-foot">
      <div class="acts">
        <button class="icon-btn ${liked ? "on" : ""}" data-act="like" aria-label="喜歡" aria-pressed="${liked}">${heart(liked)}</button>
        <button class="icon-btn" data-act="note" aria-label="筆記">${note()}</button>
        <button class="icon-btn ${saved ? "on" : ""}" data-act="save" aria-label="收藏" aria-pressed="${saved}">${bookmark(saved)}</button>
        <button class="icon-btn" data-act="share-post" aria-label="分享">${share()}</button>
      </div>
      <button class="text-btn" data-act="seq-jump">讀原文</button>
    </footer>
    <button class="thread-btn" data-act="thread">${followed ? "已關注" : "關注"} · 查看串文</button>
  </article>`;
}

function renderFeed() {
  const root = $("#feed");
  const books = bookMap();
  const slice = state.feed.slice(0, state.shown);
  if (!slice.length) {
    const empty =
      state.tab === "follow"
        ? "還沒關注任何書。在封面旁點「關注」，或先匯入一本。"
        : "書庫是空的。點中央的 ＋，從「檔案」選 iCloud 雲碟裡的 EPUB / PDF / TXT。";
    root.innerHTML = `<div class="empty">${esc(empty)}</div>`;
    $("#sent").hidden = true;
    return;
  }
  root.innerHTML = slice.map((p) => card(p, books)).join("");
  $("#sent").hidden = slice.length >= state.feed.length && state.tab !== "seq";
}

function renderShelf() {
  const root = $("#shelf-list");
  if (!state.books.length) {
    root.innerHTML = `<div class="empty">還沒有書。</div>`;
    return;
  }
  root.innerHTML = state.books
    .map(
      (b) => `<button class="shelf-item" data-book="${esc(b.id)}">
        <img src="${esc(b.cover)}" alt="">
        <span class="shelf-title">${esc(b.title)}</span>
        <span class="shelf-author">${esc(b.author)}</span>
        <span class="shelf-meta">${b.postCount || 0} 段${state.follows.has(b.id) ? " · 已關注" : ""}</span>
      </button>`
    )
    .join("");
}

function renderSaves() {
  const root = $("#saves-list");
  const ids = [...state.saves];
  if (!ids.length) {
    root.innerHTML = `<div class="empty">還沒收藏段落。</div>`;
    return;
  }
  db.getPostsByIds(ids).then((posts) => {
    const books = bookMap();
    root.innerHTML = posts.map((p) => card(p, books)).join("") || `<div class="empty">收藏的段落找不到了。</div>`;
  });
}

function renderNotes() {
  const root = $("#notes-list");
  db.listNotes().then((notes) => {
    if (!notes.length) {
      root.innerHTML = `<div class="empty">還沒寫筆記。</div>`;
      return;
    }
    notes.sort((a, b) => b.created - a.created);
    root.innerHTML = notes
      .map(
        (n) => `<article class="note-card" data-post="${esc(n.postId)}">
          <p class="note-body">${esc(n.body)}</p>
          <time>${esc(new Date(n.created).toLocaleString("zh-Hant"))}</time>
        </article>`
      )
      .join("");
  });
}

function openSheet(id) {
  const el = $(id);
  if (!el.open) el.showModal();
}

function closeSheet(id) {
  const el = $(id);
  if (el.open) el.close();
}

async function onLike(postId) {
  if (state.likes.has(postId)) state.likes.delete(postId);
  else state.likes.add(postId);
  await db.metaSet("likes", [...state.likes]);
  renderFeed();
}

async function onSave(postId) {
  if (state.saves.has(postId)) state.saves.delete(postId);
  else state.saves.add(postId);
  await db.metaSet("saves", [...state.saves]);
  renderFeed();
}

async function onFollow(bookId) {
  if (state.follows.has(bookId)) state.follows.delete(bookId);
  else state.follows.add(bookId);
  await db.metaSet("follows", [...state.follows]);
  renderFeed();
  toast(state.follows.has(bookId) ? "已關注" : "已取消關注");
}

async function jumpSeq(bookId, seq = 0) {
  state.tab = "seq";
  state.seqBookId = bookId;
  state.progress[bookId] = seq;
  await db.metaSet("progress", state.progress);
  closeSheet("#sheet-shelf");
  closeSheet("#sheet-thread");
  closeSheet("#sheet-search");
  await rebuildFeed();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function openThread(bookId, seq) {
  const around = await db.postsAfter(bookId, Math.max(0, seq - 1), 12);
  const book = await db.getBook(bookId);
  state.thread = { bookId, seq };
  $("#thread-title").textContent = book ? book.title : "串文";
  const books = new Map([[bookId, book]]);
  $("#thread-feed").innerHTML = around.map((p) => card(p, books)).join("");
  openSheet("#sheet-thread");
}

async function openNote(postId) {
  const existing = await db.getNoteByPost(postId);
  $("#note-form").dataset.post = postId;
  $("#note-text").value = existing?.body || "";
  openSheet("#sheet-note");
  $("#note-text").focus();
}

async function saveNote(ev) {
  ev.preventDefault();
  const postId = $("#note-form").dataset.post;
  const body = $("#note-text").value.trim();
  if (!body) {
    toast("筆記是空的");
    return;
  }
  const post = await db.getPost(postId);
  await db.putNote({
    id: `note:${postId}`,
    postId,
    bookId: post?.bookId || "",
    body,
    created: Date.now(),
  });
  closeSheet("#sheet-note");
  toast("筆記已存");
}

async function sharePost(postId) {
  const post = await db.getPost(postId);
  const book = post && (await db.getBook(post.bookId));
  if (!post || !book) return;
  const text = `《${book.title}》${post.chapter ? " · " + post.chapter : ""}\n\n${post.text}`;
  if (navigator.share) {
    try {
      await navigator.share({ title: book.title, text });
      return;
    } catch (err) {
      if (err?.name === "AbortError") return;
    }
  }
  await navigator.clipboard.writeText(text);
  toast("已複製這一段");
}

async function importFiles(fileList) {
  const files = [...fileList];
  if (!files.length) return;
  openSheet("#sheet-progress");
  const log = $("#progress-log");
  log.textContent = "";
  for (const file of files) {
    try {
      $("#progress-title").textContent = `匯入 ${file.name}`;
      const { hex } = await fileHash(file);
      const id = hex.slice(0, 16);
      if (await db.getBook(id)) {
        log.textContent += `${file.name} 已在書架\n`;
        continue;
      }
      const parsed = await parseBook(file, (msg) => {
        $("#progress-title").textContent = msg;
      });
      const posts = parsed.paras.map((p, seq) => ({
        id: `${id}:${seq}`,
        bookId: id,
        chapter: p.chapter || "正文",
        seq,
        text: p.text,
      }));
      await db.putPosts(posts);
      await db.putBook({
        id,
        title: parsed.title,
        author: parsed.author,
        cover: parsed.cover,
        format: parsed.format,
        fileName: file.name,
        created: Date.now(),
        postCount: posts.length,
      });
      state.follows.add(id);
      await db.metaSet("follows", [...state.follows]);
      if (!state.seqBookId) state.seqBookId = id;
      log.textContent += `${parsed.title} · ${posts.length} 段\n`;
    } catch (err) {
      log.textContent += `${file.name}：${err.message || err}\n`;
    }
  }
  await loadMeta();
  await rebuildFeed();
  $("#progress-title").textContent = "完成";
  $("#progress-done").hidden = false;
}

async function backupNow() {
  $("#backup-busy").hidden = false;
  try {
    const data = await db.dump();
    const file = toFile(data);
    const mode = await shareOrDownload(file);
    state.settings.lastBackupAt = Date.now();
    await db.metaSet("settings", state.settings);
    renderChrome();
    toast(mode === "share" ? "選「儲存到檔案」，再選 iCloud 雲碟" : "備份檔已下載");
  } catch (err) {
    if (err?.name === "AbortError") return;
    toast(err.message || "備份失敗");
  } finally {
    $("#backup-busy").hidden = true;
  }
}

async function restoreNow(file) {
  const data = await readBackupFile(file);
  await db.loadDump(data);
  await loadMeta();
  await rebuildFeed();
  toast(`已還原 ${data.books?.length || 0} 本書`);
  closeSheet("#sheet-more");
}

function bind() {
  document.body.addEventListener("click", async (ev) => {
    const tab = ev.target.closest("[data-tab]");
    if (tab) {
      state.tab = tab.dataset.tab;
      if (state.tab === "seq" && !state.seqBookId) state.seqBookId = state.books[0]?.id || null;
      await rebuildFeed();
      return;
    }
    const nav = ev.target.closest("[data-nav]");
    if (nav) {
      const name = nav.dataset.nav;
      if (name === "home") {
        closeSheet("#sheet-shelf");
        closeSheet("#sheet-more");
        closeSheet("#sheet-search");
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
      if (name === "search") openSheet("#sheet-search");
      if (name === "import") $("#file-input").click();
      if (name === "shelf") {
        renderShelf();
        openSheet("#sheet-shelf");
      }
      if (name === "more") {
        renderChrome();
        openSheet("#sheet-more");
      }
      return;
    }
    const act = ev.target.closest("[data-act]");
    if (!act) {
      const shelfItem = ev.target.closest(".shelf-item");
      if (shelfItem) {
        await jumpSeq(shelfItem.dataset.book, Number(state.progress[shelfItem.dataset.book] || 0));
      }
      const noteCard = ev.target.closest(".note-card");
      if (noteCard) {
        const post = await db.getPost(noteCard.dataset.post);
        if (post) await jumpSeq(post.bookId, post.seq);
      }
      return;
    }
    const cardEl = act.closest("[data-post]");
    const postId = cardEl?.dataset.post;
    const bookId = cardEl?.dataset.book;
    const seq = Number(cardEl?.dataset.seq || 0);
    const name = act.dataset.act;
    if (name === "like") return onLike(postId);
    if (name === "save") return onSave(postId);
    if (name === "note") return openNote(postId);
    if (name === "share-post") return sharePost(postId);
    if (name === "seq-jump") return jumpSeq(bookId, seq);
    if (name === "thread") {
      if (!state.follows.has(bookId)) await onFollow(bookId);
      return openThread(bookId, seq);
    }
    if (name === "toc") {
      await onFollow(bookId);
      return;
    }
    if (name === "more-post") {
      const go = confirm("刪除這本書？本機書庫會拿掉它，iCloud 裡的原檔不會動。");
      if (go) {
        await db.deleteBook(bookId);
        await loadMeta();
        if (state.seqBookId === bookId) state.seqBookId = state.books[0]?.id || null;
        await rebuildFeed();
        toast("已刪書");
      }
    }
    if (name === "backup") return backupNow();
    if (name === "restore") $("#restore-input").click();
    if (name === "saves") {
      renderSaves();
      openSheet("#sheet-saves");
    }
    if (name === "notes") {
      renderNotes();
      openSheet("#sheet-notes");
    }
    if (name === "install-help") openSheet("#sheet-install");
    if (name === "icloud-help") openSheet("#sheet-icloud");
    if (name === "reshuffle") return rebuildFeed();
    if (name === "close-progress") {
      $("#progress-done").hidden = true;
      closeSheet("#sheet-progress");
    }
    if (name === "clear-search") {
      state.search = "";
      return rebuildFeed();
    }
    if (name === "font-dec") return setFont(state.settings.fontSize - 1);
    if (name === "font-inc") return setFont(state.settings.fontSize + 1);
  });

  $("#file-input").addEventListener("change", (ev) => {
    importFiles(ev.target.files);
    ev.target.value = "";
  });
  $("#restore-input").addEventListener("change", async (ev) => {
    const file = ev.target.files?.[0];
    ev.target.value = "";
    if (!file) return;
    try {
      await restoreNow(file);
    } catch (err) {
      toast(err.message || "還原失敗");
    }
  });
  $("#note-form").addEventListener("submit", saveNote);
  $("#search-form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    state.search = $("#search-input").value.trim();
    closeSheet("#sheet-search");
    await rebuildFeed();
  });
  $("#search-input").addEventListener("input", async (ev) => {
    if (!ev.target.value) {
      state.search = "";
      await rebuildFeed();
    }
  });
  $$("dialog").forEach((d) => {
    d.addEventListener("click", (ev) => {
      if (ev.target === d) d.close();
    });
  });

  const sent = $("#sent");
  const io = new IntersectionObserver(async (entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    if (state.tab === "seq" && state.seqBookId && state.feed.length) {
      const last = state.feed[state.feed.length - 1];
      const more = await db.postsAfter(state.seqBookId, last.seq + 1, 20);
      if (more.length) {
        state.feed = state.feed.concat(more);
        state.progress[state.seqBookId] = more[more.length - 1].seq;
        db.metaSet("progress", state.progress);
        state.shown = state.feed.length;
        renderFeed();
        return;
      }
    }
    if (state.shown < state.feed.length) {
      state.shown += 8;
      renderFeed();
    }
  });
  io.observe(sent);
}

async function setFont(px) {
  state.settings.fontSize = Math.min(22, Math.max(15, px));
  await db.metaSet("settings", state.settings);
  document.documentElement.style.setProperty("--font-body", `${state.settings.fontSize}px`);
  toast(`字級 ${state.settings.fontSize}`);
}

function heart(on) {
  return `<svg viewBox="0 0 24 24" ${on ? 'fill="currentColor"' : 'fill="none"'} stroke="currentColor" stroke-width="2"><path d="M19.5 12.57 12 20l-7.5-7.43A5 5 0 1 1 12 6.67a5 5 0 1 1 7.5 5.9z"/></svg>`;
}
function note() {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 6h8M8 10h8M8 14h5"/><path d="M5 4h14a1 1 0 0 1 1 1v16l-4-2-4 2-4-2-4 2V5a1 1 0 0 1 1-1z"/></svg>`;
}
function bookmark(on) {
  return `<svg viewBox="0 0 24 24" ${on ? 'fill="currentColor"' : 'fill="none"'} stroke="currentColor" stroke-width="2"><path d="M7 4h10a1 1 0 0 1 1 1v16l-6-3-6 3V5a1 1 0 0 1 1-1z"/></svg>`;
}
function share() {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7"/><path d="M12 16V4"/><path d="m8 8 4-4 4 4"/></svg>`;
}
function dots() {
  return `<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="6" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18" cy="12" r="1.6"/></svg>`;
}

async function boot() {
  if ("serviceWorker" in navigator) {
    try {
      await navigator.serviceWorker.register("/sw.js");
    } catch {
      /* local file:// has no SW */
    }
  }
  await db.open();
  await seedGuide();
  await loadMeta();
  bind();
  await rebuildFeed();
}

boot().catch((err) => {
  console.error(err);
  toast(err.message || "啟動失敗");
});
