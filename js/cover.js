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

const BOT_SHAPES = [
  "circle", "oval", "squircle", "pill", "triangle", "hexagon",
  "cloud", "teardrop", "star", "heart", "clover", "flower",
];

const BOT_COLORS = [
  "#FF5A36", "#FF7A1A", "#F5B400", "#8BD929", "#22C55E",
  "#14B8A6", "#06B6D4", "#3D8BFF", "#4F6DFF", "#7C5CFF",
  "#A855F7", "#D946EF", "#EC4899", "#F43F5E", "#E11D48",
  "#FB7185", "#F97316", "#84CC16", "#0EA5E9", "#8B5CF6",
  "#E879F9", "#2DD4BF", "#FBBF24", "#FB923C",
];

export function authorKey(name) {
  return String(name || "作者未知").trim().replace(/\s+/g, " ") || "作者未知";
}

export function avatarPairKey(entry) {
  return `${entry.shape}|${entry.color}`;
}

function hexLum(hex) {
  const n = hex.replace("#", "");
  const r = parseInt(n.slice(0, 2), 16) / 255;
  const g = parseInt(n.slice(2, 4), 16) / 255;
  const b = parseInt(n.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function roundedPoly(ctx, pts, radius) {
  const n = pts.length;
  if (n < 3) return;
  const rMax = [];
  for (let i = 0; i < n; i++) {
    const prev = pts[(i + n - 1) % n];
    const next = pts[(i + 1) % n];
    const [x, y] = pts[i];
    const d1 = Math.hypot(x - prev[0], y - prev[1]);
    const d2 = Math.hypot(next[0] - x, next[1] - y);
    rMax.push(Math.min(radius, d1 / 2.2, d2 / 2.2));
  }
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const prev = pts[(i + n - 1) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    const r = rMax[i];
    const v1x = curr[0] - prev[0];
    const v1y = curr[1] - prev[1];
    const v2x = next[0] - curr[0];
    const v2y = next[1] - curr[1];
    const l1 = Math.hypot(v1x, v1y) || 1;
    const l2 = Math.hypot(v2x, v2y) || 1;
    const p1x = curr[0] - (v1x / l1) * r;
    const p1y = curr[1] - (v1y / l1) * r;
    const p2x = curr[0] + (v2x / l2) * r;
    const p2y = curr[1] + (v2y / l2) * r;
    if (i === 0) ctx.moveTo(p1x, p1y);
    else ctx.lineTo(p1x, p1y);
    ctx.quadraticCurveTo(curr[0], curr[1], p2x, p2y);
  }
  ctx.closePath();
}

function capsule(ctx, x, y, w, h) {
  const r = Math.min(w, h) / 2;
  roundRect(ctx, x, y, w, h, r);
}

function botShapePath(ctx, shape, cx, cy, r) {
  if (shape === "circle") {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    return;
  }
  if (shape === "oval") {
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * 0.74, r, 0, 0, Math.PI * 2);
    return;
  }
  if (shape === "squircle") {
    roundRect(ctx, cx - r, cy - r, r * 2, r * 2, r * 0.46);
    return;
  }
  if (shape === "pill") {
    roundRect(ctx, cx - r * 0.58, cy - r, r * 1.16, r * 2, r);
    return;
  }
  if (shape === "triangle") {
    roundedPoly(ctx, [
      [cx, cy - r * 1.08],
      [cx + r * 1.08, cy + r * 0.94],
      [cx - r * 1.08, cy + r * 0.94],
    ], r * 0.2);
    return;
  }
  if (shape === "hexagon") {
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    roundedPoly(ctx, pts, r * 0.16);
    return;
  }
  if (shape === "teardrop") {
    ctx.beginPath();
    ctx.moveTo(cx, cy + r);
    ctx.quadraticCurveTo(cx + r * 1.15, cy + r * 0.15, cx + r * 0.72, cy - r * 0.35);
    ctx.arc(cx, cy - r * 0.28, r * 0.72, 0.15, Math.PI - 0.15, true);
    ctx.quadraticCurveTo(cx - r * 1.15, cy + r * 0.15, cx, cy + r);
    ctx.closePath();
    return;
  }
  if (shape === "star") {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (Math.PI / 5) * i;
      const rad = i % 2 === 0 ? r : r * 0.42;
      pts.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]);
    }
    roundedPoly(ctx, pts, r * 0.1);
    return;
  }
  if (shape === "heart") {
    const s = r * 1.05;
    ctx.beginPath();
    ctx.moveTo(cx, cy + s * 0.72);
    ctx.bezierCurveTo(cx + s * 1.05, cy + s * 0.08, cx + s * 0.95, cy - s * 0.72, cx, cy - s * 0.22);
    ctx.bezierCurveTo(cx - s * 0.95, cy - s * 0.72, cx - s * 1.05, cy + s * 0.08, cx, cy + s * 0.72);
    ctx.closePath();
    return;
  }
  if (shape === "cloud") {
    ctx.beginPath();
    ctx.arc(cx - r * 0.42, cy + r * 0.12, r * 0.46, 0, Math.PI * 2);
    ctx.arc(cx + r * 0.38, cy + r * 0.16, r * 0.42, 0, Math.PI * 2);
    ctx.arc(cx - r * 0.02, cy - r * 0.28, r * 0.5, 0, Math.PI * 2);
    ctx.arc(cx + r * 0.48, cy - r * 0.08, r * 0.38, 0, Math.PI * 2);
    ctx.arc(cx, cy + r * 0.22, r * 0.55, 0, Math.PI * 2);
    return;
  }
  if (shape === "clover") {
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.42, r * 0.5, 0, Math.PI * 2);
    ctx.arc(cx + r * 0.4, cy + r * 0.22, r * 0.5, 0, Math.PI * 2);
    ctx.arc(cx - r * 0.4, cy + r * 0.22, r * 0.5, 0, Math.PI * 2);
    return;
  }
  if (shape === "flower") {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (Math.PI * 2 * i) / 5;
      ctx.arc(cx + Math.cos(a) * r * 0.48, cy + Math.sin(a) * r * 0.48, r * 0.38, 0, Math.PI * 2);
    }
    ctx.arc(cx, cy, r * 0.32, 0, Math.PI * 2);
    return;
  }
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
}

function drawBotEyes(ctx, cx, cy, size, fill) {
  const w = size * 0.08;
  const h = size * 0.16;
  const gap = size * 0.2;
  const y = cy - size * 0.04;
  ctx.fillStyle = fill;
  ctx.save();
  ctx.translate(cx - gap / 2, y);
  ctx.rotate(-0.34);
  capsule(ctx, -w / 2, -h / 2, w, h);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(cx + gap / 2, y);
  ctx.rotate(0.34);
  capsule(ctx, -w / 2, -h / 2, w, h);
  ctx.fill();
  ctx.restore();
}

export function drawBotAvatar(shape, color) {
  const canvas = document.createElement("canvas");
  const size = 256;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const cx = size / 2;
  const cy = size / 2;
  const r = shape === "circle" || shape === "squircle" ? size * 0.5 : size * 0.46;
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = color;
  botShapePath(ctx, shape, cx, cy, r);
  ctx.fill();
  ctx.save();
  botShapePath(ctx, shape, cx, cy, r);
  ctx.clip();
  drawBotEyes(ctx, cx, cy - r * 0.04, r * 1.55, hexLum(color) > 0.62 ? "#1a1a1a" : "#fff");
  ctx.restore();
  return canvas.toDataURL("image/png");
}

export function assignAuthorAvatar(takenPairs) {
  const free = [];
  for (const shape of BOT_SHAPES) {
    for (const color of BOT_COLORS) {
      const pair = `${shape}|${color}`;
      if (!takenPairs.has(pair)) free.push({ shape, color, pair });
    }
  }
  let pick;
  if (free.length) {
    pick = free[Math.floor(Math.random() * free.length)];
  } else {
    const shape = BOT_SHAPES[Math.floor(Math.random() * BOT_SHAPES.length)];
    const color = BOT_COLORS[Math.floor(Math.random() * BOT_COLORS.length)];
    pick = { shape, color, pair: `${shape}|${color}` };
  }
  takenPairs.add(pick.pair);
  return { shape: pick.shape, color: pick.color };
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
