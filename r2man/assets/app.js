// Товари: зі спільної бази (index.html підставляє їх у R2_PRODUCTS), інакше — assets/products.js
// або правки з адмінки в цьому ж браузері (лише без бази).
const ALL_PRODUCTS = ((!window.R2_CLOUD && JSON.parse(localStorage.getItem("r2man_products") || "null")) || window.R2_PRODUCTS).map(p => ({...p, ...normCat(p), isNew: isFresh(p)}));
// налаштування з адмінки (локальні) або з products.js; посилання вже перевірені адмінкою, але тут ще раз — це межа довіри
{
  const S = {...window.R2_SETTINGS, ...(!window.R2_CLOUD && JSON.parse(localStorage.getItem("r2man_settings") || "null"))};
  const ann = document.getElementById("announce");
  if(ann && S.announce){ ann.textContent = ""; S.announce.split(" / ").forEach((t,i) => { if(i) ann.append(" ", Object.assign(document.createElement("i"), {textContent:"/"}), " "); ann.append(Object.assign(document.createElement("span"), {textContent:t})); }); }
  document.querySelectorAll("[data-s]").forEach(el => { const k = el.dataset.s, v = S[k]; if(!v) return;
    if(k==="phone"){ el.textContent = v; el.href = "tel:" + v.replace(/[^+\d]/g, ""); }
    else if(k==="hours") el.textContent = v;
    else if(/^https?:\/\//.test(v)) el.href = v; });
}
const PRODUCTS = ALL_PRODUCTS.filter(p => !p.hidden);
// ---------- акції: «Приведи друга» (?ref=логін) і кожне N-те замовлення зі знижкою ----------
const setN = (k, d) => { const v = window.R2_SETTINGS?.[k]; return v === "" || v == null ? d : +v || 0; };
const REF = {off: setN("refOff", 150), bonus: setN("refBonus", 200), loyalN: setN("loyalN", 5), loyalOff: setN("loyalOff", 200)};
const GIFT = '<svg class="gift" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/></svg>';
const refOk = v => /^[\w.-]{2,40}$/.test(v || "");
{ const u = new URL(location.href), r = u.searchParams.get("ref");
  if(refOk(r)){ localStorage.setItem("r2man_ref", r.toLowerCase()); u.searchParams.delete("ref"); history.replaceState(null, "", u.pathname + u.search + u.hash); } }
// знижка діє, якщо прийшов за чужим посиланням і ще не замовляв із цього браузера (менеджер додатково бачить у CRM, чи телефон уже замовляв)
const refCode = () => { const r = localStorage.getItem("r2man_ref"); return REF.off > 0 && refOk(r) && r !== me()?.key && r !== me()?.login?.toLowerCase() && !JSON.parse(localStorage.getItem("r2man_orders") || "[]").length ? r : ""; };
const refOff = () => refCode() ? Math.min(REF.off, sub()) : 0;
// «Приведи друга» одноразова: перше підтверджене замовлення друга дає REF.bonus на власне замовлення того, хто привів.
// Кожне REF.loyalN-те замовлення акаунта — мінус REF.loyalOff. Ті самі правила, що й у referrals.sql
const dead = o => o.status === "Скасовано" || o.status === "Відмова";
const BONUS_ST = ["Підтверджено", "Відправлено", "Виконано"];
const localOrders = () => JSON.parse(localStorage.getItem("r2man_orders") || "[]");
const myOrders = (l, os) => os.filter(o => String(o.user).toLowerCase() === l && !dead(o));
const bonusLocal = (l, os = localOrders()) => Math.max(0, Math.min(1, os.filter(o => o.ref === l && BONUS_ST.includes(o.status)).length) - myOrders(l, os).reduce((s, o) => s + (+o.refUse || 0), 0));
let myBonus = 0, myCount = 0, bonusFor = "";
async function loadBonus(){
  const u = me(); bonusFor = u?.key || ""; myBonus = myCount = 0; if(!u) return;
  const l = String(u.login || u.key).toLowerCase();
  try { [myBonus, myCount] = HAS_CLOUD ? await Promise.all([REF.bonus ? CLOUD.refBonus(l) : 0, REF.loyalN ? CLOUD.orderCount(l) : 0]) : [bonusLocal(l), myOrders(l, localOrders()).length]; }
  catch(e){ myBonus = myCount = 0; console.warn("Акції недоступні — запусти referrals.sql", e); }
}
const bonusOff = () => me() ? Math.min(myBonus * REF.bonus, Math.max(0, sub() - refOff())) : 0;
const loyalNow = () => !!me() && REF.loyalN > 0 && REF.loyalOff > 0 && (myCount + 1) % REF.loyalN === 0; // це замовлення — кожне N-те
const loyalOff = () => loyalNow() ? Math.min(REF.loyalOff, Math.max(0, sub() - refOff() - bonusOff())) : 0;
const disc = () => refOff() + bonusOff() + loyalOff();

const $ = s => document.querySelector(s);
const money = n => n.toLocaleString("uk-UA") + " ₴";
const priceH = n => `<span class="pv">${n.toLocaleString("uk-UA")}<small>₴</small></span>`; // гривня дрібніше, лише в ціні
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const photos = p => p.imgs?.length ? p.imgs : p.img ? [p.img] : [];
const art = p => photos(p).length ? `<img src="${photos(p)[0]}" alt="${esc(p.brand+' '+p.name)}" loading="lazy" decoding="async" draggable="false">` : svg(p.icon);
const uniq = key => [...new Set(PRODUCTS.flatMap(p => p[key]))];
const CATS = uniq("cat").sort((a,b) => (CATEGORIES.indexOf(a)+1||99) - (CATEGORIES.indexOf(b)+1||99)), BRANDS = uniq("brand").sort(), SIZES = ALL_SIZES.filter(s => PRODUCTS.some(p => p.sizes.includes(s)));
const PRICES = PRODUCTS.length ? PRODUCTS.map(p=>p.price) : [0];
const PMIN = Math.floor(Math.min(...PRICES)/100)*100;
const PMAX = Math.max(Math.ceil(Math.max(...PRICES)/100)*100, PMIN + 100); // повзунку потрібен ненульовий діапазон
const PSTEP = PMAX - PMIN >= 1000 ? 100 : 1; // дешевий каталог — крок 1 ₴, інакше повзунок має 1–2 положення
const HEART = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 20.5s-7.6-4.5-9.4-9.2C1.2 7.6 3.6 4.5 7 4.5c2 0 3.7 1.1 5 2.9 1.3-1.8 3-2.9 5-2.9 3.4 0 5.8 3.1 4.4 6.8-1.8 4.7-9.4 9.2-9.4 9.2Z"/></svg>';
const sku = id => "R2-" + String(id).padStart(4,"0"); // той самий формат, що в адмінці
// пошук за ID: «12», «#12», «R2-0012», «r20012» → 12
const idQ = q => { const m = q.trim().toLowerCase().match(/^(?:id\s*)?(?:r2-?)?#?0*(\d{1,6})$/); return m ? +m[1] : null; };
console.assert(idQ("12")===12 && idQ("#12")===12 && idQ("R2-0012")===12 && idQ("id 7")===7 && idQ("худі")===null, "idQ");
const hit = (p, q) => `${p.brand} ${p.name} ${p.cat} ${p.sub} ${pcolors(p).join(" ")} ${sku(p.id)}`.toLowerCase().includes(q) || p.id === idQ(q);
const sale = p => p.old ? Math.round((1-p.price/p.old)*100) : 0;

const f = {q:"", genders:new Set(), cats:new Set(), subs:new Set(), brands:new Set(), colors:new Set(), sizes:new Set(), min:null, max:null, sort:"pop", fav:false, flags:new Set()};
let cart = JSON.parse(localStorage.getItem("r2man_cart") || "[]");
const favs = new Set(JSON.parse(localStorage.getItem("r2man_favs") || "[]"));
const picked = {}; // вибраний розмір для кожного товару
let step = "cart";
const seen = JSON.parse(localStorage.getItem("r2man_seen") || "[]");
let cols = Math.max(4, +localStorage.getItem("r2man_cols") || 4); // старий вибір «3» → 4
// у кошику й замовленні — лише те, що треба, без фото (фото в base64 роздували замовлення понад ліміт бази й переповнювали пам'ять браузера)
const slim = i => ({id:i.id, brand:i.brand, name:i.name, sub:i.sub, tone:i.tone, icon:i.icon, price:i.price, size:i.size, color: PRODUCTS.find(p => p.id === i.id)?.colors ? i.color : undefined, qty:i.qty, pre: i.pre ?? (PRODUCTS.find(p => p.id === i.id)?.pre || undefined)});
const mix = p => p.prePrice > 0 && p.prePrice < p.price; // є і «сьогодні», і дешевше «під замовлення»
const preMode = {}, pcol = {}; // pcol: id → вибраний колір // id → true, якщо в товарі обрано «під замовлення»
const isPre = p => mix(p) ? !!preMode[p.id] : !!p.pre; // з двома цінами вирішує вибір покупця
const pkH = p => isPre(p) ? `<span class="pk">Ціна під замовлення</span>` : mix(p) ? `<span class="pk">Ціна на вже</span>` : "";
const stockH = p => isPre(p) ? `<span class="stockline pre"><i></i>Під замовлення · доставка до 14 днів</span>` : `<span class="stockline"><i></i>${mix(p) ? "В наявності · відправка сьогодні" : "В наявності"}</span>`;
const full = i => ({...PRODUCTS.find(p => p.id === i.id), ...i}); // фото для показу беремо з каталогу
function save(){ localStorage.setItem("r2man_cart", JSON.stringify(cart.map(slim))); }
// товари, які в адмінці видалили або приховали, прибираємо з кошика, обраного й переглянутих; ціну й назву беремо актуальні
{
  const byId = new Map(PRODUCTS.map(p => [p.id, p])), n = cart.length + favs.size;
  cart = cart.filter(i => byId.get(i.id)?.sizes.includes(i.size)).map(i => ({...byId.get(i.id), size:i.size, color: pcolors(byId.get(i.id)).includes(i.color) ? i.color : byId.get(i.id).color, qty:Math.max(1, Math.min(99, parseInt(i.qty) || 1))}));
  for(const id of favs) if(!byId.has(id)) favs.delete(id);
  for(let k = seen.length - 1; k >= 0; k--) if(!byId.has(seen[k])) seen.splice(k, 1);
  save(); localStorage.setItem("r2man_favs", JSON.stringify([...favs])); localStorage.setItem("r2man_seen", JSON.stringify(seen));
  if(cart.length + favs.size < n){ const t = () => toast("Деякі товари більше недоступні — ми прибрали їх з кошика й обраного"); document.readyState === "complete" ? t() : addEventListener("load", t); }
}
// товари змінили в адмінці в іншій вкладці — перезавантажуємо, щоб кошик і каталог були актуальні
addEventListener("storage", e => { if(e.key==="r2man_products") location.reload(); });

// ---------- фільтри ----------
const checks = (key, list, field, icons) => list.map(v => `<label class="check"><input type="checkbox" data-f="${key}" value="${esc(v)}">${icons ? uiIcon(icons[v]) : ""}<span>${esc(v)}</span><em>${PRODUCTS.filter(p=>p[field]===v).length}</em></label>`).join("");
// категорія + її підкатегорії (показуються, коли категорію відмічено)
$("#fCats").innerHTML = CATS.map(c => { const subs = (CAT_TREE[c] || []).filter(s => PRODUCTS.some(p => p.sub===s));
  return checks("cats", [c], "cat", CAT_ICON) + (subs.length ? `<div class="subs">${checks("subs", subs, "sub")}</div>` : ""); }).join("");
$("#fBrands").innerHTML = checks("brands", BRANDS, "brand");
// фільтр за кольором: кружечок кольору + кількість; група прихована, якщо кольорів менше двох
const colN = c => PRODUCTS.filter(p => pcolors(p).includes(c)).length;
const COLS = [...new Set(PRODUCTS.flatMap(pcolors))].sort((a,b) => colN(b) - colN(a));
$("#fColorG").hidden = COLS.length < 2;
$("#fColors").innerHTML = COLS.map(c => `<label class="check"><input type="checkbox" data-f="colors" value="${esc(c)}"><i class="sw" style="background:${colorBg(c)}"></i>${esc(c)}<em>${colN(c)}</em></label>`).join("");
$("#fGender").innerHTML = [["Чоловіче","Чоловікам"],["Жіноче","Жінкам"]].map(([v,t]) => `<label class="check"><input type="checkbox" data-f="genders" value="${v}">${uiIcon(v==="Жіноче" ? "women" : "men")}<span>${t}</span><em>${PRODUCTS.filter(p => (p.gender || "Унісекс") === v || (p.gender || "Унісекс") === "Унісекс").length}</em></label>`).join("");
$("#fSizes").innerHTML = SIZES.map(s => `<button data-fsize="${s}">${s}</button>`).join("");
$("#brandRow").insertAdjacentHTML("beforeend", BRANDS.map(b => `<button data-brandpick="${esc(b)}">${esc(b)}</button>`).join(""));
for (const el of [$("#pMin"), $("#pMax")]) Object.assign(el, {min:PMIN, max:PMAX, step:PSTEP});
for(const el of [$("#pFrom"), $("#pTo")]) el.step = PSTEP;
$("#pFrom").placeholder = PMIN; $("#pTo").placeholder = PMAX;

function matches(p){
  const q = f.q.trim().toLowerCase();
  return (!q || hit(p, q))
    && (!f.cats.size || f.cats.has(p.cat) && (!CAT_TREE[p.cat]?.some(s => f.subs.has(s)) || f.subs.has(p.sub))) // підкатегорії звужують лише свою категорію
    && (!f.genders.size || f.genders.has(p.gender || "Унісекс") || (p.gender || "Унісекс") === "Унісекс")
    && (!f.brands.size || f.brands.has(p.brand))
    && (!f.colors.size || pcolors(p).some(c => f.colors.has(c)))
    && (!f.sizes.size || p.sizes.some(s => f.sizes.has(s)))
    && (!f.fav || favs.has(p.id))
    && (!f.flags.has("new") || p.isNew) && (!f.flags.has("sale") || p.old) && (!f.flags.has("winter") || p.season==="Зима") && (!f.flags.has("pre") || p.pre || mix(p))
    && (f.min==null || p.price >= f.min) && (f.max==null || p.price <= f.max);
}
const SORTS = {
  pop: (a,b) => !!b.top - !!a.top,
  new: (a,b) => (+b.added||0) - (+a.added||0),
  asc: (a,b) => a.price - b.price,
  desc:(a,b) => b.price - a.price,
  sale:(a,b) => sale(b) - sale(a),
};
const plural = n => n%10===1&&n%100!==11 ? "товар" : [2,3,4].includes(n%10)&&![12,13,14].includes(n%100) ? "товари" : "товарів";
const hl = (s, q) => { s = esc(s); if(!q) return s; const i = s.toLowerCase().indexOf(esc(q).toLowerCase()); return i<0 ? s : s.slice(0,i)+"<mark>"+s.slice(i,i+esc(q).length)+"</mark>"+s.slice(i+esc(q).length); };

function syncControls(){
  document.querySelectorAll("[data-f]").forEach(c => c.checked = f[c.dataset.f].has(c.value));
  document.querySelectorAll("[data-flag]").forEach(c => c.checked = f.flags.has(c.dataset.flag));
  document.querySelectorAll("[data-fsize]").forEach(b => b.classList.toggle("on", f.sizes.has(b.dataset.fsize)));
  $("#pMin").value = f.min ?? PMIN; $("#pMax").value = f.max ?? PMAX; $("#q").value = f.q; $("#sort").value = f.sort; $("#sort2").value = f.sort;
  // поки людина друкує в полі «від/до», не переписуємо його значення
  if(document.activeElement !== $("#pFrom")) $("#pFrom").value = f.min ?? "";
  if(document.activeElement !== $("#pTo"))   $("#pTo").value   = f.max ?? "";
  const lo = Math.max(PMIN, Math.min(f.min ?? PMIN, PMAX)), hi = Math.min(PMAX, Math.max(f.max ?? PMAX, PMIN));
  $("#pFill").style.left = (lo-PMIN)/(PMAX-PMIN)*100 + "%";
  $("#pFill").style.right = (PMAX-hi)/(PMAX-PMIN)*100 + "%";
  for(const el of [$("#favCount"), $("#favCount2")]){ el.textContent = favs.size; el.hidden = !favs.size; }
  $("#openFavs").classList.toggle("on", f.fav);
  $("#openFilters").dataset.n = (f.cats.size + f.brands.size + f.colors.size + f.sizes.size + f.flags.size + (priceSet() ? 1 : 0)) || "";
  $("#cfN").textContent = $("#openFilters").dataset.n; $("#cfN").hidden = !$("#openFilters").dataset.n;
}

// друге фото — лише для наведення мишкою; на телефоні його не видно, тож і не вантажимо
const HOVER = matchMedia("(hover:hover)").matches;
const altView = p => !HOVER && photos(p).length ? "" : photos(p)[1] ? `<img class="alt" src="${photos(p)[1]}" alt="" loading="lazy" decoding="async" draggable="false">` : photos(p).length ? "" : `<span class="pic alt zoom ${p.tone}">${svg(p.icon)}</span>`; // одне фото — без підміни на іконку при наведенні
const cardHTML = (p, i, q="") => `
    <article class="card" style="animation-delay:${Math.min(i,8)*.05}s">
      <div class="media ${p.tone}">
        <a class="pic main ${p.tone}" href="#product-${p.id}" aria-label="Переглянути ${esc(p.brand+' '+p.name)}">${art(p)}${altView(p)}</a>
        <div class="labels">${p.pre && !mix(p)?'<span class="pre">Під замовлення</span>':''}${mix(p)?'<span class="cheap">Дешевше під замовлення</span>':''}${p.top?'<span class="top">TOP</span>':''}${p.isNew?'<span>NEW</span>':''}${p.old?`<span class="sale">−${sale(p)}%</span>`:''}</div>
        <button class="fav card-fav ${favs.has(p.id)?'on':''}" data-fav="${p.id}" aria-label="Додати в обране">${HEART}</button>
        <button class="madd" data-madd="${p.id}" aria-label="Додати в кошик">+</button>
        <div class="qa"><p>${p.sizes[0]==="ONE SIZE" ? "Швидке додавання" : "Обери розмір і додай"}</p><div>${p.sizes.map(s=>`<button data-qadd="${p.id}" data-qsize="${s}">${s==="ONE SIZE" ? "+ Додати в кошик" : s}</button>`).join("")}</div></div>
      </div>
      <div class="info">
        <span class="brand">${hl(p.brand,q)}</span>
        <h3><a href="#product-${p.id}">${hl(p.name,q)}</a></h3>
        <div class="cost">${priceH(p.price)}${p.old?`<s>${money(p.old)}</s>`:''}</div>${mix(p) ? `<div class="pre-from">або ${money(p.prePrice)} під замовлення</div>` : ""}
        <div class="meta">${p.sizes[0]==="ONE SIZE" ? "<span>One size</span>" : `<span class="szs">${p.sizes.slice(0,5).map(s=>`<i class="${f.sizes.has(s)?'hit':''}">${s}</i>`).join("")}${p.sizes.length>5?`<i>+${p.sizes.length-5}</i>`:''}</span>`}${p.colors ? `<span class="cdots" title="${esc(p.colors.join(", "))}">${p.colors.slice(0,4).map(c => `<i style="background:${colorBg(c)}"></i>`).join("")}${p.colors.length > 4 ? `+${p.colors.length-4}` : ""}</span>` : ""}</div>
      </div>
    </article>`;

// каталог показуємо порціями: інакше на телефоні до відгуків і контактів — 20 екранів гортання
// фото вантажимо за ~2 екрани до появи: сам loading="lazy" у Safari та Instagram стартує запізно
const ahead = new IntersectionObserver(es => es.forEach(e => { if(e.isIntersecting){ e.target.loading = "eager"; ahead.unobserve(e.target); } }), {rootMargin: "1500px 0px"});
const loadAhead = () => { ahead.disconnect(); document.querySelectorAll('#grid .main > img[loading="lazy"]').forEach(i => ahead.observe(i)); };
// фото не завантажилось (збій мережі) — ще дві спроби
document.addEventListener("error", e => { const i = e.target, n = +(i.dataset?.retry || 0);
  if(i.tagName !== "IMG" || n > 1 || !/^http/.test(i.src)) return;
  i.dataset.retry = n + 1; setTimeout(() => { const u = new URL(i.src); u.searchParams.set("r", n + 1); i.src = u; }, 1200 * (n + 1));
}, true);
const PAGE = () => innerWidth < 800 ? 12 : 24;
let shown = 0, shownKey = "";
const moreHTML = list => list.length > shown ? `<div class="more"><p>Показано ${shown} з ${list.length}</p><i style="--w:${shown / list.length * 100}%"></i><button class="btn ghost" id="moreBtn">Показати ще ${Math.min(PAGE(), list.length - shown)}</button></div>` : "";
function renderCatalog(){
  syncControls();
  const list = PRODUCTS.filter(matches).sort(SORTS[f.sort]);
  const q = f.q.trim();
  const key = JSON.stringify([q, f.sort, f.fav, f.min, f.max, ...["genders","cats","subs","brands","colors","sizes","flags"].map(k => [...f[k]])]);
  if(key !== shownKey){ shownKey = key; shown = PAGE(); } // інші фільтри — знову з першої порції
  $("#found").textContent = `${list.length} ${plural(list.length)}`;
  $("#closeFilters2").textContent = `Показати ${list.length} ${plural(list.length)}`;

  const chips = [
    ...(f.fav ? [["Обране", "fav"]] : []),
    ...(q ? [[`«${q}»`, "q"]] : []),
    ...[...f.flags].map(v => [{new:"Новинки", sale:"Зі знижкою", winter:"Зимовий одяг", pre:"Під замовлення"}[v], "flags:"+v]),
    ...[...f.genders].map(v => [v==="Чоловіче" ? "Чоловікам" : "Жінкам", "genders:"+v]),
    ...[...f.cats].map(v => [v, "cats:"+v]),
    ...[...f.subs].map(v => [v, "subs:"+v]),
    ...[...f.brands].map(v => [v, "brands:"+v]),
    ...[...f.colors].map(v => [v, "colors:"+v]),
    ...[...f.sizes].map(v => [v, "sizes:"+v]),
    ...(priceSet() ? [[f.min!=null && f.max!=null ? `${money(f.min)} – ${money(f.max)}` : f.min!=null ? `від ${money(f.min)}` : `до ${money(f.max)}`, "price"]] : []),
  ];
  $("#chips").innerHTML = chips.map(([t,k]) => `<button data-chip="${esc(k)}">${esc(t)}</button>`).join("") + (chips.length ? '<button class="clear" id="resetFilters2">Скинути все</button>' : "");

  $("#tabs").innerHTML = ["Усі", ...CATS].map(c => {
    const on = c==="Усі" ? !f.cats.size : f.cats.size===1 && f.cats.has(c);
    return `<button class="${on?'on':''}" data-tab="${esc(c)}">${uiIcon(c==="Усі" ? "all" : CAT_ICON[c])}${esc(c)}<sup>${c==="Усі" ? PRODUCTS.length : PRODUCTS.filter(p=>p.cat===c).length}</sup></button>`;
  }).join("");
  $("#grid").style.setProperty("--cols", cols); $("#grid").removeAttribute("aria-busy");
  document.querySelectorAll("[data-cols]").forEach(b => b.classList.toggle("on", +b.dataset.cols===cols));
  $("#grid").innerHTML = list.length ? list.slice(0, shown).map((p,i) => cardHTML(p,i,q)).join("") + moreHTML(list)
    : window.R2_OFFLINE ? `<div class="nores"><b>Не вдалося завантажити товари</b><p>Схоже, слабкий інтернет. Перевір з'єднання і спробуй ще раз</p><button class="btn" id="reloadShop">Спробувати ще раз</button></div>`
    : !PRODUCTS.length ? `<div class="nores"><b>Товари скоро з'являться</b><p>Ми саме оновлюємо каталог — заглянь трохи пізніше</p></div>`
    : `<div class="nores"><b>${f.fav && !favs.size ? "В обраному поки порожньо" : "Нічого не знайдено"}</b><p>${f.fav && !favs.size ? "Натисни на сердечко на товарі, щоб зберегти його тут" : "Спробуй змінити фільтри або пошуковий запит"}</p><button class="btn" id="resetFilters3">${f.fav && !favs.size ? "До каталогу" : "Скинути фільтри"}</button></div>`;
  loadAhead();
}

const priceSet = () => f.min!=null || f.max!=null;
function resetFilters(){ Object.assign(f, {q:"", min:null, max:null, fav:false}); f.genders.clear(); f.cats.clear(); f.subs.clear(); f.brands.clear(); f.colors.clear(); f.sizes.clear(); f.flags.clear(); renderCatalog(); }
const toCatalog = () => { if(scrollY < $("#catalog").offsetTop - 200) $("#catalog").scrollIntoView({behavior:"smooth"}); };

// self-check фільтрації (видно в консолі браузера, якщо щось зламається)
console.assert(PRODUCTS.filter(matches).length === PRODUCTS.length, "без фільтрів мають показуватись усі товари");

// ---------- плитки категорій ----------
$("#catTiles").innerHTML = CATS.map(c => {
  const list = PRODUCTS.filter(p => p.cat===c), p = list[0];
  return `<button class="tile ${p.tone}${photos(p).length ? " ph" : ""}" data-cattile="${esc(c)}">${photos(p).length ? `<img src="${photos(p)[0]}" alt="" loading="lazy" decoding="async">` : svg(p.icon)}<em class="t-ico">${uiIcon(CAT_ICON[c])}</em><span><b>${esc(c)}</b><small>${list.length} ${plural(list.length)}</small></span><i>→</i></button>`;
}).join("");
document.querySelectorAll("#fFlags [data-flag]").forEach(i => i.insertAdjacentHTML("afterend", uiIcon(i.dataset.flag)));
$("#cntNew").textContent = PRODUCTS.filter(p => p.isNew).length;
// банер (bento): найбільша знижка, плитка знижок, цифри магазину і дві новинки — все з каталогу
{
  const bxCard = (p, cls) => `<a class="bx-p ${cls} ${p.tone}${photos(p).length ? " ph" : ""}" href="#product-${p.id}"><span class="bx-art">${art(p)}</span>
    <span class="bx-cap"><small>${esc(p.brand)}</small><b>${esc(p.name)}</b><em>${money(p.price)}${p.old ? `<s>${money(p.old)}</s>` : ""}</em>${cls === "big" ? "<u>Дивитись →</u>" : ""}</span>${p.old || p.isNew || p.top ? `<i>${p.old ? `−${sale(p)}%` : p.isNew ? "NEW" : "TOP"}</i>` : ""}</a>`.replace('loading="lazy"', 'fetchpriority="high"');
  const hot = [...PRODUCTS].sort((x, y) => sale(y) - sale(x))[0];
  const fresh = PRODUCTS.filter(p => p.isNew && p !== hot).slice(0, 2);
  const onSale = PRODUCTS.filter(p => p.old).length;
  if(hot) $("#heroBento").insertAdjacentHTML("beforeend", bxCard(hot, "big")
    + (onSale ? `<button class="bx-sale" data-quick="sale"><small>Sale</small><b>−${sale(hot)}%</b><span>знижки на ${onSale} ${plural(onSale)} →</span></button>` : "")
    + `<div class="bx-st"><small>R2MAN у цифрах</small>${[
      [new Set(PRODUCTS.map(p => p.brand)).size, "брендів", '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7Z"/>'],
      [PRODUCTS.length, "речей в наявності", '<path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5Z"/><path d="M3 7.5 12 12l9-4.5M12 12v9"/>'],
      [CATS.length, "категорій одягу", '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>']
    ].map(([n, t, ic]) => `<div><i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${ic}</svg></i><span>${t}</span><b>${n}</b></div>`).join("")}</div>`
    + fresh.map(p => bxCard(p, "sm")).join(""));
}
$("#cntSale").textContent = PRODUCTS.filter(p => p.old).length;
if(PRODUCTS.length && !PRODUCTS.some(p => p.old)) document.querySelectorAll('[data-quick="sale"]').forEach(b => b.classList.contains("bx-btn") ? (b.dataset.quick = "new", b.textContent = "Новинки") : b.hidden = true); // знижок немає — не ведемо в порожній каталог
{ const n = {}; PRODUCTS.forEach(p => n[p.brand] = (n[p.brand]||0) + 1); const top = Object.keys(n).sort((a,b) => n[b] - n[a]).slice(0, 4);
  if(top.length > 3) $(".bx-main p").textContent = `${top.join(", ")} та інші бренди в одному місці. Відправка в день замовлення.`; }
$("#cntPre").textContent = PRODUCTS.filter(p => p.pre || mix(p)).length;
{ // банер «Зимовий одяг» — лише коли є товари з сезоном «Зима»
  const n = PRODUCTS.filter(p => p.season==="Зима").length;
  $("#cntWinter").textContent = n; $("#cntWinterB").textContent = `${n} ${plural(n)}`; $("#winterB").hidden = !n; $(".promo-grid").scrollLeft = 0; // показаний банер зсуває прокрутку на телефоні
  // порожня добірка у фільтрах не показується («Зі знижкою 0»)
  document.querySelectorAll("#fFlags em").forEach(e => e.closest(".check").hidden = e.textContent === "0");
}

// ---------- підказки пошуку ----------
function renderSuggest(){
  const q = f.q.trim().toLowerCase(), box = $("#suggest");
  if(!q){ return hideSuggest(); }
  const hits = PRODUCTS.filter(p => hit(p, q));
  box.innerHTML = hits.length
    ? hits.slice(0,5).map(p => `<a href="#product-${p.id}" class="sg-item"><span class="pic ${p.tone}">${art(p)}</span><span><small>${esc(p.brand)} · ${sku(p.id)}</small><b>${hl(p.name, f.q.trim())}</b></span><em>${money(p.price)}</em></a>`).join("")
      + `<button id="sgAll">Показати всі результати (${hits.length}) →</button>`
    : `<p class="sg-empty">Нічого не знайдено за «${esc(f.q.trim())}»</p>`;
  box.hidden = false;
}
function hideSuggest(){ $("#suggest").hidden = true; }

// ---------- рекомендації в кошику ----------
function recsHTML(){
  const inCart = new Set(cart.map(i => i.id)), cats = new Set(cart.map(i => i.cat));
  const recs = PRODUCTS.filter(p => !inCart.has(p.id)).sort((a,b) => cats.has(a.cat) - cats.has(b.cat) || !!b.top - !!a.top || !!b.isNew - !!a.isNew).slice(0,3);
  return recs.length ? `<div class="recs"><b>Додай до образу</b><div>${recs.map(r => `<a class="mini" href="#product-${r.id}"><div class="pic ${r.tone}">${art(r)}</div><span class="brand">${esc(r.brand)}</span><b>${esc(r.name)}</b><span>${money(r.price)}</span></a>`).join("")}</div></div>` : "";
}

// ---------- нещодавно переглянуті ----------
function renderSeen(){
  const list = seen.map(id => PRODUCTS.find(p => p.id===id)).filter(Boolean);
  $("#seen").hidden = !list.length;
  $("#seenRow").innerHTML = list.map(r => `<a class="mini" href="#product-${r.id}"><div class="pic ${r.tone}">${art(r)}</div><span class="brand">${esc(r.brand)}</span><b>${esc(r.name)}</b><span>${money(r.price)}</span></a>`).join("");
}

// ---------- обране ----------
function toggleFav(id){
  favs.has(id) ? favs.delete(id) : favs.add(id);
  localStorage.setItem("r2man_favs", JSON.stringify([...favs]));
  document.querySelectorAll(`[data-fav="${id}"]`).forEach(b => { b.classList.toggle("on", favs.has(id)); bump(b, "pop"); });
  toast(favs.has(id) ? "Додано в обране" : "Прибрано з обраного");
  f.fav ? renderCatalog() : syncControls();
}

// ---------- сторінка товару ----------
let slide = 0, slides = 0;
function views(p){
  const ph = photos(p);
  if(ph.length) return ph.map((src, k) => `<img src="${src}" alt="${esc(p.brand+' '+p.name)}" ${k ? 'loading="lazy" ' : ""}decoding="async" draggable="false">`);
  const t = [p.tone, ...["pink","dark","light"].filter(x => x!==p.tone)];
  return [`<div class="pic ${t[0]}">${svg(p.icon)}</div>`, `<div class="pic ${t[1]}">${svg(p.icon)}</div>`, `<div class="pic ${t[0]} zoom">${svg(p.icon)}</div>`, `<div class="pic ${t[2]}">${svg(p.icon)}</div>`];
}
function setSlide(i){
  slide = (i + slides) % slides;
  $("#track").style.transform = `translateX(${-slide*100}%)`;
  document.querySelectorAll("#pmThumbs button").forEach((b,k) => b.classList.toggle("on", k===slide));
  $("#counter").textContent = `${slide+1} / ${slides}`;
}
function openProduct(id){
  delete preMode[id]; // щоразу починаємо з «відправка сьогодні»
  const p = PRODUCTS.find(x => x.id===id);
  if(!p) return closeProduct();
  const v = views(p); slides = v.length; $(".pm-gallery").classList.toggle("one", slides < 2);
  $("#track").innerHTML = v.join("");
  $("#pmThumbs").innerHTML = v.map((h,k) => `<button data-slide="${k}" aria-label="Фото ${k+1}">${h}</button>`).join("");
  const related = PRODUCTS.filter(x => x.id!==p.id && (x.cat===p.cat || x.brand===p.brand)).slice(0,4);
  $("#pmInfo").innerHTML = `
    <span class="brand">${esc(p.brand)} · ${esc(p.sub || p.cat)}</span>
    <h2 id="pmTitle">${esc(p.name)}</h2>
    <button class="pm-sku" data-copy="${sku(p.id)}" title="Скопіювати ID">ID <b>${sku(p.id)}</b><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg></button>
    <div class="prices big">${pkH(p)}<span class="price">${priceH(p.price)}</span>${p.old?`<span class="old">${money(p.old)}</span><span class="save">Економія ${money(p.old-p.price)}</span>`:''}</div>
    <div class="pm-meta"><span>Колір: <b class="pm-col">${esc(pcol[p.id] || p.color)}</b></span>${stockH(p)}</div>${p.pre || mix(p) ? `<p class="pre-why">Товари під замовлення йдуть за нижчою ціною</p><p class="pre-why dep">Під замовлення потрібно внести 50% від суми товару</p>` : ""}
    ${mix(p) ? `<div><div class="lbl">Як отримати</div><div class="ways">
      <button class="way${preMode[p.id] ? "" : " on"}" data-way="now" data-id="${p.id}"><b>Відправка сьогодні</b><span>${money(p.price)}</span></button>
      <button class="way${preMode[p.id] ? " on" : ""}" data-way="pre" data-id="${p.id}"><b>Під замовлення · до 14 днів</b><span>${money(p.prePrice)}</span></button></div></div>` : ""}
    ${p.colors ? `<div><div class="lbl">Колір · ${p.colors.length} варіанти</div><div class="sizes big cpick">${p.colors.map(c => `<button class="${(pcol[p.id] || p.color)===c?'on':''}" data-pcol="${esc(c)}" data-id="${p.id}"><i style="background:${colorBg(c)}"></i>${esc(c)}</button>`).join("")}</div></div>` : ""}
    <div><div class="lbl">Розмір</div><div class="sizes big">${p.sizes.map(s=>`<button class="${picked[p.id]===s?'on':''}" data-size="${s}" data-id="${p.id}">${s}</button>`).join("")}</div></div>
    <div class="pm-actions">
      <button class="btn" data-add="${p.id}">Додати в кошик <span class="arrow">→</span></button>
      <button class="iconbtn fav ${favs.has(p.id)?'on':''}" data-fav="${p.id}" aria-label="В обране">${HEART}</button>
      <button class="iconbtn" data-share="${p.id}" aria-label="Скопіювати посилання"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/></svg></button>
    </div>
    ${mix(p) ? `<button class="btn ghost buynow" data-add="${p.id}" data-now="1" data-pre="0">Купити зараз · ${money(p.price)}</button><button class="btn ghost buynow pre-buy" data-add="${p.id}" data-now="1" data-pre="1">Купити під замовлення · ${money(p.prePrice)}</button>`
      : `<button class="btn ghost buynow" data-add="${p.id}" data-now="1">${p.pre ? "Купити під замовлення" : "Купити зараз"}</button>`}
    ${HAS_CLOUD ? `<button class="btn ghost ask" data-ask="${p.id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/></svg>Питання по товару</button>` : ""}
    ${p.desc ? `<details open><summary>Опис</summary><p>${esc(p.desc)}</p></details>` : ""}
    <details><summary>Доставка та оплата</summary><p>Новою Поштою по всій Україні, 1–2 дні. Оплата при отриманні або карткою.</p></details>
    <div class="pm-bar"><div><b>${money(p.price)}</b><small>${esc(p.name)}</small></div><button class="btn" data-add="${p.id}">У кошик</button></div>`;
  // під фото: характеристики плитками + схожі товари (на телефоні — після кнопок покупки)
  const specs = [["Бренд", p.brand], ["Для кого", p.gender], ["Тип", p.sub || p.cat], ["Колір", pcolors(p).join(", ")], ["Склад", p.material && tidy(p.material)], ["Сезон", p.season], ["Розміри", p.sizes.join(" · ")], ["ID", sku(p.id)]].filter(x => x[1]);
  $("#pmExtra").innerHTML = `<div class="pm-specs"><h3>Характеристики</h3><dl>${specs.map(([k,v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl></div>`
    + (related.length ? `<h3 class="rel-title">Схожі товари</h3><div class="related">${related.map(r => `<a class="mini" href="#product-${r.id}"><div class="pic ${r.tone}">${art(r)}</div><span class="brand">${esc(r.brand)}</span><b>${esc(r.name)}</b><span>${money(r.price)}</span></a>`).join("")}</div>` : "");
  setSlide(0);
  $(".pm-box").scrollTop = 0;
  seen.splice(0, seen.length, id, ...seen.filter(x => x!==id).slice(0,7));
  localStorage.setItem("r2man_seen", JSON.stringify(seen)); renderSeen();
  document.body.classList.add("pmopen"); setTimeout(pmBar, 450);
}
function closeProduct(){
  document.body.classList.remove("pmopen");
  if(location.hash.startsWith("#product-")) history.replaceState(null, "", location.pathname + location.search);
}
const route = () => { const m = location.hash.match(/^#product-(\d+)$/); m ? openProduct(+m[1]) : document.body.classList.remove("pmopen"); };
addEventListener("hashchange", route);

// свайп по галереї
let sx = null;
$("#pmMain").addEventListener("pointerdown", e => sx = e.clientX);
$("#pmMain").addEventListener("pointerup", e => { if(sx!==null && Math.abs(e.clientX-sx) > 40) setSlide(slide + (e.clientX<sx ? 1 : -1)); sx = null; });
let wheelAt = 0;
$("#pmMain").addEventListener("wheel", e => { if(Math.abs(e.deltaX) < 20 || Math.abs(e.deltaX) < Math.abs(e.deltaY)) return; e.preventDefault();
  if(Date.now() - wheelAt > 450){ wheelAt = Date.now(); setSlide(slide + (e.deltaX > 0 ? 1 : -1)); } }, {passive:false});

// ---------- анімація появи при прокрутці ----------
const io = new IntersectionObserver(es => es.forEach(e => { if(e.isIntersecting){ e.target.classList.add("in"); io.unobserve(e.target); } }), {threshold:.15});
document.querySelectorAll(".reveal").forEach(el => io.observe(el));

// ---------- кошик ----------
console.assert(fullName({brand:"Nike", name:"Nike Air Max"}) === "Nike Air Max" && fullName({brand:"Nike", name:"Air Max"}) === "Nike Air Max", "fullName()");
// «Текстиль,нубук,шкіра.» → «Текстиль, нубук, шкіра»
const tidy = v => String(v).replace(/\s*,\s*/g, ", ").replace(/\.$/, "");
console.assert(tidy("Текстиль,нубук,шкіра.") === "Текстиль, нубук, шкіра", "tidy()");
function toast(msg, act){ const t=$("#toast"); t.textContent=msg;
  if(act){ const b = document.createElement("button"); b.type = "button"; b.className = "toast-act"; b.textContent = act; t.append(b); }
  t.classList.add("show"); clearTimeout(t._t); t._t=setTimeout(()=>t.classList.remove("show"), act ? 3800 : 2200); }
const sub = () => cart.reduce((s,i)=>s+i.price*i.qty,0);
function bump(el, cls){ el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

let drawerView = ""; // новий крок (кошик → оформлення → готово, акаунт) завжди показуємо з початку
const drawerTop = v => { if(v !== drawerView){ drawerView = v; $("#drawerBody").scrollTop = 0; } };
function renderCart(){
  if(step !== "account") drawerTop(step);
  const n = cart.reduce((s,i)=>s+i.qty,0);
  $("#count").textContent = n; $("#count2").textContent = n; $("#count2").hidden = !n;
  const body=$("#drawerBody"), foot=$("#drawerFoot");
  if(step==="done") return;
  if(step==="account") return renderAccount();
  if(step==="checkout"){ $("#drawerTitle").textContent="Оформлення"; return renderCheckout(); }
  $("#drawerTitle").innerHTML = `Кошик${n ? ` <small>${n} ${plural(n)}</small>` : ""}`;
  if(!cart.length){ body.innerHTML=`<div class="empty"><i>${uiIcon("shopper")}</i><b>Кошик поки порожній</b><p>Додай річ із каталогу — вона з'явиться тут.</p></div>`; foot.innerHTML=`<button class="btn" id="closeDone" data-tocat>До каталогу <span class="arrow">→</span></button>`; return; }
  body.innerHTML = cart.map((i,k)=>`
    <div class="item">
      <a class="thumb pic ${i.tone}" href="#product-${i.id}">${art(i)}</a>
      <div class="it-txt"><small>${esc(i.brand)}</small><b>${esc(i.name)}</b><em>Розмір ${i.size}${i.colors ? ` · ${esc(i.color)}` : ""}${i.qty > 1 ? ` · ${money(i.price)}/шт` : ""}</em>${full(i).pre ? `<em class="pre-note">Під замовлення · доставка до 14 днів</em>` : ""}</div>
      <button class="del" data-del="${k}" aria-label="Видалити ${esc(i.name)}" title="Видалити">${uiIcon("trash")}</button>
      <div class="it-row"><div class="qty"><button data-dec="${k}" aria-label="Менше">−</button><span>${i.qty}</span><button data-inc="${k}" aria-label="Більше">+</button></div><strong>${money(i.price * i.qty)}</strong></div>
    </div>`).join("") + recsHTML();
  foot.innerHTML = `
    <div class="sum"><span>Товари</span><span>${money(sub())}</span></div>
    <div class="sum"><span>Доставка</span><span>За тарифами НП</span></div>
    ${refOff() ? `<div class="sum ref-sum"><span>${GIFT}Знижка за запрошенням</span><span>−${money(refOff())}</span></div>` : ""}
    ${bonusOff() ? `<div class="sum ref-sum"><span>${GIFT}Знижка «Приведи друга»</span><span>−${money(bonusOff())}</span></div>` : ""}
    ${loyalOff() ? `<div class="sum ref-sum"><span>${GIFT}Кожне ${REF.loyalN}-те замовлення</span><span>−${money(loyalOff())}</span></div>` : ""}
    <div class="total"><span>Разом</span><span>${money(sub() - disc())}</span></div>
    <button class="btn" id="toCheckout">Оформити замовлення <span class="arrow">→</span></button>`;
}

function renderCheckout(){
  const n = cart.reduce((s, i) => s + i.qty, 0);
  const preSum = cart.filter(i => full(i).pre).reduce((s, i) => s + i.price * i.qty, 0); // передоплата 50% за товари під замовлення
  const ico = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const MSGR = [
    ["Viber", `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#7360F2" d="M11.4 0C9.473.028 5.333.344 3.02 2.467 1.302 4.187.696 6.7.633 9.817.57 12.933.488 18.776 6.12 20.36h.003l-.004 2.416s-.037.977.61 1.177c.777.242 1.234-.5 1.98-1.302.407-.44.972-1.084 1.397-1.58 3.85.326 6.812-.416 7.15-.525.776-.252 5.176-.816 5.892-6.657.74-6.02-.36-9.83-2.34-11.546-.596-.55-3.006-2.3-8.375-2.323 0 0-.395-.025-1.037-.017zm.058 1.693c.545-.004.88.017.88.017 4.542.02 6.717 1.388 7.222 1.846 1.675 1.435 2.53 4.868 1.906 9.897v.002c-.604 4.878-4.174 5.184-4.832 5.395-.28.09-2.882.737-6.153.524 0 0-2.436 2.94-3.197 3.704-.12.12-.26.167-.352.144-.13-.033-.166-.188-.165-.414l.02-4.018c-4.762-1.32-4.485-6.292-4.43-8.895.054-2.604.543-4.738 1.996-6.173 1.96-1.773 5.474-2.018 7.11-2.03zm.38 2.602c-.167 0-.303.135-.304.302 0 .167.133.303.3.305 1.624.01 2.946.537 4.028 1.592 1.073 1.046 1.62 2.468 1.633 4.334.002.167.14.3.307.3.166-.002.3-.138.3-.304-.014-1.984-.618-3.596-1.816-4.764-1.19-1.16-2.692-1.753-4.447-1.765zm-3.96.695c-.19-.032-.4.005-.616.117l-.01.002c-.43.247-.816.562-1.146.932-.002.004-.006.004-.008.008-.267.323-.42.638-.46.948-.008.046-.01.093-.007.14 0 .136.022.27.065.4l.013.01c.135.48.473 1.276 1.205 2.604.42.768.903 1.5 1.446 2.186.27.344.56.673.87.984l.132.132c.31.308.64.6.984.87.686.543 1.418 1.027 2.186 1.447 1.328.733 2.126 1.07 2.604 1.206l.01.014c.13.042.265.064.402.063.046.002.092 0 .138-.008.31-.036.627-.19.948-.46.004 0 .003-.002.008-.005.37-.33.683-.72.93-1.148l.003-.01c.225-.432.15-.842-.18-1.12-.004 0-.698-.58-1.037-.83-.36-.255-.73-.492-1.113-.71-.51-.285-1.032-.106-1.248.174l-.447.564c-.23.283-.657.246-.657.246-3.12-.796-3.955-3.955-3.955-3.955s-.037-.426.248-.656l.563-.448c.277-.215.456-.737.17-1.248-.217-.383-.454-.756-.71-1.115-.25-.34-.826-1.033-.83-1.035-.137-.165-.31-.265-.502-.297zm4.49.88c-.158.002-.29.124-.3.282-.01.167.115.312.282.324 1.16.085 2.017.466 2.645 1.15.63.688.93 1.524.906 2.57-.002.168.13.306.3.31.166.003.305-.13.31-.297.025-1.175-.334-2.193-1.067-2.994-.74-.81-1.777-1.253-3.05-1.346h-.024zm.463 1.63c-.16.002-.29.127-.3.287-.008.167.12.31.288.32.523.028.875.175 1.113.422.24.245.388.62.416 1.164.01.167.15.295.318.287.167-.008.295-.15.287-.317-.03-.644-.215-1.178-.58-1.557-.367-.378-.893-.574-1.52-.607h-.018z"/></svg>`],
    ["Telegram", `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#26A5E4" d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/></svg>`],
    ["WhatsApp", `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#25D366" d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/></svg>`]];
  $("#drawerBody").innerHTML = `
    <form id="orderForm" class="co" novalidate>
      <button type="button" class="back" id="back">← Назад до кошика</button>
      <ol class="co-steps" aria-label="Кроки"><li class="ok">Кошик</li><li class="on">Дані</li><li>Готово</li></ol>
      <div class="co-items"><div class="co-ih"><b>Твоє замовлення</b><span>${n} ${plural(n)} · ${money(sub())}</span></div>
        ${cart.map(i => `<div class="co-it"><span class="pic ${i.tone}">${art(full(i))}</span><span><small>${esc(i.brand)}</small><b>${esc(i.name)}</b><em>Розмір ${esc(i.size)}${i.colors ? ` · ${esc(i.color)}` : ""}${i.qty > 1 ? ` · ${i.qty} шт.` : ""}</em>${full(i).pre ? `<em class="pre-note">Під замовлення · доставка до 14 днів</em>` : ""}</span><strong>${money(i.price * i.qty)}</strong></div>`).join("")}</div>
      <fieldset class="co-sec"><legend><i>1</i>Контакти</legend>
        <label>Ім'я та прізвище<input name="name" required minlength="3" autocomplete="name" placeholder="Іван Петренко"></label>
        <label>Телефон<input name="phone" type="tel" required autocomplete="tel" pattern="^\\+?[\\d\\s\\(\\)\\-]{10,19}$" placeholder="+380XXXXXXXXX"></label>
        <div class="msgr" role="radiogroup" aria-label="Месенджер для підтвердження"><span>Де підтвердити замовлення?</span>
          <div class="mg">${MSGR.map(([v, svg], k) => `<label class="mopt"><input type="radio" name="msgr" value="${v}"${k ? "" : " checked"}>${svg}<b>${v}</b></label>`).join("")}</div></div>
      </fieldset>
      <fieldset class="co-sec"><legend><i>2</i>Доставка <span class="np">Нова Пошта</span></legend>
        <div class="row">
          <label>Місто<input name="city" required autocomplete="address-level2" placeholder="Київ"></label>
          <label>Відділення<input name="branch" required inputmode="numeric" pattern="[0-9]+" maxlength="6" placeholder="№ 12" title="Лише цифри — номер відділення"></label>
        </div>
        <p class="co-note">Відправляємо в день замовлення · доставка за тарифами НП</p>
      </fieldset>
      <fieldset class="co-sec paypick" role="radiogroup" aria-label="Оплата"><legend><i>3</i>Оплата</legend>
        ${preSum ? `<p class="pre-dep">Під замовлення потрібно внести 50% від суми товару: <b>${money(Math.round(preSum / 2))}</b></p>` : ""}
        <label class="payopt"><input type="radio" name="pay" value="Накладений платіж" checked><span class="pi">${ico('<path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5Z"/><path d="M3 7.5 12 12l9-4.5M12 12v9"/>')}</span><span><b>Оплата при отриманні</b><small>Накладений платіж на пошті, можна приміряти</small></span></label>
        <label class="payopt"><input type="radio" name="pay" value="Повна оплата"><span class="pi">${ico('<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M6.5 15h4"/>')}</span><span><b>Повна оплата</b><small>Оплата на картку — реквізити надішлемо в месенджер</small></span></label>
      </fieldset>
      <label class="co-com">Коментар до замовлення<textarea name="comment" rows="2" placeholder="Необов'язково: побажання до замовлення…"></textarea></label>
    </form>`;
  $("#drawerFoot").innerHTML = `${refOff() ? `<div class="sum ref-sum"><span>${GIFT}Знижка за запрошенням @${esc(refCode())}</span><span>−${money(refOff())}</span></div>` : ""}${bonusOff() ? `<div class="sum ref-sum"><span>${GIFT}Знижка «Приведи друга»</span><span>−${money(bonusOff())}</span></div>` : ""}${loyalOff() ? `<div class="sum ref-sum"><span>${GIFT}Кожне ${REF.loyalN}-те замовлення</span><span>−${money(loyalOff())}</span></div>` : ""}<div class="total"><span>До сплати</span><span>${money(sub() - disc())}</span></div><button class="btn" form="orderForm" type="submit">Підтвердити замовлення <span class="arrow">→</span></button><p class="co-trust">${ico('<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6Z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>')}Підтвердимо замовлення в обраному месенджері</p>`;
  const u = me(), form = $("#orderForm");
  const last = JSON.parse(localStorage.getItem("r2man_orders") || "[]").at(-1)?.customer || {}; // постійний покупець не вводить дані вдруге
  for(const k of ["name","phone","city","branch"]){ const v = String(u?.[k] || last[k] || ""); form[k].value = k === "branch" ? v.replace(/\D/g, "") : v; }
  const m = [...form.msgr].find(r => r.value === last.msgr); if(m) m.checked = true;
  if(!u) $("#orderForm .co-steps").insertAdjacentHTML("afterend", `<p class="acc-hint">Є акаунт? <button type="button" data-acc="login">Увійди</button> — дані заповняться самі.</p>`);
}

async function submitOrder(form){
  form.phone.value = form.phone.value.replace(/[\s()-]/g,"");
  form.phone.setCustomValidity(/^\+?3?8?0\d{9}$/.test(form.phone.value) ? "" : "Введи номер у форматі +380XXXXXXXXX");
  if(!form.checkValidity()){ form.reportValidity(); return; }
  const order = { id: "R" + Date.now().toString().slice(-6), date:new Date().toISOString(),
    customer:Object.fromEntries(new FormData(form)), items:cart.map(slim), total:sub() - disc(), user: me()?.key, ...(refOff() ? {ref: refCode(), refOff: refOff()} : {}), ...(bonusOff() ? {refUse: 1, refUseOff: bonusOff()} : {}), ...(loyalOff() ? {loyalOff: loyalOff()} : {}) };
  if(window.R2_CLOUD){ // спершу надсилаємо в базу; якщо не вийшло — кошик лишається, клієнт пробує ще раз
    const btn = document.querySelector("[form=orderForm][type=submit]") || {}; btn.disabled = true;
    try { await CLOUD.addOrder(order).catch(e => { if(e.code !== "23505") throw e; order.id = "R" + String(Math.random()).slice(2, 8); return CLOUD.addOrder(order); }); }
    catch { btn.disabled = false; toast("Не вдалося надіслати замовлення — перевір інтернет і спробуй ще раз"); return; }
  }
  if(me()) updateMe({city: order.customer.city, branch: order.customer.branch, ...(me().phone || !sameName(me().name, order.customer.name) ? {} : {phone: normPhone(order.customer.phone)})}); // наступного разу не вводити адресу знову
  // копія в браузері — для «Моїх замовлень»; без бази це єдина копія (shortcut: тоді CRM їх не бачить)
  const orders = JSON.parse(localStorage.getItem("r2man_orders") || "[]");
  orders.push(order); localStorage.setItem("r2man_orders", JSON.stringify(orders));
  myBonus = Math.max(0, myBonus - (order.refUse || 0)); if(order.user) myCount++;
  cart=[]; save(); step="done"; localStorage.removeItem("r2man_ref"); // знижка — лише на перше замовлення
  $("#drawerTitle").textContent="Готово"; drawerTop("done");
  const c = order.customer, n = order.items.reduce((s, i) => s + i.qty, 0);
  $("#drawerBody").innerHTML = `<div class="done">
    <div class="ok"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>
    <h3>Дякуємо, ${esc(c.name.split(" ")[0])}!</h3>
    <p>Замовлення прийнято. Скоро напишемо в ${esc(c.msgr || "месенджер")}, щоб підтвердити.</p>
    <div class="rcpt">
      <div class="rc-top"><span>Замовлення</span><b>${order.id}</b><small>${new Date(order.date).toLocaleString("uk-UA",{day:"numeric",month:"long",hour:"2-digit",minute:"2-digit"})}</small></div>
      <div class="rc-items">${order.items.map(i => `<div class="rc-it"><span class="pic ${i.tone}">${art(full(i))}</span><span><small>${esc(i.brand)}</small><b>${esc(i.name)}</b><em>Розмір ${esc(i.size)}${i.color ? ` · ${esc(i.color)}` : ""} · ${i.qty} шт.</em></span><strong>${money(i.price*i.qty)}</strong></div>`).join("")}</div>
      <dl class="rc-info"><div><dt>Отримувач</dt><dd>${esc(c.name)}<br>${esc(c.phone)}</dd></div><div><dt>Доставка</dt><dd>Нова пошта, ${esc(c.city)}<br>відділення ${esc(c.branch)}</dd></div><div><dt>Оплата</dt><dd>${esc(c.pay || "")}</dd></div></dl>
      <div class="rc-total"><span>Разом · ${n} ${plural(n)}</span><b>${money(order.total)}</b></div>
    </div>
    <ol class="rc-steps"><li class="on"><b>Прийнято</b><small>щойно</small></li><li><b>Підтвердження</b><small>напишемо в месенджер</small></li><li><b>Відправка</b><small>в день замовлення</small></li></ol>
  </div>`;
  $("#drawerFoot").innerHTML = `${me() ? `<button class="btn ghost" data-acc="login">Мої замовлення</button>` : ""}<button class="btn" id="closeDone">Продовжити покупки</button>`;
  $("#count").textContent = 0; $("#count2").hidden = true;
}

function addToCart(p, size){
  const pre = isPre(p), price = mix(p) && pre ? p.prePrice : p.price; // одна річ може лежати в кошику і «сьогодні», і «під замовлення»
  const color = pcol[p.id] || p.color; // у товарі з кількома кольорами — вибраний
  const ex = cart.find(i=>i.id===p.id && i.size===size && i.color===color && !!i.pre===pre);
  ex ? ex.qty++ : cart.push({...p, size, color, qty:1, pre, price});
  save(); renderCart(); bump($("#count"), "bump"); toast(`${fullName(p)} (${size}${p.colors ? ", " + color : ""}${pre ? ", під замовлення" : ""}) у кошику`, "Кошик →");
}

const closeAll = () => { document.body.classList.remove("open","fopen"); if(step==="done" || step==="account") step="cart"; };
// кнопка «Назад» на телефоні закриває кошик / фільтри, а не весь сайт
let backTrap = false;
new MutationObserver(() => { const o = document.body.classList.contains("open") || document.body.classList.contains("fopen");
  if(o && !backTrap){ backTrap = true; history.pushState({panel:1}, ""); }
  if(o && $("#toast .toast-act")) $("#toast").classList.remove("show"); // «… у кошику» не потрібне, коли кошик уже відкритий, і закривало його шапку
  else if(!o && backTrap){ backTrap = false; if(history.state?.panel) history.back(); }
}).observe(document.body, {attributes:true, attributeFilter:["class"]});
addEventListener("popstate", () => { if(backTrap){ backTrap = false; closeAll(); } });

// ---------- акаунт ----------
// shortcut: акаунти зберігаються в localStorage цього браузера (на іншому пристрої їх не буде), пароль — хеш у браузері, а не справжній захист; для справжніх акаунтів потрібен сервер.
const users = () => JSON.parse(localStorage.getItem("r2man_users") || "{}");
const normPhone = v => { const d = String(v).replace(/\D/g, ""); return /^(380|80|0)?\d{9}$/.test(d) ? "+380" + d.slice(-9) : ""; };
console.assert(normPhone("050 123-45-67")==="+380501234567" && normPhone("+380501234567")==="+380501234567" && normPhone("123")==="", "normPhone");
// ключ акаунта: логін (нові) або телефон (старі акаунти, створені до логінів)
const me = () => { const k = localStorage.getItem("r2man_user"), u = k && users()[k]; return u ? {...u, key:k} : null; };
const uuid = () => crypto.randomUUID ? crypto.randomUUID() : ([1e7]+-1e3+-4e3+-8e3+-1e11).replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
const HAS_CLOUD = typeof CLOUD !== "undefined" && !!CLOUD;
// акаунт потрапляє в базу (без пароля), щоб менеджер бачив його в CRM → «Клієнти»
function syncMe(){
  const u = me(); if(!HAS_CLOUD || !u) return;
  if(!u.tok){ u.tok = uuid(); updateMe({tok: u.tok}); }
  CLOUD.customerSave(u.key, u.tok, {name: u.name, login: u.login || "", phone: u.phone || "", city: u.city || "", branch: u.branch || "", created: u.created || ""})
    .then(st => { // менеджер заблокував або видалив акаунт у CRM
      if(st !== "blocked" && st !== "gone") return;
      if(st === "gone"){ const all = users(); delete all[u.key]; localStorage.setItem("r2man_users", JSON.stringify(all)); }
      localStorage.removeItem("r2man_user"); accBtn(); if(step === "account") renderAccount();
      toast(st === "gone" ? "Цей акаунт видалено магазином" : "Акаунт заблоковано — напиши нам у чат, якщо це помилка");
    })
    .catch(e => console.warn("Акаунт не збережено в базі", e));
}
// кнопка акаунта в шапці: «Увійти» або ім'я
function accBtn(){
  const u = me(), first = u ? u.name.trim().split(/\s+/)[0] : "";
  $("#openAcc").classList.toggle("on", !!u);
  $("#openAcc").querySelector("span").textContent = u ? first : "Увійти";
  $("#openAcc").title = u ? `Мій акаунт — ${u.name}` : "Увійти або зареєструватись";
  $("#tbAccName").textContent = u ? first : "Увійти";
}
function updateMe(patch){ const all = users(), u = me(); if(!u) return; const {key, ...rest} = u; all[key] = {...rest, ...patch}; localStorage.setItem("r2man_users", JSON.stringify(all)); }
const LOGIN_RE = /^[a-z0-9_.]{3,20}$/;
// вимоги до пароля: [текст, перевірка]
const PW_RULES = [["Мінімум 8 символів", pw => pw.length >= 8], ["Є літера", pw => /\p{L}/u.test(pw)], ["Є цифра", pw => /\d/.test(pw)], ["Без пробілів", pw => pw && !/\s/.test(pw)]];
console.assert(PW_RULES.every(([, t]) => t("abc12345")) && !PW_RULES.every(([, t]) => t("12345678")) && !PW_RULES.every(([, t]) => t("abc 1234")), "PW_RULES");
// пошук акаунта за логіном або телефоном → ключ
function findAcc(v){ const all = users(), l = v.trim().toLowerCase(), ph = normPhone(v);
  if(all[l]) return l; if(ph && all[ph]) return ph;
  return ph ? Object.keys(all).find(k => all[k].phone===ph) : undefined; }
async function pwHash(phone, pw){ const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`r2man-user:${phone}:${pw}`)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2,"0")).join(""); }
let accTab = "login";
const ORDER_ST_CLS = {"Нове":0,"Підтверджено":1,"Відправлено":2,"Виконано":3,"Скасовано":4,"Відмова":4};
function openAccount(tab){ if(tab) accTab = tab; closeProduct(); step = "account"; document.body.classList.add("open"); renderAccount(); }
function renderAccount(){
  const u = me(), body = $("#drawerBody"), foot = $("#drawerFoot");
  if(u && bonusFor !== u.key) loadBonus().then(() => step === "account" && me()?.key === bonusFor && renderAccount()); // свіжі бонуси для цього акаунта
  accBtn(); drawerTop("account" + (u ? u.key : accTab));
  if(!u){
    $("#drawerTitle").textContent = accTab==="login" ? "Вхід" : "Реєстрація";
    body.innerHTML = `<div class="acc-hi"><i>${uiIcon("user")}</i><div><b>${accTab==="login" ? "З поверненням!" : "Створи акаунт"}</b><small>${accTab==="login" ? "Увійди, щоб бачити свої замовлення" : "Займе менше хвилини"}</small></div></div><div class="acc-tabs"><button class="${accTab==="login"?'on':''}" data-acc="login">Вхід</button><button class="${accTab==="reg"?'on':''}" data-acc="reg">Реєстрація</button></div>
      <form id="accForm" novalidate>
        ${accTab==="reg" ? `<label>Ім'я та прізвище<input name="name" required minlength="2" autocomplete="name" placeholder="Іван Петренко"></label>` : ""}
        <label>${accTab==="reg" ? "Логін" : "Логін або телефон"}<input name="login" required autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="${accTab==="reg" ? "ivan_2007" : "ivan_2007 або +380…"}"></label>
        ${accTab==="reg" ? `<label>Телефон <small class="opt">для замовлень, можна пізніше</small><input name="phone" type="tel" autocomplete="tel" placeholder="+380XXXXXXXXX"></label>` : ""}
        <label>Пароль<span class="pw"><input name="pw" type="password" required autocomplete="${accTab==="reg"?'new-password':'current-password'}"><button type="button" class="pw-eye" data-eye aria-label="Показати пароль"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg></button></span></label>
        ${accTab==="reg" ? `<ul class="pw-rules" id="pwRules">${PW_RULES.map(([t]) => `<li>${t}</li>`).join("")}</ul>` : ""}
        <p class="acc-err" id="accErr" role="alert"></p>
      </form>
      <ul class="acc-perks"><li>${uiIcon("bolt")}Замовлення в один клік — адреса заповнюється сама</li><li>${uiIcon("box")}Історія і статуси замовлень</li><li>${uiIcon("heart")}Обране завжди під рукою</li></ul>`;
    foot.innerHTML = `<button class="btn" form="accForm" type="submit">${accTab==="login" ? "Увійти" : "Створити акаунт"} <span class="arrow">→</span></button>`;
    return;
  }
  const all = JSON.parse(localStorage.getItem("r2man_orders") || "[]");
  const mine = all.filter(o => o.user===u.key || (u.phone && normPhone(o.customer?.phone)===u.phone)).reverse();
  $("#drawerTitle").textContent = "Мій акаунт";
  body.innerHTML = `<div class="acc-head"><span class="ava">${esc(u.name.trim()[0]||"R").toUpperCase()}</span><div><b>${esc(u.name)}</b><small>${esc([u.login && "@"+u.login, u.phone].filter(Boolean).join(" · "))}</small></div></div>
    <div class="acc-stats"><div>${uiIcon("box")}<b>${mine.length}</b><span>замовлення</span></div><div>${uiIcon("wallet")}<b>${money(mine.filter(o => !dead(o)).reduce((s,o)=>s+o.total,0))}</b><span>витрачено</span></div><div>${uiIcon("heart")}<b>${favs.size}</b><span>в обраному</span></div></div>
    ${REF.off || REF.bonus ? `<div class="ref-box"><div class="ref-top"><span class="ref-ico">${GIFT}</span><div><b>Приведи друга</b><small>Одноразова акція · поділись своїм посиланням</small></div></div>
      <div class="ref-perks">${REF.off ? `<div><small>Другу</small><b>−${money(REF.off)}</b><em>на перше замовлення</em></div>` : ""}${REF.bonus ? `<div><small>Тобі</small><b>−${money(REF.bonus)}</b><em>на своє замовлення, коли друг замовить</em></div>` : ""}</div>
      ${myBonus && REF.bonus ? `<div class="ref-bal">${GIFT}<span>У тебе <b>−${money(myBonus * REF.bonus)}</b> на наступне замовлення — знижка сама з'явиться в кошику</span></div>` : ""}
      <div class="ref-link"><input readonly value="${esc(location.origin + location.pathname + "?ref=" + encodeURIComponent(u.login || u.key))}" aria-label="Твоє посилання"><button type="button" class="ref-copy" data-refcopy>Копіювати</button></div>${REF.bonus ? `<p class="ref-fine">Знижка тобі нараховується один раз — щойно менеджер підтвердить замовлення друга.</p>` : ""}</div>` : ""}
    ${REF.loyalN > 1 && REF.loyalOff ? (() => { const k = myCount % REF.loyalN, left = REF.loyalN - 1 - k; return `<div class="loyal-box"><div class="ly-top"><b>Кожне ${REF.loyalN}-те замовлення −${money(REF.loyalOff)}</b><small>${left ? `Ще ${left} ${left === 1 ? "замовлення" : left < 5 ? "замовлення" : "замовлень"} — і наступне буде зі знижкою` : "Твоє наступне замовлення — зі знижкою!"}</small></div>
      <div class="ly-dots">${Array.from({length: REF.loyalN}, (_, n) => `<i class="${n < k ? "on" : n === REF.loyalN - 1 ? "gift-dot" : ""}">${n === REF.loyalN - 1 ? GIFT : ""}</i>`).join("")}</div></div>`; })() : ""}
    <h4 class="acc-h">Мої замовлення</h4>
    ${mine.length ? mine.map(o => `<div class="acc-ord"><span class="ord-pics">${o.items.slice(0, 2).map(i => `<span class="pic ${i.tone}">${art(full(i))}</span>`).join("")}</span><div><b>№ ${esc(o.id)}</b><small>${new Date(o.date).toLocaleDateString("uk-UA")} · ${o.items.reduce((n,i)=>n+i.qty,0)} шт</small></div><em class="ost s${ORDER_ST_CLS[o.status||"Нове"]}">${esc(o.status||"Нове")}</em><b>${money(o.total)}</b></div>`).join("") : `<p class="acc-empty">${uiIcon("box")}Замовлень ще немає — саме час щось обрати.</p>`}
    <h4 class="acc-h">Дані для доставки</h4>
    <form id="profForm" class="acc-card" novalidate>
      <label>Ім'я та прізвище<input name="name" required minlength="2" value="${esc(u.name)}"></label>
      <label>Телефон<input name="phone" type="tel" value="${esc(u.phone||"")}" placeholder="+380XXXXXXXXX"></label>
      <div class="row"><label>Місто<input name="city" value="${esc(u.city||"")}" placeholder="Київ"></label><label>Відділення НП<input name="branch" value="${esc((u.branch||"").replace(/\D/g, ""))}" inputmode="numeric" pattern="[0-9]*" maxlength="6" placeholder="12" title="Лише цифри — номер відділення"></label></div>
      <button class="btn ghost" type="submit">Зберегти</button>
    </form>`;
  foot.innerHTML = `<button class="btn ghost" id="logoutBtn">Вийти з акаунта</button>`;
}
async function submitAcc(form){
  const err = $("#accErr"), pw = form.pw.value, all = users();
  const fail = m => { err.textContent = m; bump(form, "shake"); };
  let key;
  if(accTab==="reg"){
    const login = form.login.value.trim().toLowerCase(), name = form.name.value.trim(), phone = form.phone.value.trim() ? normPhone(form.phone.value) : "";
    if(name.length < 2) return fail("Вкажи ім'я");
    if(!LOGIN_RE.test(login)) return fail("Логін: 3–20 латинських літер, цифр, «_» або «.»");
    if(all[login] || normPhone(login)) return fail(normPhone(login) ? "Логін не може бути номером телефону" : "Такий логін уже зайнятий");
    if(form.phone.value.trim() && !phone) return fail("Телефон у форматі +380XXXXXXXXX або залиш порожнім");
    if(phone && findAcc(phone)) return fail("Акаунт з цим номером уже є — увійди");
    const bad = PW_RULES.find(([, t]) => !t(pw)); if(bad) return fail("Пароль: " + bad[0].toLowerCase());
    if(pw.toLowerCase().includes(login)) return fail("Пароль не повинен містити логін");
    key = login;
    all[key] = {name, login, phone, hash: await pwHash(key, pw), city:"", branch:"", created:new Date().toISOString()};
    localStorage.setItem("r2man_users", JSON.stringify(all));
  } else {
    key = findAcc(form.login.value);
    if(!key || !pw || all[key].hash !== await pwHash(key, pw)) return fail("Невірний логін/телефон або пароль");
  }
  localStorage.setItem("r2man_user", key); syncMe();
  toast(accTab==="reg" ? `Вітаємо в R2MAN, ${all[key].name.split(" ")[0]}!` : `З поверненням, ${all[key].name.split(" ")[0]}!`);
  renderAccount();
}

// ---------- події ----------
document.addEventListener("click", e => {
  const t = e.target.closest("button") || e.target, d = t.dataset;
  if(d.size){ picked[d.id]=d.size; document.querySelectorAll(`[data-size][data-id="${d.id}"]`).forEach(b=>b.classList.toggle("on", b.dataset.size===d.size)); }
  else if(d.pcol){ pcol[d.id] = d.pcol; document.querySelectorAll(`[data-pcol][data-id="${d.id}"]`).forEach(b => b.classList.toggle("on", b === t)); $(".pm-col").textContent = d.pcol; }
  else if(d.way){ const p = PRODUCTS.find(x => x.id == d.id); preMode[p.id] = d.way === "pre";
    document.querySelectorAll(`[data-way][data-id="${d.id}"]`).forEach(b => b.classList.toggle("on", b === t));
    const pr = preMode[p.id] ? p.prePrice : p.price; $(".prices.big .price").innerHTML = priceH(pr); $(".prices.big .pk").outerHTML = pkH(p); $(".pm-bar b").textContent = money(pr); document.querySelectorAll(".prices.big .old, .prices.big .save").forEach(x => x.hidden = preMode[p.id]);
    $(".pm-meta .stockline").outerHTML = stockH(p); }
  else if(d.add){
    const p = PRODUCTS.find(x=>x.id==d.add);
    const size = picked[p.id] || (p.sizes.length===1 ? p.sizes[0] : null);
    if(!size){ const sz = t.closest(".pm-info").querySelector(".sizes"); sz.scrollIntoView({block:"center", behavior:"smooth"}); bump(sz, "shake"); return toast("Спершу обери розмір"); }
    if(d.pre) preMode[p.id] = d.pre === "1"; // кнопки «Купити зараз» / «Купити під замовлення» в товарі з двома цінами
    addToCart(p, size);
    if(d.now){ closeProduct(); step = "checkout"; document.body.classList.add("open"); renderCart(); } // «Купити зараз» — одразу до оформлення
  }
  else if(d.madd){ const p = PRODUCTS.find(x=>x.id==d.madd); p.sizes.length===1 ? addToCart(p, p.sizes[0]) : location.hash = "product-"+p.id; }
  else if(d.qadd) addToCart(PRODUCTS.find(x=>x.id==d.qadd), d.qsize);
  else if(d.tab){ f.cats.clear(); f.subs.clear(); if(d.tab!=="Усі") f.cats.add(d.tab); renderCatalog(); }
  else if(d.cols){ cols = +d.cols; localStorage.setItem("r2man_cols", cols); renderCatalog(); }
  else if(d.fav) toggleFav(+d.fav);
  else if(d.copy){
    (navigator.clipboard?.writeText(d.copy) || Promise.reject()).then(() => toast(`ID ${d.copy} скопійовано`), () => prompt("Скопіюй ID:", d.copy));
  }
  else if(d.share){
    const url = location.href.split("#")[0] + "#product-" + d.share;
    (navigator.clipboard?.writeText(url) || Promise.reject()).then(() => toast("Посилання скопійовано"), () => prompt("Скопіюй посилання:", url));
  }
  else if(d.slide) setSlide(+d.slide);
  else if(d.fsize){ f.sizes.has(d.fsize) ? f.sizes.delete(d.fsize) : f.sizes.add(d.fsize); renderCatalog(); }
  else if(d.brandpick){ resetFilters(); f.brands.add(d.brandpick); renderCatalog(); $("#catalog").scrollIntoView({behavior:"smooth"}); }
  else if(d.chip){
    const [k, v] = d.chip.split(/:(.*)/);
    if(k==="q") f.q=""; else if(k==="fav") f.fav=false; else if(k==="price"){ f.min=null; f.max=null; } else { f[k].delete(v); if(k==="cats") (CAT_TREE[v] || []).forEach(x => f.subs.delete(x)); }
    renderCatalog();
  }
  else if(d.inc){ cart[d.inc].qty++; save(); renderCart(); }
  else if(d.dec){ if(--cart[d.dec].qty<1) cart.splice(d.dec,1); save(); renderCart(); }
  else if(d.del){ cart.splice(d.del,1); save(); renderCart(); }
  else if(t.id==="openCart" || t.id==="tbCart" || t.classList.contains("toast-act")){ $("#toast").classList.remove("show"); // інакше сповіщення закриває кнопку оформлення
    closeProduct(); if(step==="account") step="cart"; document.body.classList.add("open"); renderCart(); }
  else if(t.id==="openAcc" || t.id==="tbAcc") openAccount();
  else if(d.eye !== undefined){ const i = t.previousElementSibling; i.type = i.type==="password" ? "text" : "password"; t.classList.toggle("on", i.type==="text"); t.setAttribute("aria-label", i.type==="text" ? "Сховати пароль" : "Показати пароль"); }
  else if(d.acc){ if(step!=="account") step="account"; accTab = d.acc; renderAccount(); }
  else if(t.id==="logoutBtn"){ localStorage.removeItem("r2man_user"); accTab = "login"; renderAccount(); toast("Ти вийшов з акаунта"); }
  else if(t.id==="themeBtn"){ const dark = document.documentElement.dataset.theme !== "dark"; document.documentElement.dataset.theme = dark ? "dark" : ""; localStorage.setItem("r2man_theme", dark ? "dark" : "light"); }
  else if(d.quick){ resetFilters(); if(d.quick === "new"){ f.sort = $("#sort").value = $("#sort2").value = "new"; } else f.flags.add(d.quick); renderCatalog(); /* «Новинки» — сортування, а не фільтр: інакше через 3 дні без нових товарів розділ порожній */ closeAll(); $("#catalog").scrollIntoView({behavior:"smooth"}); }
  else if(d.cattile){ resetFilters(); f.cats.add(d.cattile); renderCatalog(); $("#catalog").scrollIntoView({behavior:"smooth"}); }
  else if(t.id==="sgAll"){ hideSuggest(); $("#catalog").scrollIntoView({behavior:"smooth"}); }
  else if(t.id==="tbCatalog") $("#catalog").scrollIntoView({behavior:"smooth"});
  else if(t.id==="tbSearch"){ scrollTo({top:0, behavior:"smooth"}); $("#q").focus({preventScroll:true}); }
  else if(t.id==="openFavs" || t.id==="tbFavs"){ resetFilters(); f.fav = true; renderCatalog(); $("#catalog").scrollIntoView({behavior:"smooth"}); }
  else if(t.id==="openFilters") document.body.classList.add("fopen");
  else if(t.id==="gPrev") setSlide(slide-1);
  else if(t.id==="gNext") setSlide(slide+1);
  else if(t.id==="toTop") scrollTo({top:0, behavior:"smooth"});
  else if(t.id==="closeProduct" || t.id==="pm") closeProduct();
  else if(["closeCart","overlay","closeDone","closeFilters","closeFilters2"].includes(t.id)){ closeAll(); if("tocat" in d) setTimeout(toCatalog, 120); }
  else if(/^resetFilters/.test(t.id)) resetFilters();
  else if(t.id==="reloadShop") location.reload();
  else if(t.id==="toCheckout"){ step="checkout"; renderCart(); }
  else if(t.id==="back"){ step="cart"; renderCart(); }
});
// клік по товару в кошику: закриваємо кошик, відкриється картка товару
document.addEventListener("click", e => {
  if(e.target.closest(".item a, .recs a")) closeAll();
  if(e.target.closest("#suggest a")) hideSuggest();
  else if(!e.target.closest(".search")) hideSuggest();
});
$("#q").addEventListener("focus", () => f.q.trim() && renderSuggest());
document.addEventListener("change", e => {
  const c = e.target;
  if(c.dataset.flag){ c.checked ? f.flags.add(c.dataset.flag) : f.flags.delete(c.dataset.flag); renderCatalog(); }
  else if(c.dataset.f){ c.checked ? f[c.dataset.f].add(c.value) : f[c.dataset.f].delete(c.value);
    if(c.dataset.f==="cats" && !c.checked) (CAT_TREE[c.value] || []).forEach(s => f.subs.delete(s)); // зняли категорію — знімаємо її підкатегорії
    renderCatalog(); }
  else if(c.id==="sort" || c.id==="sort2"){ f.sort = c.value; renderCatalog(); }
  else if(c.id==="pFrom" || c.id==="pTo"){ if(f.min!=null && f.max!=null && f.min > f.max) [f.min, f.max] = [f.max, f.min]; c.blur(); renderCatalog(); }
});
document.addEventListener("input", e => {
  const t = e.target;
  t.setCustomValidity?.("");
  if(t.id==="q"){ f.q = t.value; renderCatalog(); renderSuggest(); }
  // повзунок у крайньому положенні = межу знято
  else if(t.id==="pMin"){ const v = Math.min(+t.value, f.max ?? PMAX); f.min = v <= PMIN ? null : v; renderCatalog(); }
  else if(t.id==="pMax"){ const v = Math.max(+t.value, f.min ?? PMIN); f.max = v >= PMAX ? null : v; renderCatalog(); }
  else if(t.id==="pFrom"){ f.min = t.value==="" ? null : Math.max(0, +t.value); renderCatalog(); }
  else if(t.id==="pTo"){ f.max = t.value==="" ? null : Math.max(0, +t.value); renderCatalog(); }
  else if(t.name==="pw" && $("#pwRules")) $("#pwRules").querySelectorAll("li").forEach((li, i) => li.classList.toggle("ok", PW_RULES[i][1](t.value)));
});
document.addEventListener("submit", e => {
  e.preventDefault(); const form = e.target;
  if(form.id==="chatForm" || form.id==="revForm") return; // чат і відгуки мають власні обробники
  if(form.id==="accForm") submitAcc(form);
  else if(form.id==="profForm"){
    const ph = form.phone.value.trim() ? normPhone(form.phone.value) : "";
    if(form.name.value.trim().length < 2) return toast("Вкажи ім'я");
    if(form.phone.value.trim() && !ph) return toast("Телефон у форматі +380XXXXXXXXX");
    const other = ph && findAcc(ph); if(other && other!==me().key) return toast("Цей номер уже прив'язаний до іншого акаунта");
    updateMe({name: form.name.value.trim(), phone: ph, city: form.city.value.trim(), branch: form.branch.value.trim()}); syncMe(); toast("Дані збережено"); renderAccount(); }
  else submitOrder(form);
});
document.addEventListener("keydown", e => {
  const pm = document.body.classList.contains("pmopen");
  if(e.target.id==="q" && e.key==="Enter"){ hideSuggest(); e.target.blur(); toCatalog(); }
  else if(e.target.id==="q" && e.key==="ArrowDown" && !$("#suggest").hidden){ e.preventDefault(); $("#suggest a")?.focus(); }
  else if(e.target.closest?.("#suggest") && /Arrow(Down|Up)/.test(e.key)){ e.preventDefault(); const l=[...document.querySelectorAll("#suggest a")], i=l.indexOf(e.target)+(e.key==="ArrowDown"?1:-1); i<0 ? $("#q").focus() : l[Math.min(i,l.length-1)].focus(); }
  else if(e.key==="Escape" && !$("#suggest").hidden){ hideSuggest(); $("#q").blur(); }
  else if(e.key==="Escape") pm ? closeProduct() : closeAll();
  else if(pm && e.key==="ArrowRight") setSlide(slide+1);
  else if(pm && e.key==="ArrowLeft") setSlide(slide-1);
  else if(e.key==="/" && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)){ e.preventDefault(); $("#q").focus(); }
});
// у картці товару: коли головна кнопка «Додати в кошик» сховалась угорі — показуємо липку панель
// на телефоні кнопка часто нижче екрана одразу після відкриття — тоді панель теж видно
const pmBar = () => { const act = $("#pmInfo .pm-actions"), bar = $("#pmInfo .pm-bar"), box = $(".pm-box").getBoundingClientRect();
  if(act && bar){ const r = act.getBoundingClientRect(); bar.classList.toggle("show", r.bottom < box.top || r.top > box.bottom); } };
$(".pm-box").addEventListener("scroll", pmBar, {passive:true});
document.addEventListener("click", e => {
  if(e.target.id !== "moreBtn") return;
  const list = PRODUCTS.filter(matches).sort(SORTS[f.sort]), from = shown;
  shown += PAGE(); $("#grid .more").remove();
  $("#grid").insertAdjacentHTML("beforeend", list.slice(from, shown).map((p,i) => cardHTML(p,i,f.q.trim())).join("") + moreHTML(list)); loadAhead();
});
let lastY = 0;
addEventListener("scroll", () => {
  const y = scrollY, h = $("#top");
  h.classList.toggle("scrolled", y > 10); $("#toTop").classList.toggle("show", y > 900);
  // на телефоні шапка ховається, коли гортаєш вниз, і повертається, коли вгору
  if(Math.abs(y - lastY) > 6){ const down = y > lastY && y > 240; h.classList.toggle("hide", down && document.activeElement !== $("#q")); document.body.classList.toggle("sdown", down); lastY = y; }
}, {passive:true});

renderCatalog(); renderCart(); renderSeen(); route();
accBtn(); syncMe();

// ---------- чат з менеджером (лише зі спільною базою) ----------
if(HAS_CLOUD){
  let thread = localStorage.getItem("r2man_chat"), msgs = [], last = 0, seenStaff = +localStorage.getItem("r2man_chat_seen") || 0, timer;
  const box = $("#chatBox"), log = $("#chatLog"), ta = $("#chatMsg"), nameIn = $("#chatName");
  const open = () => !box.hidden;
  const time = d => new Date(d).toLocaleTimeString("uk-UA", {hour:"2-digit", minute:"2-digit"});
  let ask = null; // товар, про який питають (кнопка «Питання по товару»)
  const ref = $("#chatRef");
  const setAsk = p => { ask = p; ref.hidden = !p; if(p) ref.querySelector("span").innerHTML = `<i class="pic ${p.tone}">${art(p)}</i><span><small>${sku(p.id)} · ${esc(p.brand)}</small><b>${esc(p.name)}</b></span>`; };
  ref.querySelector("button").onclick = () => setAsk(null);
  // перший рядок «🛍 R2-0012 · …» — посилання на товар
  const fmt = b => esc(b).replace(/^🛍 R2-0*(\d+)(.*)$/m, (m, id) => `<a class="ref" href="#product-${id}">${m}</a>`);
  nameIn.value = localStorage.getItem("r2man_chat_name") || "";
  $("#chatHours").textContent = window.R2_SETTINGS?.hours ? `Відповідаємо: ${R2_SETTINGS.hours}` : "Відповімо якнайшвидше";
  $("#chatFab").hidden = false;
  function draw(){
    nameIn.hidden = !!me() || (!!thread && !!nameIn.value.trim()); // увійшов в акаунт — ім'я береться звідти
    const who = `<b class="who">Менеджер R2MAN STORE</b>`; // підпис над відповідями магазину
    log.innerHTML = `<p class="them">${who}Привіт! Питай про розмір, наявність чи доставку — менеджер відповість тут.</p>`
      + msgs.map(m => `<p class="${m.staff ? "them" : "me"}">${m.staff ? who : ""}${fmt(m.body)}<time>${time(m.created_at)}</time></p>`).join("");
    log.scrollTop = log.scrollHeight;
    const lastStaff = msgs.filter(m => m.staff).at(-1)?.id || 0;
    if(open() && lastStaff > seenStaff){ seenStaff = lastStaff; localStorage.setItem("r2man_chat_seen", seenStaff); }
    $("#chatDot").hidden = !(lastStaff > seenStaff);
  }
  async function poll(){
    clearTimeout(timer);
    if(thread) try { const m = await CLOUD.chatRead(thread, last); if(m.length){ msgs.push(...m); last = m.at(-1).id; draw(); } } catch(e){ console.warn("Чат недоступний", e); }
    timer = setTimeout(poll, open() ? 4000 : 30000);
  }
  // на телефоні чат на весь екран, а сторінку під ним «заморожуємо» (iOS ігнорує overflow:hidden і гортає її)
  const phone = matchMedia("(max-width:800px)"); let lockY = null;
  const lock = on => { const st = document.body.style;
    if(on && phone.matches && lockY === null){ lockY = scrollY; Object.assign(st, {position:"fixed", top:-lockY+"px", left:"0", right:"0"}); }
    else if(!on && lockY !== null){ Object.assign(st, {position:"", top:"", left:"", right:""}); scrollTo(0, lockY); lockY = null; } };
  const toggle = on => { box.hidden = !on; if(on && document.body.classList.contains("pmopen")) closeProduct(); document.body.classList.toggle("chatopen", on); lock(on);
    if(on){ draw(); poll(); if(!phone.matches) (nameIn.hidden || nameIn.value ? ta : nameIn).focus(); } };
  $("#chatFab").onclick = () => toggle(!open());
  $("#chatX").onclick = () => toggle(false);
  document.addEventListener("click", e => { const b = e.target.closest("[data-ask]"); if(!b) return;
    setAsk(PRODUCTS.find(p => p.id === +b.dataset.ask)); toggle(true); });
  addEventListener("keydown", e => { if(e.key === "Escape" && open()) toggle(false); });
  ta.addEventListener("keydown", e => { if(e.key === "Enter" && !e.shiftKey){ e.preventDefault(); $("#chatForm").requestSubmit(); } });
  $("#chatForm").addEventListener("submit", async e => {
    e.preventDefault();
    const text = ta.value.trim(); if(!text) return ta.focus();
    const body = (ask ? `🛍 ${sku(ask.id)} · ${ask.brand} ${ask.name}\n` : "") + text;
    const u = me(), name = u ? u.name : nameIn.value.trim();
    if(name.length < 2){ nameIn.hidden = false; nameIn.focus(); bump(nameIn, "shake"); return toast("Напиши, як до тебе звертатись"); }
    if(!u) localStorage.setItem("r2man_chat_name", name);
    const t = thread || uuid(), btn = e.target.querySelector("button"); btn.disabled = true;
    try {
      await CLOUD.chatSend(t, body, name, false, {login: u?.key || "", phone: u?.phone || ""});
      if(!thread){ thread = t; localStorage.setItem("r2man_chat", t); }
      ta.value = ""; setAsk(null); await poll();
    } catch(err){ toast("Не вдалося надіслати — перевір інтернет і спробуй ще раз"); console.warn(err); }
    finally { btn.disabled = false; ta.focus(); }
  });
  poll();
}

// ---------- відгуки ----------
// без бази — у localStorage цього браузера (як замовлення), з базою — у таблиці reviews (RLS показує лише схвалені)
const revLocal = () => JSON.parse(localStorage.getItem("r2man_reviews") || "[]");
const starsH = n => "★".repeat(n) + `<i>${"★".repeat(5 - n)}</i>`;
async function loadReviews(){
  let list;
  try { list = HAS_CLOUD ? await CLOUD.reviews() : revLocal().filter(r => r.approved); }
  catch(e){ return console.warn("Відгуки недоступні", e); } // таблицю ще не створили (reviews.sql) — блок лишається схованим
  $("#reviews").hidden = false;
  const avg = list.length ? list.reduce((s, r) => s + r.stars, 0) / list.length : 0;
  $("#revAvg").innerHTML = list.length ? `<b>★ ${avg.toFixed(1).replace(".", ",")}</b> · ${list.length} ${list.length % 10 === 1 && list.length % 100 !== 11 ? "відгук" : [2,3,4].includes(list.length % 10) && ![12,13,14].includes(list.length % 100) ? "відгуки" : "відгуків"}` : "Будь першим, хто залишить відгук";
  $("#revRow").innerHTML = list.slice(0, 12).map(r => `<article class="rev-card"><div class="rev-st" aria-label="${r.stars} з 5">${starsH(r.stars)}</div><p>${esc(r.body)}</p><footer><b>${esc(r.name)}</b><time>${new Date(r.created_at).toLocaleDateString("uk-UA", {day:"numeric", month:"long", year:"numeric"})}</time></footer></article>`).join("");
}
$("#revOpen").onclick = () => { const f = $("#revForm"); f.hidden = !f.hidden; if(!f.hidden){ f.elements.rname.value ||= me()?.name || ""; (f.elements.rname.value ? f.elements.rbody : f.elements.rname).focus(); } };
$("#revForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target, r = {name: f.elements.rname.value.trim().slice(0, 60), stars: +f.elements.stars.value || 5, body: f.elements.rbody.value.trim().slice(0, 1000)};
  if(!r.name) return f.elements.rname.focus(), toast("Вкажи своє ім'я");
  if(r.body.length < 3) return f.elements.rbody.focus(), toast("Напиши кілька слів про покупку");
  const btn = f.querySelector("[type=submit]"); btn.disabled = true;
  try {
    if(HAS_CLOUD) await CLOUD.reviewAdd(r);
    else localStorage.setItem("r2man_reviews", JSON.stringify([...revLocal(), {...r, id: Date.now(), created_at: new Date().toISOString(), approved: false}]));
    f.reset(); f.hidden = true; toast("Дякуємо! Відгук з'явиться після перевірки");
  } catch(err){ console.warn(err); toast("Не вдалося надіслати — спробуй ще раз"); }
  btn.disabled = false;
});
console.assert(starsH(4) === "★★★★<i>★</i>", "starsH()");
loadReviews();

document.addEventListener("click", async e => { const b = e.target.closest("[data-refcopy]"); if(!b) return;
  const v = b.previousElementSibling.value;
  try { if(navigator.share && matchMedia("(pointer:coarse)").matches) await navigator.share({title: "R2MAN STORE", text: REF.off ? `Тримай −${money(REF.off)} на перше замовлення в R2MAN STORE` : "R2MAN STORE", url: v});
    else { await navigator.clipboard.writeText(v); toast("Посилання скопійовано"); } }
  catch(err){ if(err?.name !== "AbortError"){ b.previousElementSibling.select(); toast("Скопіюй посилання вручну"); } }
});
if(refCode()) setTimeout(() => toast(`Тобі −${money(REF.off)} на перше замовлення — знижка вже в кошику`), 1200);
loadBonus();
console.assert(bonusLocal("zz", [{ref:"zz", status:"Виконано"}, {ref:"zz", status:"Підтверджено"}]) === 1 && bonusLocal("zz", [{ref:"zz", status:"Нове"}]) === 0
  && bonusLocal("zz", [{ref:"zz", status:"Виконано"}, {user:"zz", refUse:1, status:"Нове"}]) === 0 && bonusLocal("zz", [{ref:"zz", status:"Виконано"}, {user:"zz", refUse:1, status:"Скасовано"}]) === 1, "bonusLocal(): одноразова");
// банер «Запроси друга» на головній: гостя веде на реєстрацію, покупця — до його посилання в акаунті
if(REF.off || REF.bonus){
  $("#refBanner").hidden = false;
  $("#refBTitle").textContent = REF.bonus && REF.off ? `Тобі −${money(REF.bonus)}, другу −${money(REF.off)}` : REF.bonus ? `Тобі −${money(REF.bonus)}` : `Другу −${money(REF.off)} на перше замовлення`;
  $("#refBSub").textContent = "Одноразова акція" + (REF.loyalN > 1 && REF.loyalOff ? ` · кожне ${REF.loyalN}-те замовлення −${money(REF.loyalOff)}` : "");
  $("#refBanner").onclick = () => { openAccount(me() ? null : "reg"); setTimeout(() => $(".ref-box")?.scrollIntoView({behavior:"smooth", block:"center"}), 350); };
}
// телефон: коли гортаєш каталог, фільтри й сортування завжди під рукою — плаваюча панель унизу
$("#sort2").innerHTML = $("#sort").innerHTML; $("#sort2").value = f.sort;
$("#cfBtn").onclick = () => $("#openFilters").click();
{ let gridIn = false, barIn = true;
  const upd = () => { const on = gridIn && !barIn && !($("#moreBtn")?.getBoundingClientRect().top < innerHeight); /* не накривати «Показати ще» */ $("#catFloat").classList.toggle("show", on); $("#catFloat").setAttribute("aria-hidden", !on); $("#catFloat").querySelectorAll("button,select").forEach(x => x.tabIndex = on ? 0 : -1); };
  new IntersectionObserver(([e]) => { gridIn = e.isIntersecting; upd(); }, {rootMargin: "-90% 0px 0px 0px"}).observe($("#grid"));
  new IntersectionObserver(([e]) => { barIn = e.isIntersecting; upd(); }).observe($("#openFilters"));
  addEventListener("scroll", upd, {passive:true}); }
window.R2_READY = true; // дійшли до кінця без помилок — boot.js перевіряє
