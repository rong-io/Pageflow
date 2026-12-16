const SYSTEM_STACK =
  '-apple-system, BlinkMacSystemFont, "PingFang TC", "PingFang SC", "Noto Sans TC", "Microsoft JhengHei", sans-serif';

export const FACES = {
  system: {
    id: "system",
    label: "系統",
    stack: SYSTEM_STACK,
  },
  huninn: {
    id: "huninn",
    label: "粉圓",
    family: "Huninn",
    stack: '"Huninn", "jf open 粉圓", sans-serif',
    url: "https://cdn.jsdelivr.net/gh/justfont/open-huninn-font@master/font/jf-openhuninn-2.1.ttf",
    format: "truetype",
    sizeHint: "約 5 MB",
  },
  genyo: {
    id: "genyo",
    label: "源樣",
    family: "GenYoMin TW",
    stack: '"GenYoMin TW", "源樣明體", serif',
    url: "https://cdn.jsdelivr.net/gh/ButTaiwan/genyo-font@master/otf/TW/GenYoMin2TW-R.otf",
    format: "opentype",
    sizeHint: "約 16 MB",
  },
};

const ready = new Set(["system"]);
const inflight = new Map();

export function applyFace(id) {
  const face = FACES[id] || FACES.system;
  document.documentElement.dataset.font = face.id;
  document.documentElement.style.setProperty("--read-font", face.stack);
}

function injectFace(face) {
  const elId = `font-${face.id}`;
  if (document.getElementById(elId)) return;
  const style = document.createElement("style");
  style.id = elId;
  style.textContent = `@font-face {
  font-family: "${face.family}";
  font-style: normal;
  font-weight: 400;
  font-display: swap;
  src: url("${face.url}") format("${face.format}");
}`;
  document.head.appendChild(style);
}

async function waitForFamily(family) {
  if (!document.fonts?.load) return;
  await document.fonts.load(`16px "${family}"`);
  if (![...document.fonts].some((f) => f.family.replace(/['"]/g, "") === family && f.status === "loaded")) {
    await document.fonts.ready;
  }
}

export async function ensureFace(id, { notify } = {}) {
  const face = FACES[id] || FACES.system;
  applyFace(face.id);
  if (ready.has(face.id) || !face.url) return face.id;
  if (inflight.has(face.id)) return inflight.get(face.id);

  const job = (async () => {
    if (notify && face.sizeHint) notify(`正在載入${face.label}（${face.sizeHint}）…`);
    injectFace(face);
    try {
      await waitForFamily(face.family);
      ready.add(face.id);
    } catch {
      if (notify) notify("字型載入失敗，先用系統字顯示。");
    } finally {
      inflight.delete(face.id);
    }
    return face.id;
  })();

  inflight.set(face.id, job);
  return job;
}
