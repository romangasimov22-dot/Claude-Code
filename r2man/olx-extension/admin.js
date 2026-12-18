// Працює на сторінці адмінки: приймає товар від кнопки «Заповнити на OLX» і кладе його в сховище розширення.
document.documentElement.dataset.r2olx = "1"; // адмінка бачить, що розширення встановлене
const toDataUrl = b => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(b); });
addEventListener("r2man-olx", async e => {
  const d = JSON.parse(e.detail), photos = [];
  for(const u of d.photos || []){
    try { photos.push(u.startsWith("data:") ? u : await toDataUrl(await (await fetch(new URL(u, location.href))).blob())); } catch { /* фото з диска (img/…) браузер може не віддати — пропускаємо */ }
  }
  await chrome.storage.local.set({r2olx: {...d, photos, at: Date.now()}});
  dispatchEvent(new CustomEvent("r2man-olx-ready", {detail: JSON.stringify({photos: photos.length, of: (d.photos || []).length})}));
});
