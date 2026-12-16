import { blobToDataUrl, compactImage, generateCover, fetchOpenLibraryCover } from "./cover.js";

const JSZIP_URL = "https://cdn.jsdelivr.net/npm/jszip@3.10.1/+esm";
const PDFJS_URL = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs";
const PDF_WORKER = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs";

export async function fileHash(file) {
  const buf = await file.arrayBuffer();
  const hash = await crypto.subtle.digest("SHA-256", buf);
  const hex = [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return { hex, buffer: buf };
}

function xml(text) {
  return new DOMParser().parseFromString(text, "application/xml");
}

function html(text) {
  return new DOMParser().parseFromString(text, "text/html");
}

function textOf(el) {
  return (el?.textContent || "").replace(/\s+/g, " ").trim();
}

function attr(el, name) {
  return el?.getAttribute(name) || "";
}

function joinPath(base, rel) {
  if (!rel) return base;
  if (/^[a-z]+:/i.test(rel)) return rel;
  const root = base.replace(/[^/]+$/, "");
  const parts = (root + rel).split("/");
  const out = [];
  for (const part of parts) {
    if (part === "." || part === "") {
      if (part === "" && out.length === 0) out.push("");
      continue;
    }
    if (part === "..") out.pop();
    else out.push(part);
  }
  return out.join("/");
}

function decodeBytes(bytes) {
  const utf8 = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  if (!utf8.includes("\uFFFD")) return utf8;
  for (const label of ["gb18030", "gbk", "big5"]) {
    try {
      const text = new TextDecoder(label).decode(bytes);
      if (!text.includes("\uFFFD")) return text;
    } catch {
      /* encoding not in this browser */
    }
  }
  return utf8;
}

function isBoilerplate(text) {
  return /^(isbn|copyright|all rights reserved|本作品|版權所有|版权所有|掃校|扫描版)/i.test(text) && text.length < 80;
}

function splitParagraphs(raw) {
  return raw
    .replace(/\r\n/g, "\n")
    .split(/\n{2,}/)
    .map((s) => s.replace(/[ \t]+\n/g, "\n").replace(/\n+/g, " ").replace(/\s+/g, " ").trim())
    .filter((s) => s.length >= 12 && !isBoilerplate(s));
}

function htmlToParagraphs(doc) {
  doc.querySelectorAll("script,style,nav,header,svg").forEach((n) => n.remove());
  const blocks = [...doc.querySelectorAll("p,h1,h2,h3,h4,blockquote,li,div")];
  const paras = [];
  let chapter = "";
  const seen = new Set();
  if (blocks.length) {
    for (const el of blocks) {
      if (el.querySelector("p,h1,h2,h3,h4,li")) continue;
      const t = textOf(el);
      if (!t || t.length < 2) continue;
      if (/^H[1-4]$/.test(el.tagName) && t.length < 80) {
        chapter = t;
        continue;
      }
      if (t.length < 12 || isBoilerplate(t) || seen.has(t)) continue;
      seen.add(t);
      paras.push({ chapter, text: t });
    }
  }
  if (!paras.length) {
    for (const t of splitParagraphs(doc.body?.innerText || doc.documentElement?.textContent || "")) {
      if (seen.has(t)) continue;
      seen.add(t);
      paras.push({ chapter, text: t });
    }
  }
  return paras;
}

function chapterFromName(name) {
  const m = name.match(/(第[零〇一二三四五六七八九十百千0-9]+[部卷篇章回節节]|chapter\s+\d+)/i);
  return m ? m[0] : "";
}

async function parseEpub(file, onProgress) {
  const zipMod = await import(JSZIP_URL);
  const JSZip = zipMod.default || zipMod;
  onProgress("正在讀取 EPUB…");
  const zip = await JSZip.loadAsync(file);
  const containerFile = zip.file("META-INF/container.xml");
  if (!containerFile) throw new Error("找不到 EPUB 目錄（container.xml）");
  const container = xml(await containerFile.async("string"));
  const opfPath = attr(container.querySelector("rootfile"), "full-path");
  if (!opfPath) throw new Error("找不到 OPF");
  const opfFile = zip.file(opfPath);
  if (!opfFile) throw new Error("OPF 檔案缺失");
  const opfText = await opfFile.async("string");
  const opf = xml(opfText);
  const title =
    textOf(opf.querySelector("title")) ||
    textOf(opf.querySelector("dc\\:title")) ||
    file.name.replace(/\.[^.]+$/, "");
  const author =
    textOf(opf.querySelector("creator")) ||
    textOf(opf.querySelector("dc\\:creator")) ||
    "作者未知";

  const items = new Map();
  for (const item of opf.querySelectorAll("item")) {
    items.set(item.getAttribute("id"), item);
  }
  const spine = [...opf.querySelectorAll("itemref")]
    .map((ref) => items.get(ref.getAttribute("idref")))
    .filter(Boolean)
    .filter((item) => !/\bnav\b/.test(item.getAttribute("properties") || ""))
    .filter((item) => !/^(image|audio|video)\//.test(item.getAttribute("media-type") || ""));

  const coverId =
    opf.querySelector("meta[name='cover']")?.getAttribute("content") ||
    [...items.values()].find((item) => /\bcover-image\b/.test(item.getAttribute("properties") || ""))?.getAttribute("id");
  let cover = "";
  const coverItem = items.get(coverId);
  if (coverItem) {
    const href = joinPath(opfPath, coverItem.getAttribute("href") || "");
    const media = coverItem.getAttribute("media-type") || "image/jpeg";
    const entry = zip.file(href) || zip.file(decodeURIComponent(href));
    if (entry && /image\/(jpeg|png|webp|gif)/.test(media)) {
      const blob = new Blob([await entry.async("uint8array")], { type: media });
      if (blob.size < 3_000_000) cover = await compactImage(await blobToDataUrl(blob));
    }
  }

  const paras = [];
  for (let i = 0; i < spine.length; i++) {
    if (i % 8 === 0) onProgress(`正在解析 ${i + 1} / ${spine.length} 節`);
    const href = joinPath(opfPath, spine[i].getAttribute("href") || "");
    const entry = zip.file(href) || zip.file(decodeURIComponent(href));
    if (!entry) continue;
    const xhtml = await entry.async("string");
    const doc = html(xhtml);
    const fallbackChapter = chapterFromName(href);
    for (const p of htmlToParagraphs(doc)) {
      paras.push({
        chapter: p.chapter || fallbackChapter || "正文",
        text: p.text,
      });
    }
  }
  if (!paras.length) throw new Error("這本 EPUB 沒有可讀文字。掃描版請先做 OCR，或改用 TXT。");
  return { title, author, cover, paras, format: "epub" };
}

function parseTxtString(text, fileName) {
  const lines = text.replace(/\uFEFF/g, "").split(/\r?\n/);
  const heading =
    /^\s*(第[零〇一二三四五六七八九十百千0-9]+[部卷篇章回節节]|Chapter\s+\d+|CHAPTER\s+[IVXLCDM]+).{0,70}$/;
  const paras = [];
  let chapter = "正文";
  let buf = [];
  const flush = () => {
    const t = buf.join("").replace(/\s+/g, " ").trim();
    buf = [];
    if (t.length >= 12 && !isBoilerplate(t)) paras.push({ chapter, text: t });
  };
  for (const line of lines) {
    const trimmed = line.trim();
    if (heading.test(trimmed)) {
      flush();
      chapter = trimmed.slice(0, 40);
      continue;
    }
    if (!trimmed) {
      flush();
      continue;
    }
    buf.push(trimmed);
    if (/[。！？!?]$/.test(trimmed) && buf.join("").length > 80) flush();
  }
  flush();
  if (!paras.length) throw new Error("TXT 裡沒有足夠的正文");
  return {
    title: fileName.replace(/\.[^.]+$/, ""),
    author: "作者未知",
    cover: "",
    paras,
    format: "txt",
  };
}

async function parsePdf(file, onProgress) {
  onProgress("正在載入 PDF 引擎…");
  const pdfMod = await import(PDFJS_URL);
  const pdfjs = pdfMod.default || pdfMod;
  pdfjs.GlobalWorkerOptions.workerSrc = PDF_WORKER;
  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjs.getDocument({ data, useSystemFonts: true }).promise;
  const meta = await pdf.getMetadata().catch(() => ({ info: {} }));
  const paras = [];
  let chapter = meta.info?.Title || "正文";
  for (let i = 1; i <= pdf.numPages; i++) {
    if (i % 4 === 0) onProgress(`正在解析第 ${i} / ${pdf.numPages} 頁`);
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const raw = content.items.map((it) => it.str).join(" ").replace(/\s+/g, " ").trim();
    for (const t of splitParagraphs(raw.replace(/ (?=[A-Za-z0-9])/g, ""))) {
      paras.push({ chapter: i === 1 ? chapter : `第 ${i} 頁`, text: t });
    }
  }
  if (!paras.length) throw new Error("這份 PDF 沒有文字層。掃描版請先做 OCR，或改用 EPUB / TXT。");
  return {
    title: meta.info?.Title || file.name.replace(/\.[^.]+$/, ""),
    author: meta.info?.Author || "作者未知",
    cover: "",
    paras,
    format: "pdf",
  };
}

export async function parseBook(file, onProgress = () => {}) {
  const ext = file.name.split(".").pop().toLowerCase();
  if (!["epub", "txt", "pdf"].includes(ext)) {
    throw new Error("請選 EPUB、PDF 或 TXT");
  }
  const maxMb = { epub: 200, pdf: 40, txt: 8 }[ext];
  if (file.size > maxMb * 1024 * 1024) {
    throw new Error(`${ext.toUpperCase()} 不能超過 ${maxMb} MB`);
  }
  let parsed;
  if (ext === "epub") parsed = await parseEpub(file, onProgress);
  else if (ext === "pdf") parsed = await parsePdf(file, onProgress);
  else {
    onProgress("正在讀取 TXT…");
    parsed = parseTxtString(decodeBytes(new Uint8Array(await file.arrayBuffer())), file.name);
  }
  if (parsed.paras.length > 80_000) {
    throw new Error("段落超過 8 萬，請拆成較小的檔再匯入");
  }
  if (!parsed.cover) {
    onProgress("正在找封面…");
    parsed.cover =
      (await fetchOpenLibraryCover(parsed.title, parsed.author)) ||
      generateCover(parsed.title, parsed.author);
  }
  return parsed;
}

export { JSZIP_URL, PDFJS_URL, PDF_WORKER };
