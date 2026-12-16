const NAME = "page-stream";
const VERSION = 1;

let dbp;

function reqToPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("transaction aborted"));
  });
}

export function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("books")) {
        db.createObjectStore("books", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("posts")) {
        const posts = db.createObjectStore("posts", { keyPath: "id" });
        posts.createIndex("bookSeq", ["bookId", "seq"], { unique: true });
        posts.createIndex("bookId", "bookId");
      }
      if (!db.objectStoreNames.contains("notes")) {
        const notes = db.createObjectStore("notes", { keyPath: "id" });
        notes.createIndex("postId", "postId");
        notes.createIndex("bookId", "bookId");
      }
      if (!db.objectStoreNames.contains("meta")) {
        db.createObjectStore("meta");
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

async function store(name, mode = "readonly") {
  const db = await open();
  return db.transaction(name, mode).objectStore(name);
}

export async function listBooks() {
  const s = await store("books");
  return reqToPromise(s.getAll());
}

export async function getBook(id) {
  const s = await store("books");
  return reqToPromise(s.get(id));
}

export async function putBook(book) {
  const db = await open();
  const tx = db.transaction("books", "readwrite");
  tx.objectStore("books").put(book);
  return txDone(tx);
}

export async function deleteBook(id) {
  const db = await open();
  const tx = db.transaction(["books", "posts", "notes"], "readwrite");
  tx.objectStore("books").delete(id);
  const posts = tx.objectStore("posts").index("bookId");
  const notes = tx.objectStore("notes").index("bookId");
  await wipeIndex(posts, id);
  await wipeIndex(notes, id);
  return txDone(tx);
}

function wipeIndex(index, key) {
  return new Promise((resolve, reject) => {
    const req = index.openCursor(IDBKeyRange.only(key));
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return resolve();
      cursor.delete();
      cursor.continue();
    };
  });
}

export async function putPosts(posts) {
  const db = await open();
  const tx = db.transaction("posts", "readwrite");
  const s = tx.objectStore("posts");
  for (const post of posts) s.put(post);
  return txDone(tx);
}

export async function putPost(post) {
  return putPosts([post]);
}

export async function countPosts(bookId) {
  const s = await store("posts");
  return reqToPromise(s.index("bookId").count(IDBKeyRange.only(bookId)));
}

export async function postsAfter(bookId, fromSeq, limit = 20) {
  const s = await store("posts");
  const index = s.index("bookSeq");
  const range = IDBKeyRange.bound([bookId, fromSeq], [bookId, Number.MAX_SAFE_INTEGER]);
  return new Promise((resolve, reject) => {
    const out = [];
    const req = index.openCursor(range);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor || out.length >= limit) return resolve(out);
      out.push(cursor.value);
      cursor.continue();
    };
  });
}

export async function getPost(id) {
  const s = await store("posts");
  return reqToPromise(s.get(id));
}

export async function getPostsByIds(ids) {
  const s = await store("posts");
  const rows = await Promise.all(ids.map((id) => reqToPromise(s.get(id))));
  return rows.filter(Boolean);
}

export async function searchPosts(query, limit = 40) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const s = await store("posts");
  return new Promise((resolve, reject) => {
    const out = [];
    const req = s.openCursor();
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor || out.length >= limit) return resolve(out);
      const post = cursor.value;
      if (
        post.text.toLowerCase().includes(q) ||
        String(post.chapter || "").toLowerCase().includes(q)
      ) {
        out.push(post);
      }
      cursor.continue();
    };
  });
}

export async function putNote(note) {
  const db = await open();
  const tx = db.transaction("notes", "readwrite");
  tx.objectStore("notes").put(note);
  return txDone(tx);
}

export async function getNoteByPost(postId) {
  const s = await store("notes");
  const rows = await reqToPromise(s.index("postId").getAll(postId));
  return rows[0] || null;
}

export async function listNotes() {
  const s = await store("notes");
  return reqToPromise(s.getAll());
}

export async function metaGet(key, fallback) {
  const s = await store("meta");
  const value = await reqToPromise(s.get(key));
  return value === undefined ? fallback : value;
}

export async function metaSet(key, value) {
  const db = await open();
  const tx = db.transaction("meta", "readwrite");
  tx.objectStore("meta").put(value, key);
  return txDone(tx);
}

export async function dump() {
  const books = await listBooks();
  const notes = await listNotes();
  const likes = await metaGet("likes", []);
  const saves = await metaGet("saves", []);
  const follows = await metaGet("follows", []);
  const progress = await metaGet("progress", {});
  const readMax = await metaGet("readMax", {});
  const mixShown = await metaGet("mixShown", {});
  const settings = await metaGet("settings", {});
  const authorAvatars = await metaGet("authorAvatars", {});
  const s = await store("posts");
  const posts = await reqToPromise(s.getAll());
  return {
    version: 1,
    app: "pageflow",
    exportedAt: new Date().toISOString(),
    books,
    posts,
    notes,
    likes,
    saves,
    follows,
    progress,
    readMax,
    mixShown,
    settings,
    authorAvatars,
  };
}

export async function loadDump(data, { replace = false } = {}) {
  if (!data || (data.app !== "pageflow" && data.app !== "page-stream")) {
    throw new Error("這不是 Pageflow 的備份檔");
  }
  const db = await open();
  const tx = db.transaction(["books", "posts", "notes", "meta"], "readwrite");
  if (replace) {
    for (const name of ["books", "posts", "notes"]) tx.objectStore(name).clear();
  }
  const books = tx.objectStore("books");
  const posts = tx.objectStore("posts");
  const notes = tx.objectStore("notes");
  const meta = tx.objectStore("meta");
  for (const book of data.books || []) books.put(book);
  for (const post of data.posts || []) posts.put(post);
  for (const note of data.notes || []) notes.put(note);

  const mergeList = (key, incoming) => {
    const req = meta.get(key);
    req.onsuccess = () => {
      const current = replace ? [] : req.result || [];
      meta.put([...new Set([...(current || []), ...(incoming || [])])], key);
    };
  };
  mergeList("likes", data.likes);
  mergeList("saves", data.saves);
  mergeList("follows", data.follows);
  const progressReq = meta.get("progress");
  progressReq.onsuccess = () => {
    const progress = replace ? {} : progressReq.result || {};
    meta.put({ ...progress, ...(data.progress || {}) }, "progress");
  };
  const readMaxReq = meta.get("readMax");
  readMaxReq.onsuccess = () => {
    const readMax = replace ? {} : readMaxReq.result || {};
    meta.put({ ...readMax, ...(data.readMax || {}) }, "readMax");
  };
  const mixShownReq = meta.get("mixShown");
  mixShownReq.onsuccess = () => {
    const current = replace ? {} : mixShownReq.result || {};
    const incoming = data.mixShown || {};
    const out = { ...current };
    for (const [id, stamps] of Object.entries(incoming)) {
      out[id] = [...new Set([...(out[id] || []), ...(stamps || [])])].sort((a, b) => a - b);
    }
    meta.put(out, "mixShown");
  };
  const settingsReq = meta.get("settings");
  settingsReq.onsuccess = () => {
    const settings = replace ? {} : settingsReq.result || {};
    meta.put({ ...settings, ...(data.settings || {}) }, "settings");
  };
  const avatarsReq = meta.get("authorAvatars");
  avatarsReq.onsuccess = () => {
    const current = replace ? {} : avatarsReq.result || {};
    meta.put({ ...current, ...(data.authorAvatars || {}) }, "authorAvatars");
  };
  return txDone(tx);
}
