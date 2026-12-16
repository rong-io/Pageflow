import * as db from "./db.js";
import { parseBook, fileHash, isMarkupNoise } from "./parse.js";
import { generateCover, authorKey, assignAuthorAvatar, avatarPairKey, drawBotAvatar } from "./cover.js";
import { shareOrDownload, toFile, readBackupFile } from "./backup.js";
import { GUIDE_ID, guidePayload } from "./guide.js";
import { FACES, applyFace, ensureFace } from "./fonts.js";

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));
}

const I = {
  plus: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg>`,
  chevron: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>`,
  ellipsis: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>`,
  heart: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/></svg>`,
  note: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22z"/></svg>`,
  bookmark: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/></svg>`,
  send: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/></svg>`,
};

const TITLES = {
  home: "",
  likes: "我的喜歡",
  shelf: "我的書架",
  saves: "我的收藏",
  notes: "讀書筆記",
};

const state = {
  view: "home",
  tab: "mix",
  books: [],
  likes: new Set(),
  saves: new Set(),
  follows: new Set(),
  progress: {},
  readMax: {},
  mixShown: {},
  settings: { fontSize: 17, fontFamily: "system" },
  seqBookId: null,
  seqForce: false,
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

function applyTheme() {
  const night = window.matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.classList.toggle("night", night);
  $("#app").classList.toggle("night", night);
}

async function loadMeta() {
  state.books = (await db.listBooks()).sort((a, b) => b.created - a.created);
  state.likes = new Set(await db.metaGet("likes", []));
  state.saves = new Set(await db.metaGet("saves", []));
  state.follows = new Set(await db.metaGet("follows", []));
  state.progress = await db.metaGet("progress", {});
  state.readMax = await db.metaGet("readMax", {});
  state.mixShown = await db.metaGet("mixShown", {});
  state.settings = { fontSize: 17, fontFamily: "system", ...(await db.metaGet("settings", {})) };
  if (!FACES[state.settings.fontFamily]) state.settings.fontFamily = "system";
  document.documentElement.style.setProperty("--font", `${state.settings.fontSize}px`);
  applyFace(state.settings.fontFamily);
  ensureFace(state.settings.fontFamily);
  await ensureAuthorAvatars();
}

async function ensureAuthorAvatars() {
  const map = await db.metaGet("authorAvatars", {});
  const taken = new Set(Object.values(map).map(avatarPairKey));
  let mapDirty = false;
  for (const book of state.books) {
    const key = authorKey(book.author);
    if (!map[key]?.shape || !map[key]?.color) {
      map[key] = assignAuthorAvatar(taken);
      mapDirty = true;
    } else if (map[key].src) {
      delete map[key].src;
      mapDirty = true;
    }
    book.avatar = drawBotAvatar(map[key].shape, map[key].color);
  }
  if (mapDirty) await db.metaSet("authorAvatars", map);
}

async function seedGuide() {
  const { book, posts } = guidePayload();
  const existing = await db.getBook(GUIDE_ID);
  if (!existing) {
    book.cover = generateCover(book.title, book.author);
    await db.putBook(book);
    await db.putPosts(posts);
    const follows = new Set(await db.metaGet("follows", []));
    follows.add(GUIDE_ID);
    await db.metaSet("follows", [...follows]);
    return;
  }
  const retitle = existing.title !== book.title || existing.author !== book.author;
  await db.putBook({
    ...existing,
    title: book.title,
    author: book.author,
    cover: retitle ? generateCover(book.title, book.author) : existing.cover,
    postCount: posts.length,
  });
  await db.putPosts(posts);
}

const MIX_DONE_CAP = 2;
const MIX_DONE_WINDOW_MS = Math.round(1.5 * 30.4375 * 24 * 60 * 60 * 1000);

function bookById(id) {
  return state.books.find((b) => b.id === id);
}

function bookFinished(book) {
  return Boolean(book && shelfRead(book).pct >= 100);
}

function unfinishedBooks() {
  return state.books.filter((b) => !bookFinished(b));
}

function pruneMixShown(bookId, now = Date.now()) {
  const stamps = (state.mixShown[bookId] || []).filter((t) => now - t < MIX_DONE_WINDOW_MS);
  state.mixShown[bookId] = stamps;
  return stamps;
}

function mixDoneQuota(bookId) {
  return Math.max(0, MIX_DONE_CAP - pruneMixShown(bookId).length);
}

function recordMixShown(posts) {
  const now = Date.now();
  let dirty = false;
  for (const post of posts) {
    if (!bookFinished(bookById(post.bookId))) continue;
    pruneMixShown(post.bookId, now).push(now);
    dirty = true;
  }
  if (dirty) db.metaSet("mixShown", state.mixShown);
}

async function pickMix(limit = 40) {
  const follow = state.tab === "follow";
  const books = state.books.filter((b) => {
    if (follow && !state.follows.has(b.id)) return false;
    if (follow && bookFinished(b)) return false;
    return true;
  });
  if (!books.length) return [];
  const ids = [];
  for (const book of books) {
    const count = book.postCount || 0;
    if (!count) continue;
    let n = Math.min(8, count);
    if (!follow && bookFinished(book)) {
      n = Math.min(n, mixDoneQuota(book.id));
      if (!n) continue;
    }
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
  const posts = readablePosts(await db.getPostsByIds(ids.slice(0, limit)));
  if (!follow) recordMixShown(posts);
  return posts;
}

async function pickSequential() {
  const open = unfinishedBooks();
  let bookId = state.seqBookId;
  if (!(state.seqForce && bookId)) {
    if (!bookId || bookFinished(bookById(bookId))) bookId = open[0]?.id || null;
  }
  if (!bookId) {
    state.seqBookId = null;
    return [];
  }
  state.seqBookId = bookId;
  const from = Number(state.progress[bookId] || 0);
  return readablePosts(await db.postsAfter(bookId, from, 24));
}

async function rebuildFeed({ reset = true } = {}) {
  if (state.search.trim() && state.view === "home") {
    state.feed = readablePosts(await db.searchPosts(state.search, 50));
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

function shelfRead(book) {
  const total = Number(book.postCount) || 0;
  if (!total || state.readMax[book.id] == null) return { started: false, pct: 0, label: "" };
  const pct = Math.min(100, Math.floor(((Number(state.readMax[book.id]) + 1) / total) * 100));
  const done = pct >= 100;
  return { started: true, pct: done ? 100 : pct, label: done ? "已讀完" : `已讀 ${pct}%` };
}

let readPersistTimer = 0;

function queueReadPersist() {
  clearTimeout(readPersistTimer);
  readPersistTimer = setTimeout(() => {
    db.metaSet("readMax", state.readMax);
    db.metaSet("progress", state.progress);
  }, 280);
}

function markRead(bookId, seq, { resume = false } = {}) {
  seq = Number(seq);
  if (!bookId || !Number.isFinite(seq) || seq < 0) return;
  let dirty = false;
  const prevMax = state.readMax[bookId];
  if (prevMax == null || seq > Number(prevMax)) {
    state.readMax[bookId] = seq;
    dirty = true;
  }
  if (resume && Number(state.progress[bookId] || 0) !== seq) {
    state.progress[bookId] = seq;
    dirty = true;
  }
  if (dirty) queueReadPersist();
}

async function markEngaged(postId) {
  if (!postId) return;
  const post = state.feed.find((p) => p.id === postId) || await db.getPost(postId);
  if (post) markRead(post.bookId, post.seq);
}

const readIo = new IntersectionObserver((entries) => {
  if (state.view !== "home" || state.tab !== "seq") return;
  const vh = window.innerHeight || 1;
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    if (entry.boundingClientRect.top > vh * 0.72) continue;
    const el = entry.target;
    markRead(el.dataset.book, Number(el.dataset.seq), { resume: true });
  }
}, { threshold: [0.12, 0.35, 0.55] });

function watchSeqPosts() {
  readIo.disconnect();
  if (state.view !== "home" || state.tab !== "seq") return;
  $$("#feed article.post").forEach((el) => readIo.observe(el));
}

function renderChrome() {
  $$("[data-tab]").forEach((btn) => {
    btn.classList.toggle("chosen", btn.dataset.tab === state.tab);
  });
  const home = state.view === "home";
  $("#home-tabs").hidden = !home;
  $("#page-title").hidden = home;
  $("#page-title").textContent = TITLES[state.view] || "";
  $("#composer").hidden = !home;
  $("#back-btn").hidden = home;
  $(".refresh").hidden = !home;
  $$(".sidebar nav button").forEach((btn) => {
    const on = btn.dataset.nav === (home ? "home" : state.view);
    btn.classList.toggle("selected", on);
    if (on) btn.setAttribute("aria-current", "page");
    else btn.removeAttribute("aria-current");
  });
  const last = state.settings.lastBackupAt;
  const backupMeta = $("#backup-meta");
  if (backupMeta) {
    backupMeta.textContent = last
      ? `上次備份 ${new Date(last).toLocaleString("zh-Hant")}`
      : "還沒備份過。換機前請先備份。";
  }
}

function readablePosts(posts) {
  return (posts || []).filter((p) => p && !isMarkupNoise(p.text));
}

function card(post, books) {
  const book = books.get(post.bookId);
  if (!book || isMarkupNoise(post.text)) return "";
  const liked = state.likes.has(post.id);
  const saved = state.saves.has(post.id);
  return `<article class="post linked" data-post="${esc(post.id)}" data-book="${esc(book.id)}" data-seq="${post.seq}">
    <div class="identity">
      <button class="portrait" data-act="toc" aria-label="查看《${esc(book.title)}》目錄">
        <img class="bot" alt="" src="${esc(book.avatar || book.cover)}">
      </button>
      <button type="button" class="icon follow" data-act="toc" title="關注《${esc(book.title)}》" aria-label="關注《${esc(book.title)}》">${I.plus}</button>
    </div>
    <div class="body">
      <header>
        <button class="source" data-act="seq-jump" title="${esc(book.author)} · ${esc(book.title)}">
          <strong>${esc(book.author)}</strong>${I.chevron}<strong>${esc(book.title)}</strong>
        </button>
        <small title="${esc(post.chapter || "")}">${esc(post.chapter || "")}</small>
        <button type="button" class="icon" data-act="more-post" title="更多操作" aria-label="更多操作">${I.ellipsis}</button>
      </header>
      <div class="prose" data-act="seq-jump">${esc(post.text)}</div>
      <footer>
        <button class="reaction liked ${liked ? "active" : ""}" data-act="like" aria-label="喜歡" title="喜歡" aria-pressed="${liked}">${I.heart}</button>
        <button class="reaction note" data-act="note" aria-label="筆記" title="寫筆記">${I.note}</button>
        <button class="reaction saved ${saved ? "active" : ""}" data-act="save" aria-label="收藏" title="收藏" aria-pressed="${saved}">${I.bookmark}</button>
        <button class="reaction share" data-act="share-post" aria-label="分享" title="分享">${I.send}分享</button>
        <button class="read" data-act="seq-jump">讀原文 ${I.chevron}</button>
      </footer>
    </div>
    <button class="thread-tail" data-act="thread">
      <span><img class="bot" alt="" src="${esc(book.avatar || book.cover)}"></span>
      查看串文
    </button>
  </article>`;
}

function renderFeed() {
  const root = $("#feed");
  const books = bookMap();
  const slice = state.feed.slice(0, state.shown);
  if (!slice.length) {
    const followed = state.books.filter((b) => state.follows.has(b.id));
    const empty = {
      follow: followed.length && followed.every(bookFinished)
        ? "關注的書都已讀完。為你推薦在一個半月內最多再抽出兩段。"
        : "還沒關注任何書。點封面旁的 ＋ 關注，或先匯入一本。",
      seq: "沒有進行中的書。讀完的不會出現在順序閱讀。",
      likes: "還沒有喜歡的段落。",
      saves: "還沒收藏段落。",
      home: "書庫是空的。點 ＋，從「檔案」選 iCloud 雲碟裡的 EPUB / PDF / TXT。",
    };
    const key = state.view === "likes" ? "likes"
      : state.view === "saves" ? "saves"
      : state.tab === "follow" ? "follow"
      : state.tab === "seq" ? "seq"
      : "home";
    root.innerHTML = `<div class="empty">${esc(empty[key])}</div>`;
    $("#sent").hidden = true;
    watchSeqPosts();
    return;
  }
  root.innerHTML = slice.map((p) => card(p, books)).join("");
  $("#sent").hidden = slice.length >= state.feed.length && state.tab !== "seq";
  $("#sent").textContent = $("#sent").hidden ? "" : "";
  watchSeqPosts();
}

function renderShelf() {
  const root = $("#feed");
  if (!state.books.length) {
    root.innerHTML = `<div class="empty">書架還是空的。匯入一本 EPUB、PDF 或 TXT。</div>`;
    $("#sent").hidden = true;
    return;
  }
  root.innerHTML = `<div class="shelf">${state.books.map((b) => {
    const read = shelfRead(b);
    const bits = [b.author, read.started ? read.label : `${b.postCount || 0} 段`];
    if (state.follows.has(b.id)) bits.push("已關注");
    return `
    <div>
      <button class="bookline" data-book="${esc(b.id)}" aria-label="${esc(b.title)}，${esc(read.started ? read.label : "未讀")}">
        <img class="cover" src="${esc(b.cover)}" alt="">
        <span>
          <strong>${esc(b.title)}</strong>
          <small>${esc(bits.join(" · "))}</small>
          ${read.started ? `<span class="read-bar" aria-hidden="true"><span style="width:${read.pct}%"></span></span>` : ""}
        </span>
      </button>
    </div>`;
  }).join("")}</div>`;
  $("#sent").hidden = true;
}

function renderNotes() {
  const root = $("#feed");
  db.listNotes().then((notes) => {
    if (!notes.length) {
      root.innerHTML = `<div class="empty">還沒寫筆記。</div>`;
      $("#sent").hidden = true;
      return;
    }
    notes.sort((a, b) => b.created - a.created);
    root.innerHTML = notes.map((n) => `
      <button class="note-card" data-post="${esc(n.postId)}">
        <p>${esc(n.body)}</p>
        <time>${esc(new Date(n.created).toLocaleString("zh-Hant"))}</time>
      </button>`).join("");
    $("#sent").hidden = true;
  });
}

async function showView(view) {
  state.view = view;
  closeSheet("#sheet-more");
  closeSheet("#sheet-search");
  closeSheet("#sheet-settings");
  if (view === "home") {
    await rebuildFeed();
    return;
  }
  if (view === "likes") {
    state.feed = readablePosts(await db.getPostsByIds([...state.likes]));
    state.shown = Math.max(state.feed.length, 12);
    renderFeed();
  } else if (view === "saves") {
    state.feed = readablePosts(await db.getPostsByIds([...state.saves]));
    state.shown = Math.max(state.feed.length, 12);
    renderFeed();
  } else if (view === "shelf") {
    renderShelf();
  } else if (view === "notes") {
    renderNotes();
  }
  renderChrome();
  window.scrollTo({ top: 0 });
}

function openSheet(id) {
  const el = $(id);
  if (el && !el.open) el.showModal();
  if (id === "#sheet-search") {
    const input = $("#search-input");
    syncSearchSubmit();
    queueMicrotask(() => input?.focus());
  }
  if (id === "#sheet-settings") syncSettingPills();
}

function syncSearchSubmit() {
  const input = $("#search-input");
  const btn = $("#search-submit");
  if (btn) btn.disabled = !input?.value.trim();
}

function syncSettingPills() {
  $$("[data-act=font-set]").forEach((btn) => {
    btn.classList.toggle("select", Number(btn.dataset.size) === state.settings.fontSize);
  });
  const face = state.settings.fontFamily || "system";
  $$("[data-act=face-set]").forEach((btn) => {
    btn.classList.toggle("select", btn.dataset.face === face);
  });
}

function closeSheet(id) {
  const el = $(id);
  if (el?.open) el.close();
}

async function onLike(postId) {
  const adding = !state.likes.has(postId);
  if (adding) state.likes.add(postId);
  else state.likes.delete(postId);
  await db.metaSet("likes", [...state.likes]);
  if (adding) await markEngaged(postId);
  if (state.view === "likes") return showView("likes");
  renderFeed();
}

async function onSave(postId) {
  const adding = !state.saves.has(postId);
  if (adding) state.saves.add(postId);
  else state.saves.delete(postId);
  await db.metaSet("saves", [...state.saves]);
  if (adding) await markEngaged(postId);
  if (state.view === "saves") return showView("saves");
  renderFeed();
}

async function onFollow(bookId) {
  if (state.follows.has(bookId)) state.follows.delete(bookId);
  else state.follows.add(bookId);
  await db.metaSet("follows", [...state.follows]);
  toast(state.follows.has(bookId) ? "已關注" : "已取消關注");
}

async function jumpSeq(bookId, seq = 0) {
  state.view = "home";
  state.tab = "seq";
  state.seqForce = true;
  state.seqBookId = bookId;
  state.progress[bookId] = seq;
  await db.metaSet("progress", state.progress);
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
  if (state.view === "notes") renderNotes();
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
      const avatars = await db.metaGet("authorAvatars", {});
      const taken = new Set(Object.values(avatars).map(avatarPairKey));
      const key = authorKey(parsed.author);
      if (!avatars[key]?.shape || !avatars[key]?.color) {
        avatars[key] = assignAuthorAvatar(taken);
        await db.metaSet("authorAvatars", avatars);
      }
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
  await showView("home");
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
  await showView("home");
  toast(`已還原 ${data.books?.length || 0} 本書`);
  closeSheet("#sheet-more");
}

function bind() {
  document.body.addEventListener("click", async (ev) => {
    const tab = ev.target.closest("[data-tab]");
    if (tab) {
      state.tab = tab.dataset.tab;
      if (state.tab === "seq") {
        state.seqForce = false;
        if (!state.seqBookId || bookFinished(bookById(state.seqBookId))) {
          state.seqBookId = unfinishedBooks()[0]?.id || null;
        }
      }
      await rebuildFeed();
      return;
    }
    const nav = ev.target.closest("[data-nav]");
    if (nav) {
      const name = nav.dataset.nav;
      if (name === "home") {
        state.search = "";
        return showView("home");
      }
      if (name === "search") return openSheet("#sheet-search");
      if (name === "import") return $("#file-input").click();
      if (name === "likes") return showView("likes");
      if (name === "shelf") return showView("shelf");
      if (name === "saves") return showView("saves");
      if (name === "notes") return showView("notes");
      if (name === "more") {
        renderChrome();
        return openSheet("#sheet-more");
      }
      return;
    }
    const act = ev.target.closest("[data-act]");
    if (!act) {
      const shelfItem = ev.target.closest(".bookline[data-book]");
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
    if (name === "thread") return openThread(bookId, seq);
    if (name === "toc") return onFollow(bookId);
    if (name === "more-post") {
      const go = confirm("刪除這本書？本機書庫會拿掉它，iCloud 裡的原檔不會動。");
      if (go) {
        await db.deleteBook(bookId);
        delete state.readMax[bookId];
        delete state.progress[bookId];
        delete state.mixShown[bookId];
        await db.metaSet("readMax", state.readMax);
        await db.metaSet("progress", state.progress);
        await db.metaSet("mixShown", state.mixShown);
        await loadMeta();
        if (state.seqBookId === bookId) state.seqBookId = state.books[0]?.id || null;
        await showView(state.view);
        toast("已刪書");
      }
    }
    if (name === "backup") return backupNow();
    if (name === "restore") $("#restore-input").click();
    if (name === "install-help") return openSheet("#sheet-install");
    if (name === "icloud-help") return openSheet("#sheet-icloud");
    if (name === "settings") {
      closeSheet("#sheet-more");
      return openSheet("#sheet-settings");
    }
    if (name === "reshuffle") return rebuildFeed();
    if (name === "close-progress") {
      $("#progress-done").hidden = true;
      closeSheet("#sheet-progress");
    }
    if (name === "font-set") return setFont(Number(act.dataset.size));
    if (name === "face-set") return setFace(act.dataset.face);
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
    if (!state.search) return;
    closeSheet("#sheet-search");
    state.view = "home";
    await rebuildFeed();
  });
  $("#search-input").addEventListener("input", syncSearchSubmit);
  $$("dialog").forEach((d) => {
    d.addEventListener("click", (ev) => {
      if (ev.target === d) d.close();
    });
  });
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "hidden") return;
    clearTimeout(readPersistTimer);
    db.metaSet("readMax", state.readMax);
    db.metaSet("progress", state.progress);
  });

  const sent = $("#sent");
  const io = new IntersectionObserver(async (entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    if (state.view !== "home") return;
    if (state.tab === "seq" && state.seqBookId && state.feed.length) {
      const last = state.feed[state.feed.length - 1];
      const more = readablePosts(await db.postsAfter(state.seqBookId, last.seq + 1, 20));
      if (more.length) {
        state.feed = state.feed.concat(more);
        state.shown = state.feed.length;
        renderFeed();
        return;
      }
      if (!state.seqForce && bookFinished(bookById(state.seqBookId))) {
        await rebuildFeed();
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
  state.settings.fontSize = Math.min(21, Math.max(15, px));
  await db.metaSet("settings", state.settings);
  document.documentElement.style.setProperty("--font", `${state.settings.fontSize}px`);
  syncSettingPills();
}

async function setFace(id) {
  state.settings.fontFamily = FACES[id] ? id : "system";
  await db.metaSet("settings", state.settings);
  syncSettingPills();
  await ensureFace(state.settings.fontFamily, { notify: toast });
}

async function boot() {
  applyTheme();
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
