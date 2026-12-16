const PALETTES = [
  ["#2f7a5c", "#f7f3ea"],
  ["#8a5a32", "#fff6e8"],
  ["#3d5a9a", "#eef3ff"],
  ["#a33b4a", "#fff0f1"],
  ["#2f6f82", "#e7f6f8"],
  ["#6b5a24", "#f7f3d8"],
];

function hashHue(text) {
  let n = 0;
  for (const ch of text) n = (n * 33 + ch.codePointAt(0)) >>> 0;
  return n;
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function wrapText(ctx, text, maxWidth, maxLines) {
  const chars = Array.from(text || "");
  const lines = [];
  let line = "";
  for (const ch of chars) {
    const next = line + ch;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = ch;
      if (lines.length >= maxLines) break;
    } else {
      line = next;
    }
  }
  if (lines.length < maxLines && line) lines.push(line);
  return lines;
}

export function generateCover(title, author) {
  const canvas = document.createElement("canvas");
  const w = 320;
  const h = 480;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const [bg, fg] = PALETTES[hashHue(title + author) % PALETTES.length];
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  ctx.fillRect(18, 0, 8, h);
  ctx.fillStyle = fg;
  ctx.font = "600 28px 'PingFang TC', 'Noto Serif TC', serif";
  const lines = wrapText(ctx, title.replace(/\s+/g, " ").trim() || "未命名", 240, 6);
  let y = 88;
  for (const line of lines) {
    ctx.fillText(line, 48, y);
    y += 40;
  }
  ctx.globalAlpha = 0.8;
  ctx.font = "400 18px 'PingFang TC', sans-serif";
  const by = wrapText(ctx, author || "", 240, 2);
  y = h - 56 - (by.length - 1) * 24;
  for (const line of by) {
    ctx.fillText(line, 48, y);
    y += 24;
  }
  ctx.globalAlpha = 1;
  return canvas.toDataURL("image/jpeg", 0.82);
}

export async function compactImage(src, maxEdge = 320) {
  if (!src) return "";
  const img = new Image();
  img.src = src;
  try {
    await img.decode();
  } catch {
    return src;
  }
  const scale = Math.min(1, maxEdge / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext("2d");
  roundRect(ctx, 0, 0, canvas.width, canvas.height, 0);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.78);
}

export async function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export async function fetchOpenLibraryCover(title, author) {
  const params = new URLSearchParams();
  if (title) params.set("title", title);
  if (author) params.set("author", author);
  params.set("limit", "1");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(`https://openlibrary.org/search.json?${params}`, {
      signal: ctrl.signal,
    });
    if (!res.ok) return "";
    const json = await res.json();
    const coverId = json.docs?.[0]?.cover_i;
    if (!coverId) return "";
    const img = await fetch(`https://covers.openlibrary.org/b/id/${coverId}-M.jpg`, {
      signal: ctrl.signal,
    });
    if (!img.ok) return "";
    const blob = await img.blob();
    if (blob.size < 800) return "";
    return compactImage(await blobToDataUrl(blob));
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}
