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
  el.blur();
}
async function setPhotos(input, urls){
  const dt = new DataTransfer();
  for(const [i, u] of urls.entries()){ const b = await (await fetch(u)).blob(); dt.items.add(new File([b], `photo-${i+1}.${(b.type.split("/")[1]||"jpg").replace("jpeg","jpg")}`, {type: b.type || "image/jpeg"})); }
  input.files = dt.files; input.dispatchEvent(new Event("input", {bubbles: true})); input.dispatchEvent(new Event("change", {bubbles: true}));
}
const isPostingPage = () => /adding|post-new-ad|editing|nove-ogolo|novoe-obyav/i.test(location.pathname) || [...document.querySelectorAll("textarea")].some(visible);

// ---------- параметри «Про товар»: кнопки (Стан) і випадаючі списки (Розмір, Колір…) ----------
const sleep = ms => new Promise(r => setTimeout(r, ms));
const norm = s => String(s || "").toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ").trim();
const leaves = () => [...document.querySelectorAll("body *")].filter(e => !e.closest("#r2man-olx") && visible(e) && e.childElementCount === 0 && norm(e.textContent));
const after = (a, b) => a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING;
// підпис поля: «Розмір», «Стан *»
const lblText = e => norm(e.textContent).replace(/\s*\*$/, "");
const findLabel = text => { const ls = leaves(); return ls.find(e => lblText(e) === norm(text)) || ls.find(e => lblText(e).length < 30 && lblText(e).startsWith(norm(text) + " ")); }; // «Розмір взуття» теж підходить
// найкращий варіант зі списку: точний збіг → починається з → значення містить варіант (раніше в тексті = краще, «80% бавовна, 20% поліестер» → «Бавовна»)
function bestOption(opts, value){
  const v = norm(value), t = o => norm(o.textContent);
  return opts.find(o => t(o) === v) || opts.find(o => t(o).startsWith(v) || v.startsWith(t(o)))
    || opts.filter(o => t(o).length > 2 && v.includes(t(o))).sort((a, b) => v.indexOf(t(a)) - v.indexOf(t(b)))[0];
}
console.assert(bestOption([{textContent:"Поліестер"},{textContent:"Бавовна"}], "80% бавовна, 20% поліестер").textContent === "Бавовна"
  && bestOption([{textContent:"Всесезонний"}], "Всесезон") && !bestOption([{textContent:"XL"}], "M"), "bestOption");
// розмір на OLX може бути «42», «EU 42», «42 EU», «M (48)» — пробуємо варіанти
const variants = v => [...new Set([v, String(v).replace(/^eu\s*/i, ""), `EU ${v}`, `${v} EU`, `${v} (EU)`])];
// значення може бути списком варіантів («Зимовий», «Зима») — беремо перший, що є на OLX
const cands = v => Array.isArray(v) ? v : [v];
const pick = (opts, value) => { for(const c of cands(value)) for(const v of variants(c)){ const o = bestOption(opts, v); if(o) return o; } };
const bestOf = (opts, value) => { for(const c of cands(value)){ const o = bestOption(opts, c); if(o) return [o, c]; } return []; };
const diag = {}; // що бачило розширення там, де не вийшло — для звіту
const scrollerOf = el => { for(let n = el; n && n !== document.body; n = n.parentElement) if(n.scrollHeight > n.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(n).overflowY)) return n; };
const press = el => { for(const t of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) el.dispatchEvent(new MouseEvent(t, {bubbles: true, cancelable: true, view: window})); };
const ours = () => Object.values(FIELDS).map(findField).filter(Boolean);
async function setParam(label, value){
  const keep = ours().map(el => [el, el.value]);
  try { return await setParamRaw(label, value); }
  finally { for(const [el, v] of keep) if(el.isConnected && el.value !== v) setValue(el, v); }
}
async function setParamRaw(label, value){
  const lbl = findLabel(label); if(!lbl) return null; // поля ще немає (не вибрана категорія)
  // контейнер поля: піднімаємось від підпису, поки не з'явиться щось клікабельне після нього
  let box = lbl, ctl;
  for(let i = 0; i < 4 && !ctl; i++){ box = box.parentElement; if(!box) break;
    ctl = [...box.querySelectorAll('button, [role="button"], [role="combobox"], [aria-haspopup], [tabindex="0"], input:not([type=hidden]), select')].find(x => visible(x) && after(lbl, x)); }
  if(!ctl) return null;
  // кнопки-варіанти поруч (Вживане / Нове)
  const [btn, bv] = bestOf([...box.querySelectorAll('button, [role="button"], [role="radio"], label')].filter(x => visible(x) && after(lbl, x) && norm(x.textContent).length < 40), value);
  if(btn && norm(btn.textContent) === norm(bv)){ press(btn); return true; }
  if(ctl.tagName === "SELECT"){ const [o] = bestOf([...ctl.options], value); if(!o) return "fail"; ctl.value = o.value; ctl.dispatchEvent(new Event("change", {bubbles: true})); return true; }
  if(!force && !/^(обрати|выбрать|оберіть|виберіть)?$/.test(norm(ctl.textContent || ctl.value))) return true; // уже вибрано людиною
  // випадаючий список: відкриваємо і шукаємо нові пункти, що з'явились
  const before = new Set(leaves()), optSel = '[role="option"], [role="menuitem"], [role="menuitemcheckbox"], li';
  const beforeOpts = new Set(document.querySelectorAll(optSel));
  document.activeElement?.blur?.(); const prev = document.activeElement;
  press(ctl); await sleep(500);
  // нові пункти: «листки» + цілі пункти списку (у пошуку OLX підсвічує збіг: «<b>AS</b>ICS» — тоді листок неповний)
  const fresh = () => [...leaves().filter(e => !before.has(e)), ...[...document.querySelectorAll(optSel)].filter(e => !beforeOpts.has(e) && visible(e) && !e.closest("#r2man-olx"))];
  let opts = fresh(), o = pick(opts, value);
  const ae = document.activeElement;
  const search = ae?.tagName === "INPUT" && ae !== ctl && ae !== prev && !ours().includes(ae) && !/^(number|file|checkbox|radio)$/.test(ae.type) ? ae : null;
  if(!o && search){ setValue(search, cands(value)[0]); await sleep(700); opts = fresh().filter(e => e !== search); o = pick(opts, value); }
  // довгий список може домальовуватись при прокрутці
  const sc = !o && opts[0] && scrollerOf(opts[0]);
  for(let i = 0; sc && !o && i < 20 && sc.scrollTop + sc.clientHeight < sc.scrollHeight; i++){ sc.scrollTop += sc.clientHeight * .8; await sleep(200); opts = fresh(); o = pick(opts, value); }
  if(o){
    const target = o.closest('[role="option"], [role="menuitemcheckbox"], li, button, label') || o;
    const cb = target.querySelector?.('input[type="checkbox"], input[type="radio"]');
    press(cb && !cb.checked ? cb : target); await sleep(300);
    // список з галочками закривається кнопкою «Застосувати»/«Готово»
    const ok = fresh().find(e => /^(застосувати|готово|вибрати|обрати|ок|ok|применить)$/.test(norm(e.textContent)));
    if(ok) press(ok.closest("button") || ok);
    await sleep(250); return true;
  }
  diag[label] = {value, field: (box.outerHTML || "").slice(0, 1500), options: opts.slice(0, 80).map(e => e.textContent.trim())};
  document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", {key: "Escape", bubbles: true})); press(document.body);
  return "fail";
}

let data = null, done = {}, force = false, busy = false, panel, timer, stopAt = 0;
async function fill(){
  if(!data || !isPostingPage()) return render();
  if(busy) return; busy = true;
  try { await fillAll(); } finally { busy = false; }
  render();
}
async function fillAll(){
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
  // «Приватна особа / Бізнес» — обираємо «Бізнес» (не чіпаємо меню й посилання сайту)
  if(data.business && done.biz !== true){
    const t = [...document.querySelectorAll('label, button, [role="radio"], [role="tab"], span, p, div')]
      .filter(e => visible(e) && norm(e.textContent) === "бізнес" && !e.closest("header, nav, footer, a, #r2man-olx")).pop(); // найглибший
    if(t){ const el = t.closest('button, [role="radio"], [role="tab"], label') || t, r = el.querySelector?.('input[type="radio"]');
      if(!(r && r.checked) && el.getAttribute("aria-checked") !== "true") press(r || el); done.biz = true; }
  }
  for(const [label, value] of Object.entries(data.params || {})){
    if(!value || done["p:" + label]) continue; // «fail» не повторюємо, інакше список відкривався б по колу
    const r = await setParam(label, value); if(r) done["p:" + label] = r;
  }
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
    ${isPostingPage() ? `<ul>${row(done.title, "Заголовок")}${row(done.description, "Опис")}${row(done.price, "Ціна")}${data.photos?.length ? row(done.photos, `Фото: ${data.photos.length}`) : ""}${data.business ? row(done.biz, "Бізнес") : ""}${Object.entries(data.params || {}).filter(([, v]) => v).map(([k, v]) => row(done["p:" + k], `${k}: ${String(cands(v)[0]).replace(/[<&]/g, "")}`)).join("")}</ul>
      <small>Спершу обери категорію — пункти «Про товар» заповняться, щойно з'являться. ✕ — такого варіанту немає на OLX, обери вручну.</small>`
      : `<ul><li>Натисни «Подати оголошення» — форма заповниться сама.</li></ul>`}
    <div class="r" style="margin-top:10px"><button id="again">Заповнити ще раз</button><button class="g" id="cp">Копіювати опис</button><button class="g" id="x">Готово</button>${Object.keys(diag).length ? '<button class="g" id="rep">Скопіювати звіт для розробника</button>' : ""}</div></div>`;
  const $ = s => panel.shadowRoot.getElementById(s);
  $("again").onclick = () => { done = {}; force = true; watch(); fill().then(() => force = false); };
  $("cp").onclick = () => navigator.clipboard.writeText(data.description || "");
  if($("rep")) $("rep").onclick = () => navigator.clipboard.writeText(JSON.stringify({url: location.href, diag}, null, 1)).then(() => $("rep").textContent = "Скопійовано — встав у чат");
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
