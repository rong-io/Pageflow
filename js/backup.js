function stamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
}

export function isIos() {
  const ua = navigator.userAgent || "";
  return /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

export function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
}

export function canShareFile(file) {
  return Boolean(navigator.share) && Boolean(navigator.canShare) && navigator.canShare({ files: [file] });
}

export function backupFileName() {
  return `pageflow-backup-${stamp()}.json`;
}

export function toFile(data) {
  const json = JSON.stringify(data);
  return new File([json], backupFileName(), {
    type: "application/json",
    lastModified: Date.now(),
  });
}

export async function shareOrDownload(file) {
  if (canShareFile(file)) {
    await navigator.share({
      files: [file],
      title: file.name,
      text: "Pageflow backup. In the share sheet, choose Save to Files, then iCloud Drive.",
    });
    return "share";
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return "download";
}

export async function readBackupFile(file) {
  const text = await file.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("備份檔不是有效的 JSON");
  }
  if (data.app !== "pageflow" && data.app !== "page-stream") {
    throw new Error("這不是 Pageflow 的備份檔");
  }
  return data;
}
