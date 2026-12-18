// Адмінка R2MAN: товари й замовлення зберігаються в localStorage цього браузера.
// shortcut: пароль перевіряється в браузері — це замок від випадкових людей, а не захист; для справжньої адмінки потрібен сервер.
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const money = n => (+n||0).toLocaleString("uk-UA") + " ₴";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const SIZES = ALL_SIZES, TONES = ["pink","dark","light"];
const ORDER_ST = ["Нове","Підтверджено","Відправлено","Виконано","Скасовано"];
const sku = id => "R2-" + String(id).padStart(4,"0");

function toast(msg){ const t=$("#toast"); t.textContent=msg; t.classList.add("show"); clearTimeout(t._t); t._t=setTimeout(()=>t.classList.remove("show"),2400); }
function store(key, val){
  try { localStorage.setItem(key, JSON.stringify(val)); return true; }
  catch { toast("Не вистачає місця в браузері — зменш кількість або розмір фото"); return false; }
}

// ---------- вхід ----------
async function hash(s){ const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("r2man:" + s)); return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join(""); }
const saved = localStorage.getItem("r2man_admin_pass");
if(!saved) $("#lockHint").textContent = "Перший вхід: придумай пароль (мінімум 4 символи)";
else $("#lockHint").textContent = "Введи пароль адміністратора";
$("#lockForm").addEventListener("submit", async e => {
  e.preventDefault();
  const v = $("#pass").value;
  if(v.length < 4){ $("#lockErr").textContent = "Мінімум 4 символи"; return; }
  const h = await hash(v);
  if(saved && h !== saved){ $("#lockErr").textContent = "Невірний пароль"; $("#pass").select(); return; }
  if(!saved) localStorage.setItem("r2man_admin_pass", h);
  sessionStorage.setItem("r2man_admin","1"); $("#lock").remove();
});
if(sessionStorage.getItem("r2man_admin") === "1") $("#lock").remove();
$("#logout").onclick = () => { sessionStorage.removeItem("r2man_admin"); location.reload(); };

// ---------- дані ----------
// приводимо товар до безпечного вигляду (дані можуть прийти з імпортованого файлу)
function clean(p){
  const num = (v, d=0) => Math.max(0, Math.round(+v || d));
  const str = v => String(v ?? "").trim().slice(0, 2000);
  const out = {
    id: num(p.id), brand: str(p.brand), name: str(p.name), price: num(p.price), cat: str(p.cat),
    icon: ICONS[p.icon] ? p.icon : "tee", tone: TONES.includes(p.tone) ? p.tone : "light",
    stock: num(p.stock), sizes: (Array.isArray(p.sizes) ? p.sizes : []).filter(s => SIZES.includes(s)),
    color: str(p.color), material: str(p.material), desc: str(p.desc),
  };
  if(num(p.old) > out.price) out.old = num(p.old);
  for(const k of ["isNew","top","hidden"]) if(p[k]) out[k] = true;
  const imgs = (Array.isArray(p.imgs) ? p.imgs : p.img ? [p.img] : []).map(String)
    .filter(u => /^(data:image\/(png|jpe?g|webp|gif);base64,|https?:\/\/|img\/|\.?\/?[\w-]+\/)[^"'<>\s]*$/i.test(u));
  if(imgs.length) out.imgs = imgs;
  if(!out.sizes.length) out.sizes = ["ONE SIZE"];
  return out;
}
let items = (JSON.parse(localStorage.getItem("r2man_products") || "null") || window.R2_PRODUCTS).map(clean);
let orders = JSON.parse(localStorage.getItem("r2man_orders") || "[]");
const saveItems = () => store("r2man_products", items);
const saveOrders = () => store("r2man_orders", orders);
const nextId = () => Math.max(0, ...items.map(p => p.id)) + 1;

console.assert(clean({price:"100", old:"50", sizes:["M","<b>"], imgs:['x" onerror=1']}).old === undefined
  && clean({sizes:["M","<b>"]}).sizes.join() === "M"
  && !clean({imgs:['x" onerror=1']}).imgs, "clean() пропустив небезпечні дані");

// ---------- статистика ----------
function renderStats(){
  const live = items.filter(p => !p.hidden), active = orders.filter(o => (o.status||"Нове") !== "Скасовано");
  const fresh = orders.filter(o => !o.status || o.status === "Нове").length;
  $("#newOrders").textContent = fresh; $("#newOrders").hidden = !fresh;
  const cards = [
    ["Товарів на сайті", live.length, `${items.length - live.length} приховано`],
    ["У топі", items.filter(p => p.top).length, "показуються першими"],
    ["Мало на складі", items.filter(p => p.stock < 5).length, `${items.filter(p => !p.stock).length} немає в наявності`],
    ["Замовлення", orders.length, `${fresh} нових`],
    ["Виручка", money(active.reduce((s,o) => s + (o.total||0), 0)), "без скасованих"],
  ];
  $("#stats").innerHTML = cards.map(([t,v,s]) => `<div><span>${t}</span><b>${v}</b><small>${s}</small></div>`).join("");
}

// ---------- таблиця товарів ----------
const sel = new Set();
function thumb(p){ return p.imgs?.length ? `<img src="${esc(p.imgs[0])}" alt="">` : svg(p.icon); }
function filtered(){
  const q = $("#aq").value.trim().toLowerCase(), st = $("#aStatus").value;
  return items.filter(p => (!q || `${p.brand} ${p.name} ${p.cat} ${sku(p.id)}`.toLowerCase().includes(q))
    && (st==="all" || (st==="live" && !p.hidden) || (st==="hidden" && p.hidden) || (st==="top" && p.top)
        || (st==="low" && p.stock < 5) || (st==="out" && !p.stock)));
}
function renderRows(){
  const list = filtered();
  $("#rows").innerHTML = list.length ? list.map(p => {
    const i = items.indexOf(p);
    return `<tr class="${p.hidden?'off':''}">
      <td><input type="checkbox" data-sel="${p.id}" ${sel.has(p.id)?'checked':''} aria-label="Вибрати"></td>
      <td><div class="prod"><span class="th pic ${p.tone}">${thumb(p)}</span><div><b>${esc(p.name)}</b><small>${esc(p.brand)} · ${esc(p.cat)} · ${sku(p.id)}</small></div></div></td>
      <td><b>${money(p.price)}</b>${p.old?`<small><s>${money(p.old)}</s></small>`:''}</td>
      <td><div class="stock"><button data-st="${p.id}:-1" aria-label="Менше">−</button><span class="${p.stock<5?'low':''}">${p.stock}</span><button data-st="${p.id}:1" aria-label="Більше">+</button></div></td>
      <td><div class="tags">
        <button class="tag ${p.hidden?'':'on'}" data-tog="${p.id}:hidden" title="Показати / приховати">${p.hidden?'Приховано':'На сайті'}</button>
        <button class="tag top ${p.top?'on':''}" data-tog="${p.id}:top" title="Підняти в топ">${p.top?'★ TOP':'☆ У топ'}</button>
        ${p.isNew?'<span class="tag">NEW</span>':''}</div></td>
      <td><div class="order"><button data-mv="${p.id}:first" title="На самий верх" ${i?'':'disabled'}>⤒</button><button data-mv="${p.id}:-1" title="Вище" ${i?'':'disabled'}>↑</button><button data-mv="${p.id}:1" title="Нижче" ${i<items.length-1?'':'disabled'}>↓</button></div></td>
      <td><div class="rowact"><button data-ed="${p.id}">Змінити</button><button data-dup="${p.id}">Копія</button><a href="index.html#product-${p.id}" target="_blank" title="Подивитись на сайті">↗</a><button class="danger" data-del="${p.id}" aria-label="Видалити">✕</button></div></td>
    </tr>`;}).join("") : `<tr><td colspan="7" class="empty-row">Нічого не знайдено</td></tr>`;
  $("#checkAll").checked = list.length && list.every(p => sel.has(p.id));
  $("#bulk").hidden = !sel.size; $("#bulkN").textContent = `Вибрано: ${sel.size}`;
  renderStats();
}

function update(id, fn, msg){ const p = items.find(x => x.id===id); fn(p); if(saveItems()){ renderRows(); if(msg) toast(msg); } }
function move(id, dir){
  const i = items.findIndex(p => p.id===id), [p] = items.splice(i,1);
  items.splice(dir==="first" ? 0 : Math.max(0, Math.min(items.length, i + +dir)), 0, p);
  saveItems(); renderRows();
}
function remove(ids){
  if(!confirm(ids.length > 1 ? `Видалити ${ids.length} товарів?` : `Видалити «${items.find(p=>p.id===ids[0]).name}»?`)) return false;
  items = items.filter(p => !ids.includes(p.id)); ids.forEach(id => sel.delete(id));
  saveItems(); renderRows(); toast(ids.length > 1 ? "Товари видалено" : "Товар видалено"); return true;
}

// ---------- форма товару ----------
const F = $("#pform"); let editing = null, fphotos = [];
const BRANDS_BASE = ["Nike","Jordan","Adidas","Puma","New Balance","Reebok","Converse","Vans","Carhartt WIP","The North Face","Stüssy","Supreme","Champion","Dickies","Levi's","Tommy Hilfiger","Calvin Klein","Ralph Lauren","Lacoste","Stone Island"];
const ICON_NAMES = {tee:"Футболка",hoodie:"Худі",sweat:"Світшот",jacket:"Куртка",pants:"Штани",shorts:"Шорти",sneaker:"Кросівки",beanie:"Шапка",bag:"Сумка"};
const radios = (name, list, label = v => esc(v)) => list.map(v => `<label class="opt"><input type="radio" name="${name}" value="${esc(v)}"><span>${label(v)}</span></label>`).join("");
$("#pickIcon").innerHTML = radios("icon", Object.keys(ICONS), k => svg(k) + `<em>${ICON_NAMES[k]||k}</em>`);
$("#pickTone").innerHTML = radios("tone", TONES, t => `<i class="pic ${t}"></i><em>${{pink:"Рожевий",dark:"Чорний",light:"Світлий"}[t]}</em>`);
$("#szpick").innerHTML = Object.entries(SIZE_GROUPS).map(([g, list]) => `
  <div class="szgroup"><div class="szhead"><b>${g}</b>${list.length>1?`<button type="button" data-szall="${g}">Усі</button><button type="button" data-sznone="${g}">Очистити</button>`:''}</div>
  <div class="chips-pick sz">${list.map(s => `<label class="opt"><input type="checkbox" name="sizes" value="${s}"><span>${s}</span></label>`).join("")}</div></div>`).join("");
const pickers = () => {
  const brands = [...new Set([...items.map(x=>x.brand), ...BRANDS_BASE])].filter(Boolean).sort((a,b)=>a.localeCompare(b));
  const cats = [...new Set([...CATEGORIES, ...items.map(x=>x.cat)])].filter(Boolean);
  $("#pickBrand").innerHTML = radios("brand", brands);
  $("#pickCat").innerHTML = radios("cat", cats, c => CAT_ICON[c] ? svg(CAT_ICON[c]) + esc(c) : esc(c));
  $("#pickColor").innerHTML = radios("color", Object.keys(COLORS), c => `<i style="background:${COLORS[c]}"></i>${esc(c)}`);
};
function setRadio(name, value, otherName){
  const r = F.querySelector(`input[name="${name}"][value="${CSS.escape(value||"")}"]`);
  if(r) r.checked = true; else if(otherName) F.elements[otherName].value = value || "";
}
function formInfo(){
  const pr = +F.elements.price.value, old = +F.elements.old.value;
  $("#calc").innerHTML = pr && old > pr ? `Знижка <b>−${Math.round((1-pr/old)*100)}%</b> · економія ${money(old-pr)}` : old && old <= pr ? `<span class="danger">Стара ціна має бути більшою за нову</span>` : "";
  $("#szCount").textContent = `вибрано ${F.querySelectorAll('[name=sizes]:checked').length}`;
}
function renderPhotos(){
  $("#photos").innerHTML = fphotos.map((u,k) => `<div class="ph"><img src="${esc(u)}" alt=""><div>${k?`<button type="button" data-phl="${k}" title="Зробити головним">★</button>`:'<em>Головне</em>'}<button type="button" data-phx="${k}" title="Прибрати">✕</button></div></div>`).join("") || "<p class='hint'>Фото немає — на сайті буде іконка.</p>";
}
function openForm(p){
  editing = p?.id ?? null; F.reset(); pickers(); $("#ferr").textContent = "";
  $("#ftitle").textContent = p ? `Редагування · ${sku(p.id)}` : "Новий товар";
  $("#fdel").hidden = !p;
  const v = p || {tone:"light", icon:"tee", stock:1, sizes:[]};
  for(const k of ["name","price","old","stock","material","desc"]) F.elements[k].value = v[k] ?? "";
  for(const k of ["isNew","top","hidden"]) F.elements[k].checked = !!v[k];
  F.querySelectorAll("[name=sizes]").forEach(c => c.checked = v.sizes.includes(c.value));
  setRadio("brand", v.brand, "brandOther"); setRadio("cat", v.cat); setRadio("color", v.color, "colorOther");
  setRadio("icon", v.icon); setRadio("tone", v.tone);
  fphotos = [...(v.imgs||[])]; renderPhotos(); formInfo();
  $("#edit").showModal(); $(".dbody").scrollTop = 0;
}
function readForm(){
  const fd = new FormData(F), d = Object.fromEntries(fd);
  d.brand = d.brandOther.trim() || d.brand || ""; d.color = d.colorOther.trim() || d.color || "";
  d.sizes = fd.getAll("sizes");
  for(const k of ["isNew","top","hidden"]) d[k] = !!d[k];
  d.imgs = fphotos;
  return d;
}
F.addEventListener("submit", e => {
  e.preventDefault();
  const d = readForm();
  const err = !d.name.trim() ? "Введи назву товару" : !d.brand ? "Вибери бренд" : !d.cat ? "Вибери категорію"
    : !(+d.price > 0) ? "Вкажи ціну" : d.stock === "" ? "Вкажи залишок" : !d.color ? "Вибери колір"
    : !d.sizes.length ? "Вибери хоча б один розмір" : d.old && +d.old <= +d.price ? "Стара ціна має бути більшою за нову" : "";
  if(err){ $("#ferr").textContent = err; bump($("#ferr")); return; }
  if(d.sizes.includes("ONE SIZE") && d.sizes.length > 1) d.sizes = ["ONE SIZE"];
  if(editing === null){ items.unshift(clean({...d, id:nextId()})); }
  else { const i = items.findIndex(p => p.id===editing); items[i] = clean({...d, id:editing}); }
  if(saveItems()){ $("#edit").close(); renderRows(); toast(editing === null ? "Товар додано" : "Зміни збережено"); }
});
function bump(el){ el.classList.remove("shake"); void el.offsetWidth; el.classList.add("shake"); }
F.addEventListener("input", formInfo);
F.addEventListener("change", e => {
  const t = e.target;
  if(t.name==="brand") F.elements.brandOther.value = "";
  if(t.name==="color") F.elements.colorOther.value = "";
  if(t.name==="cat" && CAT_ICON[t.value]) setRadio("icon", CAT_ICON[t.value]);
  formInfo();
});
F.elements.brandOther.addEventListener("input", () => F.querySelectorAll("[name=brand]").forEach(r => r.checked = false));
F.elements.colorOther.addEventListener("input", () => F.querySelectorAll("[name=color]").forEach(r => r.checked = false));
F.addEventListener("click", e => {
  const t = e.target.closest("button"); if(!t) return;
  const g = t.dataset.szall || t.dataset.sznone;
  if(g){ F.querySelectorAll(".szgroup").forEach(box => { if(box.querySelector("b").textContent===g) box.querySelectorAll("input").forEach(c => c.checked = !!t.dataset.szall); }); formInfo(); }
  if(t.dataset.step){ const s = F.elements.stock; s.value = Math.max(0, (+s.value||0) + +t.dataset.step); }
});
$("#fclose").onclick = $("#fcancel").onclick = () => $("#edit").close();
$("#fdel").onclick = () => { if(remove([editing])) $("#edit").close(); };

// фото: стискаємо до 900px, щоб влізло в пам'ять браузера
function shrink(file){
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, 900 / Math.max(img.width, img.height)), c = document.createElement("canvas");
      c.width = Math.round(img.width*k); c.height = Math.round(img.height*k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      res(c.toDataURL("image/jpeg", .82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(); };
    img.src = url;
  });
}
$("#photoFile").addEventListener("change", async e => {
  for(const f of e.target.files){ try { fphotos.push(await shrink(f)); } catch { toast(`Не вдалося відкрити ${f.name}`); } }
  e.target.value = ""; renderPhotos();
});
$("#photoUrlAdd").onclick = () => {
  const u = $("#photoUrl").value.trim();
  if(!clean({imgs:[u]}).imgs) return toast("Невірне посилання на фото");
  fphotos.push(u); $("#photoUrl").value = ""; renderPhotos();
};

// ---------- замовлення ----------
$("#oStatus").innerHTML = `<option value="">Усі статуси</option>` + ORDER_ST.map(s => `<option>${s}</option>`).join("");
function renderOrders(){
  const q = $("#oq").value.trim().toLowerCase(), st = $("#oStatus").value;
  const list = orders.map((o,k) => ({o,k})).reverse().filter(({o}) =>
    (!st || (o.status||"Нове")===st) && (!q || `${o.id} ${o.customer?.name} ${o.customer?.phone}`.toLowerCase().includes(q)));
  $("#orders").innerHTML = list.length ? list.map(({o,k}) => {
    const c = o.customer || {}, s = o.status || "Нове";
    return `<article class="ord st-${ORDER_ST.indexOf(s)}">
      <header><b>№ ${esc(o.id)}</b><span>${new Date(o.date).toLocaleString("uk-UA")}</span>
        <select data-ost="${k}" aria-label="Статус">${ORDER_ST.map(x => `<option ${x===s?'selected':''}>${x}</option>`).join("")}</select></header>
      <div class="ord-body">
        <div><b>${esc(c.name)}</b><a href="tel:${esc(c.phone)}">${esc(c.phone)}</a><span>${esc(c.city)}, НП ${esc(c.branch)}</span><span>${esc(c.pay)}</span>${c.comment?`<em>«${esc(c.comment)}»</em>`:''}</div>
        <ul>${(o.items||[]).map(i => `<li>${esc(i.brand)} ${esc(i.name)} · ${esc(i.size)} × ${i.qty}<b>${money(i.price*i.qty)}</b></li>`).join("")}</ul>
      </div>
      <footer><span>Разом: <b>${money(o.total)}</b></span><button class="danger" data-odel="${k}">Видалити</button></footer>
    </article>`;}).join("") : `<p class="empty-row">Замовлень немає</p>`;
  renderStats();
}

// ---------- експорт / імпорт ----------
function download(name, text, type){
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], {type})); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
$("#export").onclick = () => {
  download("products.js", "// Товари магазину. Згенеровано в адмінці R2MAN " + new Date().toLocaleString("uk-UA") + "\nwindow.R2_PRODUCTS = " + JSON.stringify(items, null, 1) + ";\n", "text/javascript");
  toast("Заміни цим файлом assets/products.js");
};
$("#backup").onclick = () => download(`r2man-backup-${new Date().toISOString().slice(0,10)}.json`, JSON.stringify({products:items, orders}, null, 1), "application/json");
$("#import").addEventListener("change", async e => {
  const f = e.target.files[0]; e.target.value = ""; if(!f) return;
  try {
    const d = JSON.parse(await f.text()), list = Array.isArray(d) ? d : d.products;
    if(!Array.isArray(list)) throw 0;
    if(!confirm(`Замінити товари (${items.length}) на товари з файлу (${list.length})?`)) return;
    items = list.map(clean);
    if(Array.isArray(d.orders) && confirm("У файлі є замовлення. Замінити й їх?")){ orders = d.orders; saveOrders(); }
    saveItems(); renderRows(); renderOrders(); toast("Імпортовано");
  } catch { toast("Це не схоже на файл резервної копії R2MAN"); }
});
$("#resetAll").onclick = () => {
  if(!confirm("Скасувати всі зміни в товарах і повернутись до assets/products.js?")) return;
  localStorage.removeItem("r2man_products"); items = window.R2_PRODUCTS.map(clean); sel.clear(); renderRows(); toast("Повернуто товари з файлу");
};

// ---------- події ----------
document.addEventListener("click", e => {
  const t = e.target.closest("button"); if(!t) return;
  const d = t.dataset, [id, arg] = (d.st||d.tog||d.mv||"").split(":");
  if(d.view){
    $$(".atabs button").forEach(b => b.classList.toggle("on", b===t));
    $("#vProducts").hidden = d.view!=="products"; $("#vOrders").hidden = d.view!=="orders";
    d.view==="orders" ? renderOrders() : renderRows();
  }
  else if(d.st) update(+id, p => p.stock = Math.max(0, p.stock + +arg));
  else if(d.tog) update(+id, p => p[arg] ? delete p[arg] : p[arg] = true,
    arg==="top" ? "Топ оновлено" : "Видимість змінено");
  else if(d.mv) move(+id, arg);
  else if(d.ed) openForm(items.find(p => p.id==d.ed));
  else if(d.dup){ const p = items.find(x => x.id==d.dup), i = items.indexOf(p);
    items.splice(i+1, 0, clean({...p, id:nextId(), name:p.name+" (копія)", hidden:true, top:false}));
    saveItems(); renderRows(); toast("Копію створено (прихована)"); }
  else if(d.del) remove([+d.del]);
  else if(d.bulk){
    const ids = [...sel];
    if(d.bulk==="del") return remove(ids);
    items.forEach(p => { if(!sel.has(p.id)) return;
      if(d.bulk==="show") delete p.hidden; if(d.bulk==="hide") p.hidden = true;
      if(d.bulk==="top") p.top = true; if(d.bulk==="untop") delete p.top; });
    if(saveItems()){ renderRows(); toast(`Оновлено товарів: ${ids.length}`); }
  }
  else if(d.phx){ fphotos.splice(+d.phx,1); renderPhotos(); }
  else if(d.phl){ fphotos.unshift(...fphotos.splice(+d.phl,1)); renderPhotos(); }
  else if(d.odel){ if(confirm("Видалити замовлення?")){ orders.splice(+d.odel,1); saveOrders(); renderOrders(); } }
  else if(t.id==="addNew") openForm(null);
});
document.addEventListener("change", e => {
  const t = e.target, d = t.dataset;
  if(d.sel){ t.checked ? sel.add(+d.sel) : sel.delete(+d.sel); renderRows(); }
  else if(t.id==="checkAll"){ filtered().forEach(p => t.checked ? sel.add(p.id) : sel.delete(p.id)); renderRows(); }
  else if(t.id==="aStatus") renderRows();
  else if(t.id==="oStatus") renderOrders();
  else if(d.ost){ orders[+d.ost].status = t.value; saveOrders(); renderOrders(); toast(`Статус: ${t.value}`); }
});
$("#aq").addEventListener("input", renderRows);
$("#oq").addEventListener("input", renderOrders);
// якщо в іншій вкладці оформили замовлення — оновлюємо
addEventListener("storage", e => { if(e.key==="r2man_orders"){ orders = JSON.parse(e.newValue||"[]"); renderOrders(); } });

renderRows();
