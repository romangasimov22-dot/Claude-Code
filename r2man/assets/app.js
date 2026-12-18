// Прості лінійні малюнки одягу (замість фото). Щоб поставити фото — додай товару img: "img/назва.jpg".
const ICONS = {
  tee:    '<path d="M35 16 20 23 8 40l13 7 7-9v46h44V38l7 9 13-7-12-17-15-7q-15 13-30 0Z"/>',
  hoodie: '<path d="M34 24 18 31 9 72l11 3 8-29v40h44V46l8 29 11-3-9-41-16-7"/><path d="M34 24q0-16 16-16t16 16q-6 12-16 12t-16-12Z"/><path d="M39 64h22l-4 12H43Z M46 36v12 M54 36v12"/>',
  sweat:  '<path d="M36 18 18 27 9 72l11 3 8-29v40h44V46l8 29 11-3-9-45-18-9q-14 12-28 0Z"/><path d="M28 80h44"/>',
  pants:  '<path d="M30 10h40l7 80H56L50 40l-6 50H23Z"/><path d="M30 19h40 M50 19v16"/>',
  jacket: '<path d="M32 16 15 26 8 72l12 3 8-29v40h44V46l8 29 12-3-7-46-17-10-18 9Z"/><path d="M28 44h44 M28 58h44 M28 72h44 M50 25v61"/>',
  beanie: '<path d="M22 64q0-40 28-40t28 40Z"/><path d="M18 64h64v16H18Z M30 64v16 M42 64v16 M54 64v16 M66 64v16"/><circle cx="50" cy="17" r="7"/>',
  bag:    '<path d="M22 34h56l-5 52H27Z"/><path d="M36 34q0-20 14-20t14 20"/>',
};
const svg = (k, cls="cloth") => `<svg class="${cls}" viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${ICONS[k]}</svg>`;

// Каталог: заміни на свої товари.
//   sizes — доступні розміри, old — стара ціна (для знижки), stock — залишок,
//   imgs — фото для галереї, напр. imgs:["img/nike-1.jpg","img/nike-2.jpg"] (без них показуються малюнки).
const A = ["XS","S","M","L","XL"], ONE = ["ONE SIZE"];
const PRODUCTS = [
  {id:1,  brand:"Nike",           name:"Худі Club Fleece",         price:2490, old:2990, cat:"Худі",      icon:"hoodie", tone:"dark",  isNew:true, stock:4,  sizes:["S","M","L","XL"], color:"Чорний",   material:"80% бавовна, 20% поліестер", fit:"Вільна", desc:"Тепле худі з м'якого флісу з начосом усередині. Капюшон на шнурках, кишеня-кенгуру і рівні манжети. Підходить на щодень і під куртку взимку."},
  {id:2,  brand:"Adidas",         name:"Футболка Trefoil",         price:990,            cat:"Футболки",  icon:"tee",    tone:"light", stock:20, sizes:A,                  color:"Білий",    material:"100% бавовна",               fit:"Класична", desc:"Базова футболка з класичним логотипом Trefoil на грудях. Щільна бавовна тримає форму після прання."},
  {id:3,  brand:"Carhartt WIP",   name:"Штани Double Knee",        price:3890,           cat:"Штани",     icon:"pants",  tone:"pink",  isNew:true, stock:6,  sizes:["S","M","L"], color:"Бежевий",  material:"100% бавовна (канвас)",      fit:"Пряма", desc:"Робочі штани з подвійним шаром тканини на колінах. Міцний канвас, кишеня для інструментів і петля для молотка — класика воркверу."},
  {id:4,  brand:"The North Face", name:"Пуховик Nuptse",           price:8990, old:9990, cat:"Куртки",    icon:"jacket", tone:"dark",  stock:2,  sizes:["M","L","XL"],          color:"Чорний",   material:"Нейлон, наповнювач — гусячий пух 700", fit:"Вільна", desc:"Легендарний пуховик з об'ємними секціями. Тримає тепло до −20°, складається у власну кишеню. Комір-стійка з прихованим капюшоном."},
  {id:5,  brand:"New Balance",    name:"Світшот Essentials",       price:1990,           cat:"Худі",      icon:"sweat",  tone:"light", stock:15, sizes:["XS","S","M","L"],      color:"Сірий меланж", material:"60% бавовна, 40% поліестер", fit:"Класична", desc:"Мінімалістичний світшот з круглим вирізом і невеликим логотипом. Легко поєднується з джинсами і спортивними штанами."},
  {id:6,  brand:"Stüssy",         name:"Футболка Basic Logo",      price:1690,           cat:"Футболки",  icon:"tee",    tone:"pink",  isNew:true, stock:8,  sizes:["S","M","L","XL"], color:"Чорний", material:"100% бавовна", fit:"Вільна", desc:"Культова футболка з рукописним логотипом Stüssy. Важка бавовна і трохи подовжений силует."},
  {id:7,  brand:"Puma",           name:"Спортивні штани Classics", price:1590, old:1890, cat:"Штани",     icon:"pants",  tone:"light", stock:12, sizes:A,                  color:"Темно-синій", material:"70% бавовна, 30% поліестер", fit:"Звужена", desc:"Спортивні штани на резинці з манжетами внизу. Дві бічні кишені й кишеня ззаду на блискавці."},
  {id:8,  brand:"Carhartt WIP",   name:"Шапка Watch Hat",          price:890,            cat:"Аксесуари", icon:"beanie", tone:"dark",  stock:25, sizes:ONE,                color:"Чорний",   material:"100% акрил",                 fit:"Універсальна", desc:"Шапка дрібної в'язки з широким відворотом і квадратною нашивкою-логотипом. Носиться як на маківці, так і глибоко."},
  {id:9,  brand:"Nike",           name:"Футболка Sportswear",      price:1190,           cat:"Футболки",  icon:"tee",    tone:"dark",  stock:18, sizes:A,                  color:"Чорний",   material:"100% бавовна",               fit:"Класична", desc:"Повсякденна футболка з вишитим свушем. М'яка, приємна до тіла, підходить на кожен день."},
  {id:10, brand:"Adidas",         name:"Худі Adicolor",            price:2790,           cat:"Худі",      icon:"hoodie", tone:"pink",  isNew:true, stock:5,  sizes:["S","M","L"], color:"Рожевий",  material:"70% бавовна, 30% поліестер", fit:"Вільна", desc:"Худі з великим логотипом Trefoil і контрастними шнурками. Ребриста резинка на манжетах і по низу."},
  {id:11, brand:"The North Face", name:"Шопер Explore",            price:990,            cat:"Аксесуари", icon:"bag",    tone:"pink",  stock:3,  sizes:ONE,                color:"Натуральний", material:"Бавовна, переробний поліестер", fit:"—", desc:"Місткий шопер з довгими ручками — влазить ноутбук до 15\". Внутрішня кишеня для дрібниць."},
  {id:12, brand:"New Balance",    name:"Вітровка Athletics",       price:3490,           cat:"Куртки",    icon:"jacket", tone:"light", stock:7,  sizes:["S","M","L","XL"],  color:"Оливковий", material:"100% нейлон",                fit:"Вільна", desc:"Легка вітровка з водовідштовхувальним покриттям. Капюшон ховається в комір, кишені на блискавках."},
  {id:13, brand:"Stüssy",         name:"Худі 8 Ball",              price:4290,           cat:"Худі",      icon:"hoodie", tone:"light", stock:3,  sizes:["M","L","XL"],      color:"Сірий",    material:"100% бавовна",               fit:"Вільна", desc:"Худі з принтом «8 Ball» на спині — одна з найвідоміших графік Stüssy. Важкий френч-тері."},
  {id:14, brand:"Puma",           name:"Шапка біні Essentials",    price:690,  old:790,  cat:"Аксесуари", icon:"beanie", tone:"pink",  stock:14, sizes:ONE,                color:"Рожевий",  material:"100% акрил",                 fit:"Універсальна", desc:"М'яка шапка з відворотом і тканим логотипом. Тепла і не колеться."},
];
const SIZE_CHART = [["XS","86–90","70–74","164–170"],["S","90–96","74–80","170–176"],["M","96–102","80–86","176–182"],["L","102–108","86–92","182–188"],["XL","108–114","92–98","188–194"]];
const FREE_SHIP = 3000, PROMO = {code:"R2MAN20", pct:20};

const $ = s => document.querySelector(s);
const money = n => n.toLocaleString("uk-UA") + " ₴";
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const photos = p => p.imgs?.length ? p.imgs : p.img ? [p.img] : [];
const art = p => photos(p).length ? `<img src="${photos(p)[0]}" alt="${esc(p.brand+' '+p.name)}" draggable="false">` : svg(p.icon);
const uniq = key => [...new Set(PRODUCTS.flatMap(p => p[key]))];
const CATS = uniq("cat"), BRANDS = uniq("brand").sort(), SIZES = [...A, ...ONE];
const PMIN = Math.floor(Math.min(...PRODUCTS.map(p=>p.price))/100)*100;
const PMAX = Math.ceil(Math.max(...PRODUCTS.map(p=>p.price))/100)*100;
const HEART = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 20.5s-7.6-4.5-9.4-9.2C1.2 7.6 3.6 4.5 7 4.5c2 0 3.7 1.1 5 2.9 1.3-1.8 3-2.9 5-2.9 3.4 0 5.8 3.1 4.4 6.8-1.8 4.7-9.4 9.2-9.4 9.2Z"/></svg>';
const sale = p => p.old ? Math.round((1-p.price/p.old)*100) : 0;

const f = {q:"", cats:new Set(), brands:new Set(), sizes:new Set(), min:PMIN, max:PMAX, sort:"pop", fav:false};
let cart = JSON.parse(localStorage.getItem("r2man_cart") || "[]");
const favs = new Set(JSON.parse(localStorage.getItem("r2man_favs") || "[]"));
const picked = {}; // вибраний розмір для кожного товару
let step = "cart", promo = false;
let cols = +localStorage.getItem("r2man_cols") || 3;
function save(){ localStorage.setItem("r2man_cart", JSON.stringify(cart)); }

// ---------- фільтри ----------
const checks = (key, list, field) => list.map(v => `<label class="check"><input type="checkbox" data-f="${key}" value="${esc(v)}">${esc(v)}<em>${PRODUCTS.filter(p=>p[field]===v).length}</em></label>`).join("");
$("#fCats").innerHTML = checks("cats", CATS, "cat");
$("#fBrands").innerHTML = checks("brands", BRANDS, "brand");
$("#fSizes").innerHTML = SIZES.map(s => `<button data-fsize="${s}">${s}</button>`).join("");
$("#brandRow").insertAdjacentHTML("beforeend", BRANDS.map(b => `<button data-brandpick="${esc(b)}">${esc(b)}</button>`).join(""));
for (const el of [$("#pMin"), $("#pMax")]) Object.assign(el, {min:PMIN, max:PMAX, step:100});
$("#pFrom").placeholder = PMIN; $("#pTo").placeholder = PMAX;

function matches(p){
  const q = f.q.trim().toLowerCase();
  return (!q || `${p.brand} ${p.name} ${p.cat} ${p.color}`.toLowerCase().includes(q))
    && (!f.cats.size || f.cats.has(p.cat))
    && (!f.brands.size || f.brands.has(p.brand))
    && (!f.sizes.size || p.sizes.some(s => f.sizes.has(s)))
    && (!f.fav || favs.has(p.id))
    && p.price >= f.min && p.price <= f.max;
}
const SORTS = {
  pop: () => 0,
  new: (a,b) => !!b.isNew - !!a.isNew,
  asc: (a,b) => a.price - b.price,
  desc:(a,b) => b.price - a.price,
  sale:(a,b) => sale(b) - sale(a),
};
const plural = n => n%10===1&&n%100!==11 ? "товар" : [2,3,4].includes(n%10)&&![12,13,14].includes(n%100) ? "товари" : "товарів";
const hl = (s, q) => { s = esc(s); if(!q) return s; const i = s.toLowerCase().indexOf(esc(q).toLowerCase()); return i<0 ? s : s.slice(0,i)+"<mark>"+s.slice(i,i+esc(q).length)+"</mark>"+s.slice(i+esc(q).length); };

function syncControls(){
  document.querySelectorAll("[data-f]").forEach(c => c.checked = f[c.dataset.f].has(c.value));
  document.querySelectorAll("[data-fsize]").forEach(b => b.classList.toggle("on", f.sizes.has(b.dataset.fsize)));
  $("#pMin").value = f.min; $("#pMax").value = f.max; $("#q").value = f.q; $("#sort").value = f.sort;
  // поки людина друкує в полі «від/до», не переписуємо його значення
  if(document.activeElement !== $("#pFrom")) $("#pFrom").value = f.min>PMIN ? f.min : "";
  if(document.activeElement !== $("#pTo"))   $("#pTo").value   = f.max<PMAX ? f.max : "";
  const lo = Math.max(PMIN, Math.min(f.min, PMAX)), hi = Math.min(PMAX, Math.max(f.max, PMIN));
  $("#pFill").style.left = (lo-PMIN)/(PMAX-PMIN)*100 + "%";
  $("#pFill").style.right = (PMAX-hi)/(PMAX-PMIN)*100 + "%";
  $("#favCount").textContent = favs.size; $("#favCount").hidden = !favs.size;
  $("#openFavs").classList.toggle("on", f.fav);
}

const altView = p => photos(p)[1] ? `<img class="alt" src="${photos(p)[1]}" alt="" draggable="false">` : `<span class="pic alt zoom ${p.tone}">${svg(p.icon)}</span>`;
const cardHTML = (p, i, q="") => `
    <article class="card" style="animation-delay:${Math.min(i,8)*.05}s">
      <div class="media ${p.tone}">
        <a class="pic main ${p.tone}" href="#product-${p.id}" aria-label="Переглянути ${esc(p.brand+' '+p.name)}">${art(p)}${altView(p)}</a>
        <div class="labels">${p.isNew?'<span>NEW</span>':''}${p.old?`<span class="sale">−${sale(p)}%</span>`:''}</div>
        <button class="fav card-fav ${favs.has(p.id)?'on':''}" data-fav="${p.id}" aria-label="Додати в обране">${HEART}</button>
        <div class="qa"><p>${p.sizes[0]==="ONE SIZE" ? "Швидке додавання" : "Обери розмір і додай"}</p><div>${p.sizes.map(s=>`<button data-qadd="${p.id}" data-qsize="${s}">${s==="ONE SIZE" ? "+ Додати в кошик" : s}</button>`).join("")}</div></div>
      </div>
      <div class="info">
        <span class="brand">${hl(p.brand,q)}</span>
        <h3><a href="#product-${p.id}">${hl(p.name,q)}</a></h3>
        <div class="cost">${money(p.price)}${p.old?`<s>${money(p.old)}</s><em>−${sale(p)}%</em>`:''}</div>
        ${p.stock<5?`<span class="note">Залишилось ${p.stock} шт</span>`:''}
      </div>
    </article>`;

function renderCatalog(){
  syncControls();
  const list = PRODUCTS.filter(matches).sort(SORTS[f.sort]);
  const q = f.q.trim();
  $("#found").textContent = `${list.length} ${plural(list.length)}`;
  $("#closeFilters2").textContent = `Показати ${list.length} ${plural(list.length)}`;

  const chips = [
    ...(f.fav ? [["Обране", "fav"]] : []),
    ...(q ? [[`«${q}»`, "q"]] : []),
    ...[...f.cats].map(v => [v, "cats:"+v]),
    ...[...f.brands].map(v => [v, "brands:"+v]),
    ...[...f.sizes].map(v => [v, "sizes:"+v]),
    ...(f.min>PMIN || f.max<PMAX ? [[`${money(f.min)} – ${money(f.max)}`, "price"]] : []),
  ];
  $("#chips").innerHTML = chips.map(([t,k]) => `<button data-chip="${esc(k)}">${esc(t)}</button>`).join("") + (chips.length ? '<button class="clear" id="resetFilters2">Скинути все</button>' : "");

  $("#tabs").innerHTML = ["Усі", ...CATS].map(c => {
    const on = c==="Усі" ? !f.cats.size : f.cats.size===1 && f.cats.has(c);
    return `<button class="${on?'on':''}" data-tab="${esc(c)}">${esc(c)}<sup>${c==="Усі" ? PRODUCTS.length : PRODUCTS.filter(p=>p.cat===c).length}</sup></button>`;
  }).join("");
  $("#grid").style.setProperty("--cols", cols);
  document.querySelectorAll("[data-cols]").forEach(b => b.classList.toggle("on", +b.dataset.cols===cols));
  $("#grid").innerHTML = list.length ? list.map((p,i) => cardHTML(p,i,q)).join("")
    : `<div class="nores"><b>${f.fav && !favs.size ? "В обраному поки порожньо" : "Нічого не знайдено"}</b><p>${f.fav && !favs.size ? "Натисни на сердечко на товарі, щоб зберегти його тут" : "Спробуй змінити фільтри або пошуковий запит"}</p><button class="btn" id="resetFilters3">${f.fav && !favs.size ? "До каталогу" : "Скинути фільтри"}</button></div>`;
}

function resetFilters(){ Object.assign(f, {q:"", min:PMIN, max:PMAX, fav:false}); f.cats.clear(); f.brands.clear(); f.sizes.clear(); renderCatalog(); }
const toCatalog = () => { if(scrollY < $("#catalog").offsetTop - 200) $("#catalog").scrollIntoView({behavior:"smooth"}); };

// self-check фільтрації (видно в консолі браузера, якщо щось зламається)
console.assert(PRODUCTS.filter(matches).length === PRODUCTS.length, "без фільтрів мають показуватись усі товари");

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
  if(ph.length) return ph.map(src => `<img src="${src}" alt="${esc(p.brand+' '+p.name)}" draggable="false">`);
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
  const p = PRODUCTS.find(x => x.id===id);
  if(!p) return closeProduct();
  const v = views(p); slides = v.length;
  $("#track").innerHTML = v.join("");
  $("#pmThumbs").innerHTML = v.map((h,k) => `<button data-slide="${k}" aria-label="Фото ${k+1}">${h}</button>`).join("");
  const related = PRODUCTS.filter(x => x.id!==p.id && (x.cat===p.cat || x.brand===p.brand)).slice(0,4);
  $("#pmInfo").innerHTML = `
    <span class="brand">${esc(p.brand)} · ${esc(p.cat)}</span>
    <h2 id="pmTitle">${esc(p.name)}</h2>
    <div class="prices big"><span class="price">${money(p.price)}</span>${p.old?`<span class="old">${money(p.old)}</span><span class="save">Економія ${money(p.old-p.price)}</span>`:''}</div>
    <div class="pm-meta"><span>Колір: <b>${esc(p.color)}</b></span><span class="stockline ${p.stock<5?'low2':''}"><i></i>${p.stock<5?`Залишилось ${p.stock} шт`:'В наявності'}</span></div>
    <div><div class="lbl">Розмір</div><div class="sizes big">${p.sizes.map(s=>`<button class="${picked[p.id]===s?'on':''}" data-size="${s}" data-id="${p.id}">${s}</button>`).join("")}</div></div>
    <div class="pm-actions">
      <button class="btn" data-add="${p.id}">Додати в кошик <span class="arrow">→</span></button>
      <button class="iconbtn fav ${favs.has(p.id)?'on':''}" data-fav="${p.id}" aria-label="В обране">${HEART}</button>
      <button class="iconbtn" data-share="${p.id}" aria-label="Скопіювати посилання"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/></svg></button>
    </div>
    <div class="pm-perks"><span>Відправка в день замовлення</span><span>Обмін 14 днів</span><span>${p.price>=FREE_SHIP?'Безкоштовна доставка':'Оплата при отриманні'}</span></div>
    <details open><summary>Опис</summary><p>${esc(p.desc)}</p></details>
    <details><summary>Характеристики</summary><dl>
      <dt>Бренд</dt><dd>${esc(p.brand)}</dd><dt>Тип</dt><dd>${esc(p.cat)}</dd><dt>Колір</dt><dd>${esc(p.color)}</dd>
      <dt>Склад</dt><dd>${esc(p.material)}</dd><dt>Посадка</dt><dd>${esc(p.fit)}</dd><dt>Артикул</dt><dd>R2-${String(p.id).padStart(4,"0")}</dd></dl></details>
    ${p.sizes[0]==="ONE SIZE" ? "" : `<details><summary>Таблиця розмірів</summary><table><tr><th>Розмір</th><th>Груди, см</th><th>Талія, см</th><th>Зріст, см</th></tr>${SIZE_CHART.map(r=>`<tr${p.sizes.includes(r[0])?'':' class="na"'}>${r.map(c=>`<td>${c}</td>`).join("")}</tr>`).join("")}</table></details>`}
    <details><summary>Доставка та оплата</summary><p>Новою Поштою по всій Україні, 1–2 дні. Безкоштовно від ${money(FREE_SHIP)}. Оплата при отриманні або карткою. Обмін і повернення протягом 14 днів.</p></details>
    ${related.length ? `<h3 class="rel-title">Схожі товари</h3><div class="related">${related.map(r => `<a class="mini" href="#product-${r.id}"><div class="pic ${r.tone}">${art(r)}</div><span class="brand">${esc(r.brand)}</span><b>${esc(r.name)}</b><span>${money(r.price)}</span></a>`).join("")}</div>` : ""}`;
  setSlide(0);
  $(".pm-box").scrollTop = 0;
  document.body.classList.add("pmopen");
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

// ---------- анімація появи при прокрутці ----------
const io = new IntersectionObserver(es => es.forEach(e => { if(e.isIntersecting){ e.target.classList.add("in"); io.unobserve(e.target); } }), {threshold:.15});
document.querySelectorAll(".reveal").forEach(el => io.observe(el));

// ---------- кошик ----------
function toast(msg){ const t=$("#toast"); t.textContent=msg; t.classList.add("show"); clearTimeout(t._t); t._t=setTimeout(()=>t.classList.remove("show"),2200); }
const sub = () => cart.reduce((s,i)=>s+i.price*i.qty,0);
const discountOf = s => Math.round(s*PROMO.pct/100);
const disc = () => promo ? discountOf(sub()) : 0;
const total = () => sub() - disc();
function bump(el, cls){ el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
console.assert(discountOf(2000) === 400, "знижка промокоду рахується неправильно");

function renderCart(){
  $("#count").textContent = cart.reduce((s,i)=>s+i.qty,0);
  const body=$("#drawerBody"), foot=$("#drawerFoot");
  if(step==="done") return;
  if(step==="checkout"){ $("#drawerTitle").textContent="Оформлення"; return renderCheckout(); }
  $("#drawerTitle").textContent="Кошик";
  if(!cart.length){ body.innerHTML=`<div class="empty">${svg("bag","")}Кошик поки порожній</div>`; foot.innerHTML=""; return; }
  const left = FREE_SHIP - sub();
  body.innerHTML = `<div class="ship"><span>${left>0 ? `До безкоштовної доставки ще <b>${money(left)}</b>` : "<b>Безкоштовна доставка</b> вже твоя"}</span><div class="bar"><i style="width:${Math.min(100, sub()/FREE_SHIP*100)}%"></i></div></div>` +
    cart.map((i,k)=>`
    <div class="item">
      <a class="thumb pic ${i.tone}" href="#product-${i.id}">${art(i)}</a>
      <div><small>${esc(i.brand)}</small><br><b>${esc(i.name)}</b><br><small>Розмір ${i.size} · ${money(i.price)}</small>
        <div class="qty"><button data-dec="${k}" aria-label="Менше">−</button>${i.qty}<button data-inc="${k}" aria-label="Більше">+</button></div></div>
      <button class="del" data-del="${k}">Видалити</button>
    </div>`).join("");
  foot.innerHTML = `
    <div class="promo"><input id="promoIn" placeholder="Промокод" value="${promo?PROMO.code:''}" ${promo?'disabled':''}><button id="applyPromo">${promo?'Застосовано':'Застосувати'}</button></div>
    <div class="sum"><span>Товари</span><span>${money(sub())}</span></div>
    ${promo?`<div class="sum minus"><span>Знижка ${PROMO.pct}%</span><span>−${money(disc())}</span></div>`:''}
    <div class="sum"><span>Доставка</span><span>${left<=0?'Безкоштовно':'За тарифами НП'}</span></div>
    <div class="total"><span>Разом</span><span>${money(total())}</span></div>
    <button class="btn" id="toCheckout">Оформити замовлення <span class="arrow">→</span></button>`;
}
function applyPromo(){
  if($("#promoIn").value.trim().toUpperCase() === PROMO.code){ promo = true; toast(`Знижку ${PROMO.pct}% застосовано`); renderCart(); }
  else { bump($(".promo"), "shake"); toast("Такого промокоду немає"); }
}

function renderCheckout(){
  $("#drawerBody").innerHTML = `
    <form id="orderForm" novalidate>
      <button type="button" class="back" id="back">← Назад до кошика</button>
      <label>Ім'я та прізвище<input name="name" required minlength="3" placeholder="Іван Петренко"></label>
      <label>Телефон<input name="phone" type="tel" required pattern="^\\+?[\\d\\s\\(\\)\\-]{10,19}$" placeholder="+380XXXXXXXXX"></label>
      <div class="row">
        <label>Місто<input name="city" required placeholder="Київ"></label>
        <label>Відділення НП<input name="branch" required placeholder="№ 12"></label>
      </div>
      <label>Оплата<select name="pay"><option>Накладений платіж</option><option>Карткою онлайн</option></select></label>
      <label>Коментар<textarea name="comment" rows="2" placeholder="Необов'язково"></textarea></label>
    </form>`;
  $("#drawerFoot").innerHTML = `${promo?`<div class="sum minus"><span>Знижка ${PROMO.pct}%</span><span>−${money(disc())}</span></div>`:''}<div class="total"><span>До сплати</span><span>${money(total())}</span></div><button class="btn" form="orderForm" type="submit">Підтвердити замовлення</button>`;
}

function submitOrder(form){
  form.phone.value = form.phone.value.replace(/[\s()-]/g,"");
  form.phone.setCustomValidity(/^\+?3?8?0\d{9}$/.test(form.phone.value) ? "" : "Введи номер у форматі +380XXXXXXXXX");
  if(!form.checkValidity()){ form.reportValidity(); return; }
  const order = { id: "R" + Date.now().toString().slice(-6), date:new Date().toISOString(),
    customer:Object.fromEntries(new FormData(form)), items:cart, subtotal:sub(), discount:disc(), promo:promo?PROMO.code:null, total:total() };
  // shortcut: замовлення зберігається лише в браузері клієнта; для реальних продажів підключи бекенд / Telegram-бота / Google Form.
  const orders = JSON.parse(localStorage.getItem("r2man_orders") || "[]");
  orders.push(order); localStorage.setItem("r2man_orders", JSON.stringify(orders));
  cart=[]; save(); step="done"; promo=false;
  $("#drawerTitle").textContent="Готово";
  $("#drawerBody").innerHTML = `<div class="done"><div class="ok"><svg viewBox="0 0 24 24" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div><h3>Дякуємо, ${esc(order.customer.name.split(" ")[0])}!</h3>
    <p style="color:var(--muted);margin-top:8px">Замовлення <b>${order.id}</b> на ${money(order.total)} прийнято.<br>Ми зателефонуємо на ${esc(order.customer.phone)} для підтвердження.</p></div>`;
  $("#drawerFoot").innerHTML = `<button class="btn" id="closeDone">Продовжити покупки</button>`;
  $("#count").textContent = 0;
}

function addToCart(p, size){
  const ex = cart.find(i=>i.id===p.id && i.size===size);
  ex ? ex.qty++ : cart.push({...p, size, qty:1});
  save(); renderCart(); bump($("#count"), "bump"); toast(`${p.brand} ${p.name} (${size}) у кошику`);
}

const closeAll = () => { document.body.classList.remove("open","fopen"); if(step==="done") step="cart"; };

// ---------- події ----------
document.addEventListener("click", e => {
  const t = e.target.closest("button") || e.target, d = t.dataset;
  if(d.size){ picked[d.id]=d.size; document.querySelectorAll(`[data-size][data-id="${d.id}"]`).forEach(b=>b.classList.toggle("on", b.dataset.size===d.size)); }
  else if(d.add){
    const p = PRODUCTS.find(x=>x.id==d.add);
    const size = picked[p.id] || (p.sizes.length===1 ? p.sizes[0] : null);
    if(!size){ bump(t.closest(".pm-info").querySelector(".sizes"), "shake"); return toast("Спершу обери розмір"); }
    addToCart(p, size);
  }
  else if(d.qadd) addToCart(PRODUCTS.find(x=>x.id==d.qadd), d.qsize);
  else if(d.tab){ f.cats.clear(); if(d.tab!=="Усі") f.cats.add(d.tab); renderCatalog(); }
  else if(d.cols){ cols = +d.cols; localStorage.setItem("r2man_cols", cols); renderCatalog(); }
  else if(d.fav) toggleFav(+d.fav);
  else if(d.share){
    const url = location.href.split("#")[0] + "#product-" + d.share;
    (navigator.clipboard?.writeText(url) || Promise.reject()).then(() => toast("Посилання скопійовано"), () => prompt("Скопіюй посилання:", url));
  }
  else if(d.slide) setSlide(+d.slide);
  else if(d.fsize){ f.sizes.has(d.fsize) ? f.sizes.delete(d.fsize) : f.sizes.add(d.fsize); renderCatalog(); }
  else if(d.brandpick){ resetFilters(); f.brands.add(d.brandpick); renderCatalog(); $("#catalog").scrollIntoView({behavior:"smooth"}); }
  else if(d.chip){
    const [k, v] = d.chip.split(/:(.*)/);
    if(k==="q") f.q=""; else if(k==="fav") f.fav=false; else if(k==="price"){ f.min=PMIN; f.max=PMAX; } else f[k].delete(v);
    renderCatalog();
  }
  else if(d.inc){ cart[d.inc].qty++; save(); renderCart(); }
  else if(d.dec){ if(--cart[d.dec].qty<1) cart.splice(d.dec,1); save(); renderCart(); }
  else if(d.del){ cart.splice(d.del,1); save(); renderCart(); }
  else if(t.id==="openCart"){ closeProduct(); document.body.classList.add("open"); renderCart(); }
  else if(t.id==="openFavs"){ resetFilters(); f.fav = true; renderCatalog(); $("#catalog").scrollIntoView({behavior:"smooth"}); }
  else if(t.id==="openFilters") document.body.classList.add("fopen");
  else if(t.id==="gPrev") setSlide(slide-1);
  else if(t.id==="gNext") setSlide(slide+1);
  else if(t.id==="applyPromo") applyPromo();
  else if(t.id==="closeProduct" || t.id==="pm") closeProduct();
  else if(["closeCart","overlay","closeDone","closeFilters","closeFilters2"].includes(t.id)) closeAll();
  else if(/^resetFilters/.test(t.id)) resetFilters();
  else if(t.id==="toCheckout"){ step="checkout"; renderCart(); }
  else if(t.id==="back"){ step="cart"; renderCart(); }
});
// клік по товару в кошику: закриваємо кошик, відкриється картка товару
document.addEventListener("click", e => { if(e.target.closest(".item a")) closeAll(); });
document.addEventListener("change", e => {
  const c = e.target;
  if(c.dataset.f){ c.checked ? f[c.dataset.f].add(c.value) : f[c.dataset.f].delete(c.value); renderCatalog(); }
  else if(c.id==="sort"){ f.sort = c.value; renderCatalog(); }
  else if(c.id==="pFrom" || c.id==="pTo"){ if(f.min > f.max) [f.min, f.max] = [f.max, f.min]; c.blur(); renderCatalog(); }
});
document.addEventListener("input", e => {
  const t = e.target;
  t.setCustomValidity?.("");
  if(t.id==="q"){ f.q = t.value; renderCatalog(); toCatalog(); }
  else if(t.id==="pMin"){ f.min = Math.min(+t.value, f.max); renderCatalog(); }
  else if(t.id==="pMax"){ f.max = Math.max(+t.value, f.min); renderCatalog(); }
  else if(t.id==="pFrom"){ f.min = t.value==="" ? PMIN : Math.max(0, +t.value); renderCatalog(); }
  else if(t.id==="pTo"){ f.max = t.value==="" ? PMAX : Math.max(0, +t.value); renderCatalog(); }
});
document.addEventListener("submit", e => { e.preventDefault(); submitOrder(e.target); });
document.addEventListener("keydown", e => {
  const pm = document.body.classList.contains("pmopen");
  if(e.key==="Escape") pm ? closeProduct() : closeAll();
  else if(pm && e.key==="ArrowRight") setSlide(slide+1);
  else if(pm && e.key==="ArrowLeft") setSlide(slide-1);
  else if(e.key==="Enter" && e.target.id==="promoIn") applyPromo();
});
addEventListener("scroll", () => $("#top").classList.toggle("scrolled", scrollY > 10), {passive:true});

renderCatalog(); renderCart(); route();
