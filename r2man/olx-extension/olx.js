// Працює на olx.ua: якщо з адмінки R2MAN прийшов товар — заповнює форму оголошення.
// shortcut: поля шукаються за назвою/підписом («Заголовок», «Опис», «Ціна»); якщо OLX змінить форму — підправ FIELDS.
const FIELDS = {
  title:       {label: "Заголовок", re: /заголов|назв|title/i, sel: 'input[name="title"], #title, [data-testid*="title" i] input', tag: "INPUT"},
  description: {label: "Опис",      re: /опис|описани|description/i, sel: 'textarea[name="description"], #description, [data-testid*="description" i] textarea', tag: "TEXTAREA"},
  price:       {label: "Ціна",      re: /^\s*(ціна|цена|price)/i, sel: 'input[name="price"], input[name*="price" i], [data-testid*="price" i] input', tag: "INPUT"},
};
const MAX_AGE = 2 * 3600e3;
const visible = el => el && el.offsetParent !== null && !el.disabled && !el.readOnly;
const okType = (el, f) => el && el.tagName === f.tag && (el.tagName === "TEXTAREA" || /^(text|number|tel|)$/.test(el.type));

function findField(f){
  for(const el of document.querySelectorAll(f.sel)) if(visible(el) && okType(el, f)) return el;
  for(const l of document.querySelectorAll("label")){
    if(!f.re.test(l.textContent)) continue;
    const el = l.control || l.querySelector("input, textarea") || l.parentElement?.querySelector(f.tag.toLowerCase());
    if(visible(el) && okType(el, f)) return el;
  }
  for(const el of document.querySelectorAll(f.tag.toLowerCase())) if(visible(el) && okType(el, f) && f.re.test(`${el.placeholder} ${el.getAttribute("aria-label")||""} ${el.name} ${el.id}`)) return el;
}
// OLX зроблений на React: звичайне el.value = … він не помічає, тому ставимо значення через нативний сетер і шлемо події
function setValue(el, v){
  const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  el.focus(); Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v);
  for(const t of ["input", "change", "blur"]) el.dispatchEvent(new Event(t, {bubbles: true}));
}
async function setPhotos(input, urls){
  const dt = new DataTransfer();
  for(const [i, u] of urls.entries()){ const b = await (await fetch(u)).blob(); dt.items.add(new File([b], `photo-${i+1}.${(b.type.split("/")[1]||"jpg").replace("jpeg","jpg")}`, {type: b.type || "image/jpeg"})); }
  input.files = dt.files; input.dispatchEvent(new Event("input", {bubbles: true})); input.dispatchEvent(new Event("change", {bubbles: true}));
}
const isPostingPage = () => /adding|post-new-ad|editing|nove-ogolo|novoe-obyav/i.test(location.pathname) || [...document.querySelectorAll("textarea")].some(visible);

let data = null, done = {}, force = false, panel, timer, stopAt = 0;
async function fill(){
  if(!data || !isPostingPage()) return render();
  for(const [k, f] of Object.entries(FIELDS)){
    if(done[k] || data[k] == null || data[k] === "") continue;
    const el = findField(f); if(!el) continue;
    if(force || !el.value || el.value === "0") setValue(el, String(data[k]));
    done[k] = true;
  }
  if(!done.photos && data.photos?.length){
    const inp = [...document.querySelectorAll('input[type="file"]')].find(i => !i.disabled && (!i.accept || /image|jpe?g|png/i.test(i.accept)));
    if(inp){ done.photos = true; try { await setPhotos(inp, data.photos); } catch { done.photos = "fail"; } }
  }
  render();
}
function render(){
  if(!data){ panel?.remove(); panel = null; return; }
  if(!panel){ panel = document.createElement("div"); panel.id = "r2man-olx"; document.body.append(panel); panel.attachShadow({mode: "open"}); }
  const row = (ok, t) => `<li class="${ok === true ? "ok" : ok === "fail" ? "bad" : ""}">${ok === true ? "✓" : ok === "fail" ? "✕" : "…"} ${t}</li>`;
  panel.shadowRoot.innerHTML = `<style>
    :host{all:initial}.p{position:fixed;right:16px;bottom:16px;z-index:2147483647;width:300px;background:#0b0b0b;color:#fff;border-radius:18px;padding:16px;font:14px/1.4 system-ui,sans-serif;box-shadow:0 12px 40px rgba(0,0,0,.35)}
    b{display:block;font-size:12px;letter-spacing:.12em;color:#ff9ccf;margin-bottom:4px}h4{margin:0 0 10px;font-size:15px}
    ul{list-style:none;margin:0 0 12px;padding:0;display:grid;gap:4px;color:#aaa}.ok{color:#6fe3a0}.bad{color:#ff7f7f}
    .r{display:flex;gap:6px;flex-wrap:wrap}button{all:unset;cursor:pointer;padding:8px 12px;border-radius:99px;background:#ff9ccf;color:#0b0b0b;font-weight:700;font-size:12px}button.g{background:#222;color:#fff}
    small{display:block;color:#888;margin-top:8px}</style>
    <div class="p"><b>R2MAN → OLX</b><h4>${(data.title || "").replace(/[<&]/g, c => c === "<" ? "&lt;" : "&amp;")}</h4>
    ${isPostingPage() ? `<ul>${row(done.title, "Заголовок")}${row(done.description, "Опис")}${row(done.price, "Ціна")}${data.photos?.length ? row(done.photos, `Фото: ${data.photos.length}`) : ""}</ul>
      <small>Категорію, стан і розмір обери сам — у кожної категорії OLX вони різні.</small>`
      : `<ul><li>Натисни «Подати оголошення» — форма заповниться сама.</li></ul>`}
    <div class="r" style="margin-top:10px"><button id="again">Заповнити ще раз</button><button class="g" id="cp">Копіювати опис</button><button class="g" id="x">Готово</button></div></div>`;
  const $ = s => panel.shadowRoot.getElementById(s);
  $("again").onclick = () => { done = {}; force = true; watch(); fill().then(() => force = false); };
  $("cp").onclick = () => navigator.clipboard.writeText(data.description || "");
  $("x").onclick = () => { chrome.storage.local.remove("r2olx"); data = null; render(); };
}
// форма OLX довантажується кроками (поля з'являються після вибору категорії) — стежимо за сторінкою 10 хвилин
function watch(){
  stopAt = Date.now() + 10 * 60e3;
  if(watch.obs) return;
  watch.obs = new MutationObserver(() => { if(Date.now() > stopAt){ watch.obs.disconnect(); watch.obs = null; return; } clearTimeout(timer); timer = setTimeout(fill, 300); });
  watch.obs.observe(document.body, {childList: true, subtree: true});
}
async function load(){
  const {r2olx} = await chrome.storage.local.get("r2olx");
  if(r2olx && Date.now() - r2olx.at > MAX_AGE){ chrome.storage.local.remove("r2olx"); return; }
  if(!r2olx || r2olx.at === data?.at) return;
  data = r2olx; done = {}; watch(); fill();
}
chrome.storage.onChanged.addListener(c => { if(c.r2olx) load(); });
load();
