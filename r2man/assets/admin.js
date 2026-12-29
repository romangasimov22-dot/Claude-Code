// Адмінка R2MAN: дані в localStorage цього браузера, а якщо заповнено config.js — у спільній базі Supabase.
// shortcut: без бази пароль перевіряється лише в браузері — це замок від випадкових людей, а не захист.
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const money = n => (+n||0).toLocaleString("uk-UA") + "\u00a0₴"; // нерозривний пробіл — «₴» не переноситься на новий рядок
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const SIZES = ALL_SIZES, TONES = ["pink","dark","light"];
const ORDER_ST = ["Нове","Підтверджено","Відправлено","Виконано","Скасовано","Відмова"];
const REFUSE = 150, refused = o => o.status === "Відмова", dead = o => o.status === "Скасовано" || refused(o); // відмова на пошті: продажу немає, а доставка коштує 150 ₴
const COND = ["Нове","Вживане"], SEASONS = ["Демісезон","Зима","Літо","Всесезон"]; // як на OLX
const GENDERS = ["Чоловіче","Жіноче","Унісекс"];
// маржа: ціна продажу мінус закупівля (null — закупівлю не вказано)
const margin = p => p.cost ? p.price - p.cost : null;
const prePr = p => p.prePrice || p.price; // ціна, за якою йде товар під замовлення
const marginCn = p => p.costCn ? prePr(p) - p.costCn : null; // маржа під замовлення з Китаю
console.assert(margin({price:1000, cost:600}) === 400 && margin({price:1000}) === null, "margin()");
const sku = id => "R2-" + String(id).padStart(4,"0");
// замовлення пише будь-хто з сайту — перед показом у CRM приводимо поля до чисел і безпечних значень (захист від XSS)
const safeCls = v => String(v ?? "").replace(/[^\w-]/g, "");
const cleanOrder = o => ({...o, id: String(o?.id ?? ""), total: +o?.total || 0, customer: o?.customer && typeof o.customer === "object" ? o.customer : {},
  items: (Array.isArray(o?.items) ? o.items : []).map(i => ({...i, id: +i?.id || 0, price: +i?.price || 0, qty: Math.max(1, parseInt(i?.qty) || 1), tone: safeCls(i?.tone), icon: safeCls(i?.icon)}))});

function toast(msg, undo){
  const t=$("#toast"); t.textContent=msg;
  if(undo){ const b=document.createElement("button"); b.textContent="Скасувати"; b.onclick=()=>{ undo(); t.classList.remove("show"); }; t.append(b); }
  t.classList.add("show"); clearTimeout(t._t); t._t=setTimeout(()=>t.classList.remove("show"), undo ? 6000 : 2400);
}
function store(key, val){
  push(key);
  try { localStorage.setItem(key, JSON.stringify(val)); return true; }
  catch { if(cloudOn) return true; toast("Не вистачає місця в браузері — зменш кількість або розмір фото"); return false; }
}

// ---------- спільна база (Supabase, див. cloud.js і supabase.sql) ----------
let cloudOn = false, inflight = 0; const pushT = {};
function setSt(text, bad){ const el = $("#cloudSt"); if(el){ el.textContent = text; el.classList.toggle("bad", !!bad); } }
function push(key){
  if(!cloudOn) return;
  const job = {r2man_products: () => CLOUD.saveProducts(items), r2man_orders: () => CLOUD.saveOrders(orders),
    r2man_settings: () => CLOUD.setKV("settings", settings), r2man_suppliers: () => CLOUD.setKV("suppliers", suppliers)}[key];
  if(!job) return;
  clearTimeout(pushT[key]); setSt("Зберігаю…");
  pushT[key] = setTimeout(async () => { // 0.4 с — щоб кілька кліків «+/−» пішли одним запитом
    delete pushT[key]; inflight++;
    try { await job(); if(!--inflight && !Object.keys(pushT).length) setSt("Збережено в базі"); }
    catch(e){ inflight--; setSt("Помилка збереження", true); toast("Не збережено в базі: " + (e.message || e)); }
  }, 400);
}
const busy = () => inflight > 0 || Object.keys(pushT).length > 0;
addEventListener("beforeunload", e => { if(cloudOn && busy()) e.preventDefault(); });
async function pull(first){
  setSt("Завантажую…");
  try {
    const d = await CLOUD.loadAdmin();
    if(first && !d.products.length && items.length && confirm(`Спільна база порожня. Перенести в неї товари з цього браузера (${items.length}), замовлення (${orders.length}), налаштування й постачальників?`)){
      cloudOn = true; ["r2man_products","r2man_orders","r2man_settings","r2man_suppliers"].forEach(push); return;
    }
    items = d.products.map(clean); orders = d.orders.map(cleanOrder);
    if(d.settings) settings = cleanSettings(d.settings);
    if(d.suppliers) suppliers = cleanSup(d.suppliers);
    try { for(const [k,v] of [["r2man_products",items],["r2man_orders",orders],["r2man_settings",settings],["r2man_suppliers",suppliers]]) localStorage.setItem(k, JSON.stringify(v)); } catch {} // лише кеш
    cloudOn = true; const y = scrollY; show($(".anav .on")?.dataset.view || "overview"); scrollTo(0, y); setSt("Синхронізовано");
  } catch(e){ setSt("Немає зв'язку з базою", true); toast("База недоступна: " + (e.message || e)); }
}
async function enterCloud(){
  try {
    if(!await CLOUD.isStaff()){ await CLOUD.logout(); $("#lockErr").textContent = "Цей email не має доступу до CRM — додай його в таблицю staff (supabase.sql)"; return; }
  } catch(e){ $("#lockErr").textContent = "Немає зв'язку з базою: " + (e.message || e); return; }
  const email = (await CLOUD.session())?.user?.email || "";
  $("#meName").textContent = email.split("@")[0] || "Працівник"; $("#meSub").textContent = "Спільна база"; $("#meAva").textContent = (email[0] || "R").toUpperCase();
  $("#lock")?.remove(); await pull(true);
  // підтягуємо зміни інших людей і нові замовлення з сайту
  let last = Date.now();
  const refresh = () => { if(document.hidden || busy() || $("dialog[open]") || Date.now() - last < 15000) return; last = Date.now(); pull(); };
  addEventListener("focus", refresh); setInterval(refresh, 60000);
  chatPull(true); setInterval(() => document.hidden || chatPull(), 8000);
  revPull(); setInterval(() => document.hidden || revPull(), 60000);
  loadAccounts(); setInterval(() => document.hidden || loadAccounts(), 60000);
}

// ---------- вхід ----------
async function hash(s){ const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("r2man:" + s)); return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join(""); }
const saved = localStorage.getItem("r2man_admin_pass");
if(!saved) $("#lockHint").textContent = "Перший вхід: придумай пароль (мінімум 4 символи)";
else $("#lockHint").textContent = "Введи пароль адміністратора";
if(CLOUD){
  $("#emailWrap").hidden = false; $("#email").required = true; $("#pass").minLength = 6;
  $("#lockHint").textContent = "Спільна CRM: увійди своїм email і паролем (акаунт створює власник у Supabase → Authentication)";
  $("#export").hidden = true; // з базою сайт бере товари напряму — файл products.js не потрібен
  $(".publish").insertAdjacentHTML("beforeend", `<span class="cloud-st" id="cloudSt" title="Усі зміни одразу зберігаються в спільну базу й видні на сайті">Спільна база</span>`);
  if(localStorage.getItem("r2man_auth")) $("#lock").classList.add("wait"); // є збережений вхід — не показуємо форму, поки перевіряємо
  CLOUD.session().then(s => s && enterCloud()).catch(e => console.warn(e)).finally(() => $("#lock")?.classList.remove("wait"));
}
$("#lockForm").addEventListener("submit", async e => {
  e.preventDefault();
  if(CLOUD){
    $("#lockErr").textContent = "";
    try { await CLOUD.login($("#email").value.trim(), $("#pass").value); }
    catch(err){ $("#lockErr").textContent = /invalid/i.test(err.message) ? "Невірний email або пароль" : "Помилка входу: " + err.message; return; }
    return enterCloud();
  }
  const v = $("#pass").value;
  if(v.length < 4){ $("#lockErr").textContent = "Мінімум 4 символи"; return; }
  const h = await hash(v);
  if(saved && h !== saved){ $("#lockErr").textContent = "Невірний пароль"; $("#pass").select(); return; }
  if(!saved) localStorage.setItem("r2man_admin_pass", h);
  sessionStorage.setItem("r2man_admin","1"); $("#lock").remove();
});
if(!CLOUD && sessionStorage.getItem("r2man_admin") === "1") $("#lock").remove();
$("#logout").onclick = async () => { sessionStorage.removeItem("r2man_admin"); if(CLOUD) await CLOUD.logout(); location.reload(); };

// ---------- дані ----------
// приводимо товар до безпечного вигляду (дані можуть прийти з імпортованого файлу)
function clean(p){
  const num = (v, d=0) => Math.max(0, Math.round(+v || d));
  const str = v => String(v ?? "").trim().slice(0, 2000);
  const out = {
    id: num(p.id), brand: str(p.brand), name: str(p.name), price: num(p.price), ...normCat({cat: str(p.cat), sub: str(p.sub)}),
    icon: ICONS[p.icon] ? p.icon : "tee", tone: TONES.includes(p.tone) ? p.tone : "light",
    sizes: (Array.isArray(p.sizes) ? p.sizes : []).map(s => String(s).trim()).filter(SIZE_OK).slice(0, 30),
    color: "", material: str(p.material), desc: str(p.desc),
    cond: COND.includes(p.cond) ? p.cond : "Нове",
  };
  if(SEASONS.includes(p.season)) out.season = p.season;
  const colors = [...new Set((Array.isArray(p.colors) ? p.colors : [p.color]).map(c => str(c).slice(0, 45)).filter(Boolean))].slice(0, 12);
  out.color = colors[0] || ""; // перший колір — головний (OLX, опис, старі замовлення)
  if(colors.length > 1) out.colors = colors;
  // кілька постачальників: [{s: назва, sku: артикул}]; старий формат supplier/supSku переносимо сюди
  const sups = (Array.isArray(p.sups) ? p.sups : [{s: p.supplier, sku: p.supSku}])
    .map(x => ({s: str(x?.s).slice(0, 60), sku: str(x?.sku).slice(0, 60)})).filter(x => x.s || x.sku).slice(0, 20);
  if(sups.length) out.sups = sups;
  if(str(p.note)) out.note = str(p.note).slice(0, 1000);
  if(num(p.cost)) out.cost = num(p.cost);
  if(num(p.costCn)) out.costCn = num(p.costCn);
  if(GENDERS.includes(p.gender)) out.gender = p.gender;
  if(num(p.old) > out.price) out.old = num(p.old);
  if(num(p.prePrice) > 0 && num(p.prePrice) < out.price) out.prePrice = num(p.prePrice);
  if(num(p.added)) out.added = num(p.added); // дата додавання — від неї 3 дні позначки NEW
  for(const k of ["top","hidden","pre","ig"]) if(p[k]) out[k] = true;
  if(p.olx) out.olx = /^https:\/\/([\w-]+\.)*olx\.ua\//.test(p.olx) ? String(p.olx).slice(0, 500) : true; // посилання на оголошення або просто «на OLX»
  const imgs = (Array.isArray(p.imgs) ? p.imgs : p.img ? [p.img] : []).map(String)
    .filter(u => /^(data:image\/(png|jpe?g|webp|gif);base64,|https?:\/\/|img\/|\.?\/?[\w-]+\/)[^"'<>\s]*$/i.test(u));
  if(imgs.length) out.imgs = imgs;
  if(!out.sizes.length) out.sizes = ["ONE SIZE"];
  return out;
}
let items = (JSON.parse(localStorage.getItem("r2man_products") || "null") || window.R2_PRODUCTS).map(clean);
let orders = JSON.parse(localStorage.getItem("r2man_orders") || "[]").map(cleanOrder);
const saveItems = () => store("r2man_products", items);
const saveOrders = () => store("r2man_orders", orders);
const nextId = () => Math.max(0, ...items.map(p => p.id)) + 1;

console.assert(clean({supplier:"A", supSku:"X1"}).sups[0].sku === "X1" && !clean({sups:[{s:"",sku:""}]}).sups, "clean() sups");
console.assert(clean({price:"100", old:"50", sizes:["M","<b>"], imgs:['x" onerror=1']}).old === undefined
  && clean({sizes:["M","<b>"]}).sizes.join() === "M"
  && clean({sizes:["30×20 см","Mini"]}).sizes.join() === "30×20 см,Mini"
  && clean({colors:["Чорний","Білий","Чорний"]}).colors.join() === "Чорний,Білий" && clean({colors:["Чорний","Білий"]}).color === "Чорний"
  && !("colors" in clean({color:"Сірий"})) && clean({color:"Сірий"}).color === "Сірий"
  && !clean({imgs:['x" onerror=1']}).imgs && clean({olx:"javascript:alert(1)"}).olx === true, "clean() пропустив небезпечні дані");

// ---------- статистика ----------
// ---------- огляд («Студія») ----------
let ovDays = 7, ovFilter = "";
const DAY = 864e5;
function range(days, back = 0){ const d = new Date(); d.setHours(0,0,0,0); const to = +d + DAY - back*days*DAY; return [to - days*DAY, to]; }
const paidIn = ([a,b]) => orders.filter(o => !dead(o) && +new Date(o.date) >= a && +new Date(o.date) < b);
const refusedIn = ([a,b]) => orders.filter(o => refused(o) && +new Date(o.date) >= a && +new Date(o.date) < b);
const sum = list => list.reduce((s,o) => s + (+o.total||0), 0);
function delta(cur, prev, label){
  if(!prev) return cur ? `<em class="up">нове за ${label}</em>` : `<em>за ${label}</em>`;
  const p = Math.round((cur - prev) / Math.abs(prev) * 100);
  return `<em class="${p >= 0 ? "up" : "dn"}">${p >= 0 ? "+" : "−"}${Math.abs(p)}% до попередніх ${label}</em>`;
}
function spark(values){
  const max = Math.max(1, ...values), w = 110, h = 38, n = Math.max(1, values.length - 1);
  const pts = values.map((v,i) => `${(i/n*w).toFixed(1)},${(h - 3 - Math.max(0, v)/max*(h-6)).toFixed(1)}`).join(" ");
  return `<svg class="sp" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}
console.assert(range(7)[1] - range(7)[0] === 7*DAY && range(7,1)[1] === range(7)[0], "range()");
const attention = () => [
  [orders.filter(o => (o.status||"Нове")==="Нове").length, "Підтвердити нові замовлення", "orders:Нове", "hot"],
  [orders.filter(o => o.status==="Підтверджено" && !o.ttn).length, "Вписати ТТН для підтверджених", "orders:Підтверджено", ""],
  [items.filter(p => !p.hidden && !p.cost).length, "Вказати ціну закупівлі — без неї виручка не рахується", "products:nocost", ""],
  [cloudOn ? items.filter(p => p.imgs?.some(u => u.startsWith("data:"))).length : 0, "Товарів з фото поза сховищем — сайт вантажиться повільно. Перенести", "migrate", "hot"],
  [items.filter(p => p.hidden).length, "Прихованих товарів", "products:hidden", ""],
].filter(a => a[0]);
// виручка = заробіток: з EasyDrop — дохід звідти, інші — ціна мінус закупівля (поточна в товарі) і мінус знижки покупцю; відмова −150 ₴
const costOf = i => { const p = items.find(p => p.id==i.id); return (i.pre && p?.costCn ? p.costCn : p?.cost) || 0; };
const noCost = o => !o.ed && (o.items||[]).some(i => !costOf(i)); // є товар без закупівлі: заробіток невідомий, у виручку не йде
const earned = o => o.ed ? +o.ed.profit || 0 : noCost(o) ? 0 : (o.items||[]).reduce((a,i) => a + (i.price - costOf(i)) * (+i.qty||0), 0) - ["refOff","refUseOff","loyalOff"].reduce((a,k) => a + (+o[k]||0), 0);
const netIn = r => paidIn(r).reduce((s,o) => s + earned(o), 0) - refusedIn(r).length * REFUSE;
function renderStats(){
  const fresh = orders.filter(o => !o.status || o.status === "Нове").length;
  $("#newOrders").textContent = fresh; $("#newOrders").hidden = !fresh; $("#prodCount").textContent = items.length;
  $("#mbHot").textContent = fresh; $("#mbHot").hidden = !fresh;
  $("#olxCount").textContent = items.filter(p => p.olx).length || "";
  const att = attention(); $("#bellDot").hidden = !att.length; $("#bell").title = att.length ? `Зробити сьогодні: ${att.length}` : "Усе зроблено";
  const one = ovDays === 1, label = one ? "днем" : `${ovDays} днів`, title = one ? "сьогодні" : `за ${ovDays} днів`;
  const cur = paidIn(range(ovDays)), prev = paidIn(range(ovDays, 1));
  const n = Math.max(7, ovDays), today = range(1)[0];
  const days = [...Array(n)].map((_,i) => [today - (n-1-i)*DAY, today - (n-2-i)*DAY]), net = netIn(range(ovDays)), ref = refusedIn(range(ovDays)).length, blank = cur.filter(noCost).length;
  const avg = l => l.length ? sum(l) / l.length : 0;
  $("#stats").innerHTML = `
    <div class="kpi dark"><small>Виручка ${title}</small><b>${money(net)}</b>${delta(net, netIn(range(ovDays, 1)), label)}${ref ? `<em>відмов: ${ref} · −${money(ref * REFUSE)}</em>` : ""}${blank ? `<em>без закупівлі: ${blank} замовл. — не пораховано</em>` : ""}${spark(days.map(netIn))}</div>
    <div class="kpi"><small>Замовлення ${title}</small><b>${cur.length}</b>${delta(cur.length, prev.length, label)}${spark(days.map(r => paidIn(r).length))}</div>
    <div class="kpi"><small>Середній чек</small><b>${money(Math.round(avg(cur)))}</b>${delta(avg(cur), avg(prev), label)}</div>`;
  if(!$("#vOverview").hidden) renderOverview();
}
function renderOverview(){
  const att = attention();
  $("#attention").innerHTML = att.length ? att.map(([n,t,go,cls]) => `<button class="att ${cls}" data-go="${go}"><b>${n}</b><span>${t}</span><i>→</i></button>`).join("") : `<p class="ok-msg">Усе зроблено</p>`;
  const cnt = s => orders.filter(o => (o.status||"Нове")===s).length;
  $("#ovFlt").innerHTML = [["", "Усі", orders.length], ["Нове","Нові",cnt("Нове")], ["Підтверджено","Підтверджені",cnt("Підтверджено")], ["Відправлено","Відправлені",cnt("Відправлено")]]
    .map(([v,t,n]) => `<button class="${v===ovFilter?"on":""}" data-ovf="${v}">${t}<b>${n}</b></button>`).join("");
  const list = orders.map((o,k) => ({o,k})).filter(({o}) => !ovFilter || (o.status||"Нове")===ovFilter).slice(-6).reverse();
  const pic = i => { const p = items.find(x => x.id==i.id); return `<span class="pic ${p?.tone||"light"}">${p ? thumb(p) : svg("tee")}</span>`; };
  $("#lastOrders").innerHTML = list.length ? `<table class="ovt"><thead><tr><th>Клієнт</th><th>Товари</th><th>Джерело</th><th>Статус</th><th>Сума</th><th>Коли</th></tr></thead><tbody>${list.map(({o,k}) =>
    `<tr data-oopen="${k}"><td><div class="cl"><span class="ava">${esc((o.customer?.name||"?")[0])}</span><div><b>${esc(o.customer?.name)}</b><small>№ ${esc(o.id)} · ${esc(o.customer?.city||"")}</small></div></div></td><td><div class="pics">${(o.items||[]).slice(0,3).map(pic).join("")}</div></td><td>${srcPill(src(o))}</td><td>${stPill(o.status||"Нове")}</td><td class="num">${refused(o) ? `<span class="danger">−${money(REFUSE)}</span>` : money(o.total)}</td><td class="mut">${ago(o.date)}</td></tr>`).join("")}</tbody></table>`
    : `<p class="hint">Замовлень немає</p>`;
  const low = items.filter(p => !p.hidden && !p.cost).slice(0,5);
  $("#lowList").innerHTML = low.length ? low.map(p => `<button class="low-it" data-ed="${p.id}"><span class="th pic ${p.tone}">${thumb(p)}</span><span><b>${esc(p.name)}</b><small>${esc(p.brand)} · ${money(p.price)}</small></span><em>${money(p.price)}</em></button>`).join("") : `<p class="ok-msg">У всіх товарів є закупівля</p>`;
  const d14 = [...Array(14)].map((_,i) => { const d = new Date(); d.setDate(d.getDate()-13+i); return d; });
  const sums = d14.map(d => { const a = new Date(d); a.setHours(0,0,0,0); return netIn([+a, +a + DAY]); });
  const max = Math.max(1, ...sums);
  $("#chartSum").textContent = money(sums.reduce((a,b)=>a+b,0));
  $("#chart").innerHTML = d14.map((d,i) => `<div class="bar-c" title="${d.toLocaleDateString("uk-UA")}: ${money(sums[i])}"><i${sums[i] < 0 ? " class=neg" : ""} style="height:${Math.max(sums[i]?4:0, sums[i]/max*100)}%"></i><span>${d.getDate()}</span></div>`).join("");
  const sold = {};
  orders.filter(o => !dead(o)).forEach(o => (o.items||[]).forEach(i => { const k = fullName(i); sold[k] = (sold[k]||0) + (+i.qty||0); }));
  const top = Object.entries(sold).sort((a,b) => b[1]-a[1]).slice(0,5);
  $("#topSold").innerHTML = top.length ? top.map(([n,q]) => `<li><span>${esc(n)}</span><b>${q} шт</b></li>`).join("") : `<p class="hint">Ще немає продажів</p>`;
}
$("#ovPeriod").addEventListener("click", e => { const b = e.target.closest("[data-days]"); if(!b) return; ovDays = +b.dataset.days; $$("#ovPeriod button").forEach(x => x.classList.toggle("on", x===b)); renderStats(); });
document.addEventListener("click", e => {
  const f = e.target.closest("[data-ovf]"); if(f){ ovFilter = f.dataset.ovf; renderOverview(); return; }
  const r = e.target.closest("[data-oopen]"); if(r){ ost = ""; $("#oq").value = ""; $("#oSrc").value = ""; $("#oPeriod").value = ""; oSel = +r.dataset.oopen; show("orders"); }
});
$("#bell").onclick = () => { show("overview"); $("#attention").closest(".panel").scrollIntoView({behavior:"smooth", block:"center"}); };
$("#ctaOrder").onclick = $("#mbNew").onclick = () => openOrd();
$("#mbMore").onclick = () => document.body.classList.toggle("rail-open");
$("#railDim").onclick = () => document.body.classList.remove("rail-open");

// ---------- таблиця товарів ----------
const sel = new Set();
// коротка інформаційна картка товару (клік по фото чи назві в списку)
function openInfo(p){ if(!p) return;
  const m = margin(p), row = (k, v) => v ? `<div class="ir"><span>${k}</span><div>${v}</div></div>` : "";
  const copy = v => `<button type="button" class="ic-copy" data-skucopy="${esc(v)}" title="Скопіювати">${esc(v)}</button>`;
  $("#infoBody").innerHTML = `
    <div class="ic-top"><span class="th pic ${p.tone}">${thumb(p)}</span><div><small>${esc(p.brand)} · ${esc(p.sub || p.cat)}</small><h3>${esc(p.name)}</h3>
      <div class="ic-tags">${p.hidden ? "<i>Приховано</i>" : "<i class=on>На сайті</i>"}${p.olx ? "<i class=olx>OLX</i>" : ""}${p.ig ? "<i>Instagram</i>" : ""}${p.top ? "<i>★ TOP</i>" : ""}${p.pre ? "<i>Під замовлення</i>" : ""}</div></div></div>
    <div class="ic-money"><div><span>Ціна</span><b>${money(p.price)}</b>${p.old ? `<small><s>${money(p.old)}</s></small>` : ""}</div>
      <div><span>Закупівля</span><b>${p.cost ? money(p.cost) : "—"}</b>${p.costCn ? `<small>Китай ${money(p.costCn)}</small>` : ""}</div>
      <div class="${m == null ? "" : m > 0 ? "pos" : "neg"}"><span>Маржа</span><b>${m == null ? "—" : money(m)}</b>${m == null ? "" : `<small>${Math.round(m / p.price * 100)}%</small>`}</div></div>
    ${p.costCn ? row("З Китаю", `Закупівля ${money(p.costCn)} · маржа <b>${money(marginCn(p))}</b> (${Math.round(marginCn(p) / prePr(p) * 100)}%)`) : ""}
    ${row("Артикул", copy(sku(p.id)))}
    ${row("Постачальник", (p.sups || []).map(x => `<div class="ic-sup"><b>${esc(x.s || "—")}</b>${x.sku ? copy(x.sku) : "<em>без артикулу</em>"}</div>`).join(""))}
    ${row("Розміри", esc((p.sizes || []).join(" · ")))}
    ${row("Нотатка", p.note ? `<p class="ic-note">${esc(p.note)}</p>` : "")}`;
  $("#infoEd").dataset.ed = p.id; $("#infoDlg").showModal();
}
function thumb(p){ return p.imgs?.length ? `<img src="${esc(p.imgs[0])}" alt="" loading="lazy" decoding="async">` : svg(p.icon); }
let psort = {key:"", dir:1};
function filtered(){
  const q = $("#aq").value.trim().toLowerCase(), st = $("#aStatus").value, cat = $("#aCat").value;
  const list = items.filter(p => (!q || `${p.brand} ${p.name} ${p.cat} ${p.sub} ${(p.sups||[]).map(x => x.s+' '+x.sku).join(' ')} ${p.note||''} ${sku(p.id)}`.toLowerCase().includes(q))
    && (!cat || p.cat===cat)
    && (st==="all" || (st==="live" && !p.hidden) || (st==="hidden" && p.hidden) || (st==="top" && p.top) || (st==="pre" && p.pre) || (st==="sale" && p.old)
        || (st==="nocost" && !p.cost) || (st==="nophoto" && !p.imgs?.length)
        || (st==="olx" && p.olx) || (st==="noolx" && !p.olx) || (st==="ig" && p.ig) || (st==="noig" && !p.ig)));
  const k = psort.key, val = (p, k) => k==="margin" ? margin(p) ?? -1e9 : p[k];
  return k ? list.sort((a,b) => (k==="name" ? a.name.localeCompare(b.name) : val(a,k)-val(b,k)) * psort.dir) : list;
}
function renderRows(){
  const cats = [...new Set(items.map(p => p.cat))], cur = $("#aCat").value;
  $("#aCat").innerHTML = `<option value="">Усі категорії</option>` + cats.map(c => `<option ${c===cur?'selected':''}>${esc(c)}</option>`).join("");
  $$("[data-sort]").forEach(b => b.dataset.dir = b.dataset.sort===psort.key ? (psort.dir>0 ? "↑" : "↓") : "");
  const list = filtered();
  $("#rows").innerHTML = list.length ? list.map(p => {
    const i = items.indexOf(p);
    return `<tr class="${p.hidden?'off':''}">
      <td><label class="rn"><input type="checkbox" data-sel="${p.id}" ${sel.has(p.id)?'checked':''} aria-label="Вибрати"><span title="Номер оголошення">${i + 1}</span></label></td>
      <td><div class="prod"><button type="button" class="th pic ${p.tone}" data-info="${p.id}" title="Картка товару">${thumb(p)}</button><div><button type="button" class="pname" data-info="${p.id}" title="Картка товару">${esc(p.name)}</button><small>${esc(p.brand)} · ${esc(p.sub || p.cat)} · ${sku(p.id)}</small>${p.sups || p.note ? `<div class="sups">${(p.sups||[]).map(x => `<button type="button" class="sup-chip" data-skucopy="${esc(x.sku)}" title="${x.sku ? "Скопіювати артикул" : ""}"><b>${esc(x.s || "Постачальник?")}</b>${x.sku ? `<span>${esc(x.sku)}</span>` : ""}</button>`).join("")}${p.note ? `<span class="sup-note" title="${esc(p.note)}">📝 ${esc(p.note.length > 60 ? p.note.slice(0, 60) + "…" : p.note)}</span>` : ""}</div>` : ""}</div></div></td>
      <td><button class="price-ed" data-price="${p.id}" title="Змінити ціну"><b>${money(p.price)}</b>${p.old?`<small><s>${money(p.old)}</s> −${Math.round((1-p.price/p.old)*100)}%</small>`:''}${p.prePrice?`<small class="pp">під замовл. ${money(p.prePrice)}</small>`:''}</button></td>
      <td>${margin(p) == null ? `<span class="mg none" title="Вкажи закупівлю в товарі">—</span>` : `<span class="mg ${margin(p) > 0 ? "" : "neg"}"><b>${money(margin(p))}</b><small>${Math.round(margin(p)/p.price*100)}% · закуп. ${money(p.cost)}</small></span>`}${marginCn(p) == null ? "" : `<span class="mg cn ${marginCn(p) > 0 ? "" : "neg"}" title="Під замовлення з Китаю: ${money(prePr(p))} − ${money(p.costCn)}"><small>Китай: <b>${money(marginCn(p))}</b> · закуп. ${money(p.costCn)}</small></span>`}</td>
      <td><div class="tags">
        <button class="tag ${p.hidden?'':'on'}" data-tog="${p.id}:hidden" title="Показати / приховати">${p.hidden?'Приховано':'На сайті'}</button>
        <button class="tag top ${p.top?'on':''}" data-tog="${p.id}:top" title="Підняти в топ">${p.top?'★ TOP':'☆ У топ'}</button>
        <button class="tag olx ${p.olx?'on':''}" data-olx="${p.id}" title="Оголошення OLX">OLX</button>
        <button class="tag ig ${p.ig?'on':''}" data-ig="${p.id}" title="Пост або сторіз в Instagram">Instagram</button>
        ${p.pre?'<span class="tag pre" title="Доставка до 14 днів">Під замовл.</span>':''}${isFresh(p)?'<span class="tag">NEW</span>':''}</div></td>
      <td><div class="order"><button data-mv="${p.id}:first" title="На самий верх" ${i?'':'disabled'}>⤒</button><button data-mv="${p.id}:-1" title="Вище" ${i?'':'disabled'}>↑</button><button data-mv="${p.id}:1" title="Нижче" ${i<items.length-1?'':'disabled'}>↓</button></div></td>
      <td><div class="rowact"><button data-ed="${p.id}">Змінити</button><button data-dup="${p.id}">Копія</button><a href="./#product-${p.id}" target="_blank" title="Подивитись на сайті">↗</a><button class="danger" data-del="${p.id}" aria-label="Видалити">✕</button></div></td>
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
  if(ids.length > 1 && !confirm(`Видалити ${ids.length} товарів?`)) return false;
  const before = items;
  items = items.filter(p => !ids.includes(p.id)); ids.forEach(id => sel.delete(id));
  saveItems(); renderRows();
  toast(ids.length > 1 ? `Видалено товарів: ${ids.length}` : "Товар видалено", () => { items = before; saveItems(); renderRows(); toast("Повернуто"); });
  return true;
}

// ---------- форма товару ----------
const F = $("#pform"); let editing = null, fphotos = [];
const BRANDS_BASE = ["Nike","Jordan","Adidas","Puma","New Balance","Reebok","Converse","Vans","Carhartt WIP","The North Face","Stüssy","Supreme","Champion","Dickies","Levi's","Tommy Hilfiger","Calvin Klein","Ralph Lauren","Lacoste","Stone Island"];
const radios = (name, list, label = v => esc(v)) => list.map(v => `<label class="opt"><input type="radio" name="${name}" value="${esc(v)}"><span>${label(v)}</span></label>`).join("");
$("#pickIcon").innerHTML = radios("icon", Object.keys(ICONS), k => svg(k) + `<em>${ICON_NAMES[k]||k}</em>`);
$("#pickCond").innerHTML = radios("cond", COND);
$("#pickSeason").innerHTML = radios("season", ["", ...SEASONS], v => v ? esc(v) : "Не вказано");
$("#pickGender").innerHTML = radios("gender", GENDERS);
$("#pickTone").innerHTML = radios("tone", TONES, t => `<i class="pic ${t}"></i><em>${{pink:"Рожевий",dark:"Чорний",light:"Світлий"}[t]}</em>`);
$("#szpick").innerHTML = Object.entries(SIZE_GROUPS).map(([g, list]) => `
  <div class="szgroup"><div class="szhead"><b>${g}</b>${list.length>1?`<button type="button" data-szall="${g}">Усі</button><button type="button" data-sznone="${g}">Очистити</button>`:''}</div>
  <div class="chips-pick sz">${list.map(s => `<label class="opt"><input type="checkbox" name="sizes" value="${s}"><span>${s}</span></label>`).join("")}</div></div>`).join("");
// підкатегорії залежать від вибраної категорії
function pickSubs(sel){
  const c = F.querySelector("[name=cat]:checked")?.value, list = CAT_TREE[c] || [];
  $("#subWrap").hidden = !list.length; $("#pickSub").innerHTML = radios("sub", list);
  if(sel) setRadio("sub", sel);
}
const pickers = () => {
  const brands = [...new Set([...items.map(x=>x.brand), ...BRANDS_BASE])].filter(Boolean).sort((a,b)=>a.localeCompare(b));
  const cats = [...new Set([...CATEGORIES, ...items.map(x=>x.cat)])].filter(Boolean);
  $("#pickBrand").innerHTML = radios("brand", brands);
  $("#pickCat").innerHTML = radios("cat", cats, c => CAT_ICON[c] ? svg(CAT_ICON[c]) + esc(c) : esc(c));
  pickSubs();
  $("#pickColor").innerHTML = radios("colors", [...Object.keys(COLORS), ...new Set(items.flatMap(pcolors).filter(isMix))], c => `<i style="background:${colorBg(c)}"></i>${esc(c)}`).replaceAll('type="radio"', 'type="checkbox"'); // кілька кольорів
};
function setRadio(name, value, otherName){
  const r = F.querySelector(`input[name="${name}"][value="${CSS.escape(value||"")}"]`);
  if(r) r.checked = true; else if(otherName) F.elements[otherName].value = value || "";
}
function formInfo(){
  const dc = +F.elements.disc.value, old = dc ? +F.elements.price.value : 0, pr = dc || +F.elements.price.value;
  const cost = +F.elements.cost.value, m = pr && cost ? pr - cost : null;
  const cn = +F.elements.costCn.value, ppr = +F.elements.prePrice.value || pr, mc = ppr && cn ? ppr - cn : null;
  $("#calc").innerHTML = [pr && old > pr ? `Знижка <b>−${Math.round((1-pr/old)*100)}%</b> · економія ${money(old-pr)}` : old && old <= pr ? `<span class="danger">Ціна зі знижкою має бути меншою за звичайну</span>` : "",
    m == null ? "" : `Маржа <b class="${m > 0 ? "" : "danger"}">${money(m)}</b> · ${Math.round(m/pr*100)}% від ціни`,
    mc == null ? "" : `Під замовлення з Китаю <b class="${mc > 0 ? "" : "danger"}">${money(mc)}</b> · ${Math.round(mc/ppr*100)}%`].filter(Boolean).join(" &nbsp;·&nbsp; ");
  $("#szCount").textContent = `вибрано ${F.querySelectorAll('[name=sizes]:checked').length}`;
}
// навігація по розділах форми з позначкою «заповнено»
const FDONE = {main: () => F.elements.name.value.trim().length > 1 && F.elements.cat.value && (F.elements.brand.value || F.elements.brandOther.value.trim()),
  photo: () => fphotos.length > 0, price: () => +F.elements.price.value > 0, size: () => F.querySelectorAll("[name=sizes]:checked").length > 0,
  color: () => !!(F.querySelector("[name=colors]:checked") || F.elements.colorOther.value.trim()), desc: () => !!F.elements.desc.value.trim()};
function fnav(){
  $("#fnav").innerHTML = [...F.querySelectorAll(".fsec[data-nav]")].map(s => { const k = s.id.slice(3), ok = FDONE[k]?.();
    return `<button type="button" data-fgo="${s.id}" class="${ok ? "ok" : ""}">${ok ? "✓ " : ""}${s.dataset.nav}</button>`; }).join("");
}
F.addEventListener("input", fnav); F.addEventListener("change", fnav);
$("#fnav").addEventListener("click", e => { const b = e.target.closest("[data-fgo]"); if(b) $("#" + b.dataset.fgo).scrollIntoView({behavior:"smooth", block:"start"}); });
$("#lookShow").onclick = () => { $("#look").hidden = false; $("#lookOff").hidden = true; };
$("#edit").addEventListener("keydown", e => { if((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s"){ e.preventDefault(); F.requestSubmit(); } });
function renderPhotos(){
  $("#phCount").textContent = fphotos.length ? `${fphotos.length} шт · перше — головне` : "";
  $("#look").hidden = fphotos.length > 0; $("#lookOff").hidden = !fphotos.length; fnav();
  $("#photos").innerHTML = fphotos.map((u,k) => `<div class="ph"><img src="${esc(u)}" alt=""><div>${k?`<button type="button" data-phl="${k}" title="Зробити головним">★</button>`:'<em>Головне</em>'}<button type="button" data-phx="${k}" title="Прибрати">✕</button></div></div>`).join("") || "<p class='hint'>Фото немає — на сайті буде іконка.</p>";
}
function openForm(p){
  editing = p?.id ?? null; F.reset(); pickers(); $("#ferr").textContent = "";
  $("#ftitle").textContent = p ? `Редагування · ${sku(p.id)}` : "Новий товар";
  $("#fdel").hidden = !p;
  const v = p || {tone:"light", icon:"tee", sizes:[]};
  for(const k of ["name","price","cost","note","material","desc","prePrice","costCn"]) F.elements[k].value = v[k] ?? "";
  if(v.old){ F.elements.price.value = v.old; F.elements.disc.value = v.price; }
  for(const k of ["top","hidden","pre"]) F.elements[k].checked = !!v[k];
  F.querySelectorAll("[name=sizes]").forEach(c => c.checked = v.sizes.includes(c.value));
  setRadio("brand", v.brand, "brandOther"); setRadio("cat", v.cat); pickSubs(v.sub); F.querySelectorAll("[name=colors]").forEach(c => c.checked = pcolors(v).includes(c.value)); F.elements.colorOther.value = pcolors(v).filter(c => !COLORS[c] && !isMix(c)).join(", ");
  F.elements.sizeOther.value = v.sizes.filter(s => !ALL_SIZES.includes(s)).join(", ");
  setRadio("icon", v.icon); setRadio("tone", v.tone); setRadio("cond", v.cond || "Нове"); setRadio("season", v.season || ""); setRadio("gender", v.gender || "Унісекс"); supRows(v.sups);
  fphotos = [...(v.imgs||[])]; renderPhotos(); formInfo();
  F._snap = JSON.stringify(readForm()); // щоб попередити, якщо закривають із незбереженими змінами
  $("#edit").showModal(); $(".dbody").scrollTop = 0;
}
function readForm(){
  const fd = new FormData(F), d = Object.fromEntries(fd);
  d.brand = d.brandOther.trim() || d.brand || ""; d.colors = [...fd.getAll("colors"), ...d.colorOther.split(",")].map(s => s.trim()).filter(Boolean); d.color = d.colors[0] || "";
  d.sizes = [...fd.getAll("sizes"), ...d.sizeOther.split(",").map(s => s.trim()).filter(Boolean)];
  for(const k of ["top","hidden","pre"]) d[k] = !!d[k];
  d.imgs = fphotos;
  d.sups = [...F.querySelectorAll(".sup-row")].map(r => ({s: r.querySelector("select").value, sku: r.querySelector("input").value.trim()})).filter(x => x.s || x.sku);
  if(+d.disc){ d.old = d.price; d.price = d.disc; } else d.old = "";
  return d;
}
// двоколірний: вибрали 2–3 кольори → з'являється позначена кнопка «Червоно-чорний»
["mixA","mixB","mixC"].forEach(id => $("#" + id).innerHTML = `<option value="">${id === "mixC" ? "+ третій" : id === "mixA" ? "Перший" : "Другий"}</option>` + SOLID.map(c => `<option>${esc(c)}</option>`).join(""));
const mixPick = () => [...new Set(["mixA","mixB","mixC"].map(id => $("#" + id).value).filter(Boolean))];
const mixShow = () => { const m = mixPick(), ok = $("#mixA").value && $("#mixB").value && m.length > 1; $("#mixAdd").disabled = !ok;
  $("#mixAdd").innerHTML = ok ? `<i style="background:${colorBg(mixName(m))}"></i>Додати «${esc(mixName(m))}»` : "Додати"; };
$("#mixBox").addEventListener("change", mixShow); mixShow();
$("#mixAdd").addEventListener("click", () => {
  const name = mixName(mixPick()), has = () => [...F.querySelectorAll("[name=colors]")].find(c => c.value === name);
  if(!has()) $("#pickColor").insertAdjacentHTML("beforeend", `<label class="opt"><input type="checkbox" name="colors" value="${esc(name)}"><span><i style="background:${colorBg(name)}"></i>${esc(name)}</span></label>`);
  has().checked = true; has().dispatchEvent(new Event("change", {bubbles:true}));
  ["mixA","mixB","mixC"].forEach(id => $("#" + id).value = ""); mixShow();
});
F.addEventListener("submit", e => {
  e.preventDefault();
  const d = readForm();
  const bad = [[!d.name.trim(), "Введи назву товару", "name"], [!d.brand, "Вибери бренд", "brand"], [!d.cat, "Вибери категорію", "cat"],
    [CAT_TREE[d.cat] && !d.sub, "Вибери підкатегорію", "sub"], [!(+d.price > 0) || +d.disc > 0 && !(+d.old > 0), "Вкажи ціну", "price"],
    [!d.color, "Вибери колір", "colors"], [!d.sizes.length, "Вибери хоча б один розмір", "sizes"],
    [!d.sizes.every(SIZE_OK), "Свій розмір: лише літери, цифри, пробіл і × . / + ( ) -", "sizeOther"],
    [d.old && +d.old <= +d.price, "Ціна зі знижкою має бути меншою за звичайну", "disc"],
    [+d.prePrice > 0 && +d.prePrice >= +d.price, "Ціна під замовлення має бути нижчою за ціну з наявності", "prePrice"]].find(c => c[0]);
  if(bad) return fail(F, $("#ferr"), bad[1], bad[2]);
  if(d.sizes.includes("ONE SIZE") && d.sizes.length > 1) d.sizes = ["ONE SIZE"];
  if(editing === null){ items.unshift(clean({...d, id:nextId(), added:Date.now()})); }
  else { const i = items.findIndex(p => p.id===editing); items[i] = clean({...d, id:editing, added:items[i].added, olx:items[i].olx, ig:items[i].ig}); } // olx та ig не в формі — без цього збереження знімало позначку
  if(saveItems()){ $("#edit").close(); renderRows(); toast(editing === null ? "Товар додано" : "Зміни збережено"); }
});
// показує, що саме не заповнено: повідомлення, прокрутка до поля і червона рамка
function fail(form, errEl, msg, name){
  errEl.textContent = msg; bump(errEl);
  const f = !name ? null : (form.elements[name]?.[0] || form.elements[name] || form.querySelector(`[name="${name}"]`));
  const box = f?.closest(".fl") || f || errEl;
  form.querySelectorAll(".bad").forEach(x => x.classList.remove("bad"));
  box.dataset.err = msg; box.classList.add("bad"); box.scrollIntoView({behavior:"smooth", block:"center"});
  if(f?.focus && f.type !== "radio" && f.type !== "checkbox") f.focus({preventScroll:true});
}
document.addEventListener("input", e => e.target.closest?.(".bad")?.classList.remove("bad"));
document.addEventListener("change", e => e.target.closest?.(".bad")?.classList.remove("bad"));
function bump(el){ el.classList.remove("shake"); void el.offsetWidth; el.classList.add("shake"); }
F.addEventListener("input", formInfo);
F.addEventListener("change", e => {
  const t = e.target;
  if(t.name==="brand") F.elements.brandOther.value = "";
  if(t.name==="cat"){ pickSubs(); if(CAT_ICON[t.value]) setRadio("icon", CAT_ICON[t.value]); }
  if(t.name==="sub") setRadio("icon", SUB_ICON[t.value] || CAT_ICON[F.elements.cat.value] || "tee");
  formInfo();
});
F.elements.brandOther.addEventListener("input", () => F.querySelectorAll("[name=brand]").forEach(r => r.checked = false));
F.addEventListener("click", e => {
  const t = e.target.closest("button"); if(!t) return;
  const g = t.dataset.szall || t.dataset.sznone;
  if(g){ F.querySelectorAll(".szgroup").forEach(box => { if(box.querySelector("b").textContent===g) box.querySelectorAll("input").forEach(c => c.checked = !!t.dataset.szall); }); formInfo(); }
});
const formDirty = () => F._snap !== JSON.stringify(readForm());
$("#fclose").onclick = $("#fcancel").onclick = () => { if(!formDirty() || confirm("Закрити без збереження змін?")) $("#edit").close(); };
$("#edit").addEventListener("cancel", e => { if(formDirty() && !confirm("Закрити без збереження змін?")) e.preventDefault(); });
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
// з базою фото йде у сховище; не вийшло (немає сховища чи інтернету) — лишається в товарі, як раніше
const toStore = async d => { if(!cloudOn || !d.startsWith("data:")) return d; try { return await CLOUD.uploadPhoto(d); } catch(e){ console.warn("Фото не завантажено в сховище", e); toast("Фото не потрапило у сховище — воно сповільнить сайт. Спробуй ще раз пізніше"); return d; } };
$("#photoFile").addEventListener("change", async e => {
  const files = [...e.target.files]; e.target.value = "";
  for(const f of files){ try { fphotos.push(await toStore(await shrink(f))); renderPhotos(); } catch { toast(`Не вдалося відкрити ${f.name}`); } }
  renderPhotos();
});
// старі товари: фото, вбудовані в товар, переносимо у сховище — сайт відкривається швидше
$("#photoMigrate").onclick = async e => {
  if(!cloudOn) return toast("Потрібна спільна база");
  const todo = items.filter(p => p.imgs?.some(u => u.startsWith("data:")));
  if(!todo.length) return toast("Усі фото вже у сховищі");
  const b = e.currentTarget; b.disabled = true; let moved = 0, failed = 0;
  for(const p of todo){
    const imgs = [];
    for(const u of p.imgs){ const n = await toStore(u); n === u && u.startsWith("data:") ? failed++ : moved++; imgs.push(n); b.textContent = `Переношу… ${moved}`; }
    p.imgs = imgs;
  }
  saveItems(); renderRows(); b.disabled = false; b.textContent = "Перенести фото у сховище";
  toast(failed ? `Перенесено ${moved}, не вдалося ${failed} — запусти update.sql у Supabase` : `Готово: ${moved} фото у сховищі, сайт стане швидшим`);
};
$("#photoUrlAdd").onclick = () => {
  const u = $("#photoUrl").value.trim();
  if(!clean({imgs:[u]}).imgs) return toast("Невірне посилання на фото");
  fphotos.push(u); $("#photoUrl").value = ""; renderPhotos();
};

// ---------- замовлення ----------
let ost = "";
const src = o => o.source || "Сайт";
// Viber і Telegram за номером клієнта (лише для повного українського номера)
const msgLinks = (phone, pick) => { let d = String(phone || "").replace(/\D/g, ""); if(/^0\d{9}$/.test(d)) d = "38" + d; if(!/^380\d{9}$/.test(d)) return "";
  const on = v => v === pick ? " pick" : " ghost", t = v => v === pick ? `Клієнт обрав ${v} для підтвердження` : `Написати в ${v}`;
  return `<a class="abtn${on("Viber")} sm" href="viber://chat?number=%2B${d}" title="${t("Viber")}">Viber</a><a class="abtn${on("Telegram")} sm" target="_blank" rel="noopener" href="https://t.me/+${d}" title="${t("Telegram")}">Telegram</a><a class="abtn${on("WhatsApp")} sm" target="_blank" rel="noopener" href="https://wa.me/${d}" title="${t("WhatsApp")}">WhatsApp</a>`; };
console.assert(msgLinks("+380 67 123 45 67").includes("number=%2B380671234567") && msgLinks("0671234567", "WhatsApp").includes('pick sm" target="_blank" rel="noopener" href="https://wa.me/380671234567"') && msgLinks("<x>") === "", "msgLinks");
// ціна із сайту приходить від покупця — підсвічуємо, якщо вона нижча, ніж зараз у каталозі
const priceOff = (o, it) => { const p = src(o) === "Сайт" && items.find(x => x.id === it.id), ok = p && (it.pre && p.prePrice ? p.prePrice : p.price); return p && it.price < ok ? ok : 0; };
const phoneKey = ph => String(ph||"").replace(/\D/g, "").slice(-9);
const orderText = o => { const c = o.customer||{}; return `Замовлення ${o.id}\n${c.name}, ${c.phone}\n${c.city}, НП ${c.branch}\n${c.pay}${c.msgr ? `, підтвердити в ${c.msgr}` : ""}\n` + (o.items||[]).map(i => `- ${i.id ? sku(i.id)+" " : ""}${i.brand} ${i.name}, ${i.size}${i.color ? ", " + i.color : ""} × ${i.qty}${i.pre ? " (під замовлення)" : ""} — ${money(i.price*i.qty)}`).join("\n") + (o.ref ? `\nЗа запрошенням @${o.ref}${o.refOff ? `, знижка −${money(o.refOff)}` : ""}` : "") + (o.refUse ? `\nЗнижка «Приведи друга» −${money(o.refUseOff || 0)}` : "") + (o.loyalOff ? `\nЗнижка на кожне ${setN("loyalN", 5)}-те замовлення −${money(o.loyalOff)}` : "") + `\nРазом: ${money(o.total)}` + (c.comment ? `\nКоментар: ${c.comment}` : "") + (o.note ? `\nНотатка: ${o.note}` : ""); };
// ---------- замовлення: таблиця + картка вибраного ----------
let oSel = null; // індекс вибраного замовлення в orders
const ago = d => { const m = Math.round((Date.now() - new Date(d)) / 60000); return m < 1 ? "щойно" : m < 60 ? `${m} хв` : m < 1440 ? `${Math.round(m/60)} год` : m < 2880 ? "вчора" : `${Math.round(m/1440)} дн`; };
const ST_CLS = ["new","conf","sent","done","cancel","refuse"];
const stPill = s => `<span class="spill s-${ST_CLS[ORDER_ST.indexOf(s)]}">${esc(s)}</span>`;
const srcPill = s => `<span class="spill src-${{OLX:"olx",Instagram:"ig",TikTok:"tt","Сайт":"site"}[s] || "other"}">${esc(s)}</span>`;
function filteredOrders(){
  const q = $("#oq").value.trim().toLowerCase(), cs = $("#oSrc").value, days = +$("#oPeriod").value;
  return orders.map((o,k) => ({o,k})).reverse().filter(({o}) =>
    (!ost || (o.status||"Нове")===ost) && (!cs || src(o)===cs) && (!days || Date.now() - new Date(o.date) < days*864e5)
    && (!q || `${o.id} ${o.customer?.name} ${o.customer?.phone} ${o.customer?.city} ${o.ttn||""} ${(o.items||[]).map(i => i.id ? sku(i.id) : "").join(" ")} ${o.note||""} ${src(o)}`.toLowerCase().includes(q)));
}
function renderOrders(){
  const cnt = s => orders.filter(o => (o.status||"Нове")===s).length;
  $("#oTabs").innerHTML = [["", "Усі", orders.length], ...ORDER_ST.map(s => [s, s, cnt(s)])].map(([v,t,n]) => `<button class="${v===ost?'on':''}" data-ofilter="${v}">${t}<b>${n}</b></button>`).join("");
  const srcs = [...new Set(orders.map(src))], cs = $("#oSrc").value;
  $("#oSrc").innerHTML = `<option value="">Усі джерела</option>` + srcs.map(x => `<option ${x===cs?'selected':''}>${esc(x)}</option>`).join("");
  const list = filteredOrders();
  if(!list.some(x => x.k===oSel)) oSel = matchMedia("(max-width:1100px)").matches ? null : list[0]?.k ?? null; // на телефоні картку відкриваємо лише по кліку
  $("#orows").innerHTML = list.length ? list.map(({o,k}) => { const c = o.customer || {}, its = o.items || [];
    return `<tr class="${k===oSel?'sel':''}" data-orow="${k}">
      <td><b>${esc(o.id)}</b></td>
      <td><div class="who"><span class="ava">${esc((c.name||"?").trim()[0]||"?").toUpperCase()}</span><div><b>${esc(c.name)}</b><small>${esc(c.phone)}${c.city ? " · " + esc(c.city) : ""}</small></div></div></td>
      <td class="oitems" title="${esc(its.map(i => `${i.name} · ${i.size} × ${i.qty}`).join("\n"))}">${esc(its[0] ? `${its[0].name} · ${its[0].size}${its[0].color ? " · " + its[0].color : ""}` : "")}${its.length > 1 ? ` <em>+${its.length-1}</em>` : ""}</td>
      <td>${srcPill(src(o))}</td><td>${stPill(o.status||"Нове")}</td><td>${refused(o) ? `<b class="danger">−${money(REFUSE)}</b>` : `<b>${money(o.total)}</b>`}</td><td class="muted">${ago(o.date)}</td></tr>`; }).join("")
    : `<tr><td colspan="7" class="empty-row">Замовлень немає</td></tr>`;
  renderPanel();
  renderStats();
}
document.addEventListener("click", async e => { const b = e.target.closest("[data-npcopy]"); if(!b) return;
  const c = orders[b.dataset.npcopy]?.customer || {};
  const txt = [c.name, c.phone, [c.city, c.branch && "відділення №" + c.branch].filter(Boolean).join(", ")].filter(Boolean).join("\n");
  try { await navigator.clipboard.writeText(txt); toast("Скопійовано — встав у накладну НП"); } catch { prompt("Скопіюй вручну:", txt); } });
function renderPanel(){
  const P = $("#opanel"), o = orders[oSel];
  document.body.classList.toggle("opanel-open", !!o);
  if(!o){ P.innerHTML = `<p class="empty-row">Вибери замовлення зліва</p>`; return; }
  const k = oSel, c = o.customer || {}, s = o.status || "Нове", i = ORDER_ST.indexOf(s);
  const mine = orders.filter(x => phoneKey(x.customer?.phone) && phoneKey(x.customer?.phone)===phoneKey(c.phone));
  const spent = mine.filter(x => !dead(x)).reduce((a,x) => a + (x.total||0), 0);
  const next = i < 3 ? ORDER_ST[i+1] : null;
  const hist = o.history?.length ? o.history : [{t:`Створено · ${src(o)}`, d:o.date}];
  P.innerHTML = `<article class="ord printing-target">
    <div class="op-head"><button class="op-x" data-oclose aria-label="Закрити">×</button><h2>№ ${esc(o.id)}</h2>${srcPill(src(o))}</div>
    <div class="op-box op-client"><span class="ava big">${esc((c.name||"?").trim()[0]||"?").toUpperCase()}</span><div><b>${esc(c.name)}</b><small>${mine.length} замовл. · ${money(spent)}${mine.length > 1 ? " · постійний" : ""}</small></div><div class="op-call"><a class="abtn ghost sm" href="tel:${esc(c.phone)}">Подзвонити</a>${msgLinks(c.phone, c.msgr)}</div></div>
    <div class="op-box"><ul class="op-items">${(o.items||[]).map(it => `<li>${!it.id ? "" : items.some(p => p.id==it.id) ? `<button class="osku" data-goprod="${it.id}" title="Показати у «Товарах»">${sku(it.id)}</button>` : `<span class="osku gone" title="Товар видалено">${sku(it.id)}</span>`}<span class="oname">${esc(fullName(it))}<small>розмір ${esc(it.size)}${it.color ? ` · ${esc(it.color)}` : ""} × ${it.qty}${it.pre ? " · під замовлення" : ""}</small>${priceOff(o, it) ? `<small class="pwarn">⚠ у каталозі ${money(priceOff(o, it))} — перевір ціну</small>` : ""}</span><b>${money(it.price*it.qty)}</b></li>`).join("")}</ul>
      ${o.ref ? `<p class="op-ref"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-3px;margin-right:4px"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/></svg>За запрошенням <b>@${esc(o.ref)}</b>${o.refOff ? ` · знижка −${money(o.refOff)}` : ""}${mine.some(x => x !== o && x.date < o.date) ? ` <span class="danger">· ⚠ цей телефон уже замовляв — знижка лише на перше замовлення</span>` : ""}</p>` : ""}
      ${o.refUse ? `<p class="op-ref">Знижка «Приведи друга» <b>−${money(o.refUseOff || refBonus())}</b> · @${esc(o.user || "")}${(() => { const x = refStats().find(r => r.login === String(o.user).toLowerCase()); return x && x.used > Math.min(1, x.earned) ? ` <span class="danger">· ⚠ акція одноразова або друг ще не має підтвердженого замовлення — перевір</span>` : ""; })()}</p>` : ""}
      ${o.loyalOff ? `<p class="op-ref">Кожне ${setN("loyalN", 5)}-те замовлення <b>−${money(o.loyalOff)}</b>${(() => { const N = setN("loyalN", 5), u = String(o.user || "").toLowerCase(), n = orders.filter(x => x !== o && String(x.user || "").toLowerCase() === u && !dead(x) && x.date < o.date).length; return u && N > 0 && (n + 1) % N === 0 ? ` · це ${n + 1}-те замовлення @${esc(u)}` : ` <span class="danger">· ⚠ це ${n + 1}-те замовлення @${esc(u)} — перевір</span>`; })()}</p>` : ""}
      <div class="op-total"><span>Разом</span><b>${refused(o) ? `<s class="muted">${money(o.total)}</s>` : money(o.total)}</b></div>${refused(o) ? `<div class="op-total danger"><span>Відмова, доставка</span><b>−${money(REFUSE)}</b></div>` : ""}${(o.items||[]).some(it => it.pre) ? `<p class="muted pre-dep">Передоплата 50% за товари під замовлення: <b>${money(Math.round((o.items||[]).filter(it => it.pre).reduce((a, it) => a + it.price*it.qty, 0) / 2))}</b></p>` : ""}${src(o) === "Сайт" && o.total !== (o.items||[]).reduce((a, it) => a + it.price*it.qty, 0) ? `<p class="pwarn">⚠ Сума не збігається з товарами — замовлення могли підробити</p>` : ""}</div>
    <div class="op-box"><b class="op-h">Доставка<button class="abtn ghost sm" data-npcopy="${k}" title="Ім'я, телефон, місто й відділення — для накладної">Копіювати для НП</button></b><p class="muted">${esc(c.phone)} · ${esc(c.city||"—")}${c.branch ? `, НП ${esc(c.branch)}` : ""} · ${esc(c.pay||"")}${c.msgr ? ` · підтвердити в <b>${esc(c.msgr)}</b>` : ""}</p>${c.comment ? `<p class="muted">«${esc(c.comment)}»</p>` : ""}
      <form class="ttn" data-ttn="${k}"><input name="ttn" inputmode="numeric" placeholder="Номер ТТН" value="${esc(o.ttn||"")}"><button class="abtn sm" type="submit">Зберегти</button></form>
      ${o.ttn ? `<a class="track" href="https://novaposhta.ua/tracking/?cargo_number=${encodeURIComponent(o.ttn)}" target="_blank" rel="noopener">Відстежити посилку ↗</a>` : ""}</div>
    ${o.ed ? `<div class="op-box"><b class="op-h">EasyDrop № ${esc(o.ed.id)}</b><p class="muted">${esc([o.ed.name, o.ed.mark].filter(Boolean).join(" · "))}</p><p class="muted">Дроп-ціна <b>${money(o.ed.drop)}</b> · твій дохід <b>${money(o.ed.profit)}</b></p></div>` : ""}
    <div class="op-box"><b>Нотатка</b><textarea class="onote" data-onote="${k}" rows="2" placeholder="Домовились, передзвонити після 18:00…">${esc(o.note||"")}</textarea></div>
    <div class="op-box"><b>Історія</b><ol class="tl">${hist.map(h => `<li><i></i>${esc(h.t)}<small>${new Date(h.d).toLocaleString("uk-UA",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}</small></li>`).join("")}${ORDER_ST.slice(i+1, 4).map(x => dead(o) ? "" : `<li class="todo"><i></i>${x}</li>`).join("")}</ol></div>
    <div class="op-act">${next ? `<button class="abtn" data-onext="${k}">${{"Підтверджено":"Підтвердити","Відправлено":"Відправлено","Виконано":"Виконано"}[next]} →</button>` : ""}
      <select data-ost="${k}" aria-label="Статус">${ORDER_ST.map(x => `<option ${x===s?'selected':''}>${x}</option>`).join("")}</select>
      <button class="abtn ghost sm" data-oprint="${k}">Друк</button><button class="abtn ghost sm" data-ocopy="${k}">Копія</button><button class="abtn ghost sm danger" data-odel="${k}">Видалити</button></div>
  </article>`;
}
function setStatus(k, s){
  const o = orders[k]; if((o.status||"Нове")===s) return;
  o.status = s; (o.history ||= [{t:`Створено · ${src(o)}`, d:o.date}]).push({t:s, d:new Date().toISOString()});
  saveOrders(); renderOrders(); toast(`Статус: ${s}`);
}
// Excel відкриває CSV з крапкою з комою і BOM
$("#oExport").onclick = () => {
  const rows = [["№","Дата","Джерело","Статус","Клієнт","Телефон","Місто","НП","Оплата","Месенджер","Товари","Сума","Збиток","ТТН","Нотатка"],
    ...filteredOrders().map(({o}) => { const c = o.customer||{}; return [o.id, new Date(o.date).toLocaleString("uk-UA"), src(o), o.status||"Нове", c.name, c.phone, c.city, c.branch, c.pay, c.msgr,
      (o.items||[]).map(i => `${fullName(i)} ${i.size}${i.color ? " " + i.color : ""} ×${i.qty}`).join(", "), o.total, refused(o) ? -REFUSE : "", o.ttn||"", o.note||""]; })];
  download(`r2man-orders-${new Date().toISOString().slice(0,10)}.csv`, "\ufeff" + rows.map(r => r.map(v => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";")).join("\r\n"), "text/csv");
};

// ---------- експорт / імпорт ----------
function download(name, text, type){
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], {type})); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
$("#export").onclick = () => {
  download("products.js", "// Товари магазину. Згенеровано в адмінці R2MAN " + new Date().toLocaleString("uk-UA") + "\nwindow.R2_SETTINGS = " + JSON.stringify(settings, null, 1) + ";\nwindow.R2_PRODUCTS = " + JSON.stringify(items.map(p => { p = {...p}; R2_PRIVATE.forEach(k => delete p[k]); return p; }), null, 1) + ";\n", "text/javascript");
  toast("Заміни цим файлом assets/products.js");
};
$("#backup").onclick = () => download(`r2man-backup-${new Date().toISOString().slice(0,10)}.json`, JSON.stringify({app:"R2MAN", exported:new Date().toISOString(), products:items, orders, settings, suppliers, chat:chatMsgs, customers:accounts}, null, 1), "application/json");
$("#import").addEventListener("change", async e => {
  const f = e.target.files[0]; e.target.value = ""; if(!f) return;
  try {
    const d = JSON.parse(await f.text()), list = Array.isArray(d) ? d : d.products;
    if(!Array.isArray(list)) throw 0;
    if(!confirm(`Замінити товари (${items.length}) на товари з файлу (${list.length})?`)) return;
    items = list.map(clean);
    if(Array.isArray(d.orders) && confirm("У файлі є замовлення. Замінити й їх?")){ orders = d.orders.map(cleanOrder); saveOrders(); }
    if(d.settings && typeof d.settings==="object"){ settings = cleanSettings(d.settings); store("r2man_settings", settings); }
    if(Array.isArray(d.suppliers)){ suppliers = cleanSup(d.suppliers); store("r2man_suppliers", suppliers); }
    saveItems(); renderRows(); renderOrders(); toast("Імпортовано");
  } catch { toast("Це не схоже на файл резервної копії R2MAN"); }
});
// ---------- імпорт з MyDrop і EasyDrop: XML/YML-вивантаження (формат як для Prom/Rozetka) ----------
// варіанти одного товару (group_id) зливаються в один: розміри, кольори й фото разом
const DROP_KEYS = [...Object.entries(CAT_TREE).flatMap(([c, subs]) => subs.map(s => [/[\s-]/.test(s) ? s.toLowerCase() : s.toLowerCase().slice(0, 6), c, s])), // фраза з кількох слів — лише цілком
  ["кросів",  "Взуття", "Кросівки"], ["снікер", "Взуття", "Кросівки"], ["ugg", "Взуття", "Уггі"], ["кофт", "Худі та світшоти", "Кофти"],
  ["лонгсл", "Футболки та поло", "Лонгсліви"], ["футбол", "Футболки та поло", "Футболки"], ["майк", "Футболки та поло", "Майки"],
  ["пухов", "Верхній одяг", "Пуховики"], ["куртк", "Верхній одяг", "Куртки"], ["жилет", "Верхній одяг", "Жилетки"],
  ["шкарпет", "Білизна та шкарпетки", "Шкарпетки"], ["носк", "Білизна та шкарпетки", "Шкарпетки"], ["термо", "Білизна та шкарпетки", "Термобілизна"],
  ["шапк", "Головні убори", "Шапки"], ["кепк", "Головні убори", "Кепки"], ["бейсбол", "Головні убори", "Кепки"]]
  .sort((a, b) => b[0].length - a[0].length); // довші збіги важливіші («зіп-худі» раніше за «худі»)
function mydropParse(xml, markup = 0, known = new Set(), who = "MyDrop"){
  const doc = new DOMParser().parseFromString(xml, "text/xml");
  if(doc.querySelector("parsererror") || !doc.querySelector("offer")) throw new Error("not a feed");
  const txt = (el, sel) => el.querySelector(sel)?.textContent.trim() || "";
  const plain = h => new DOMParser().parseFromString(h.replace(/<\/(p|li|div|h\d)>|<br\s*\/?>/gi, "$&\n"), "text/html").body.textContent.replace(/\s+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  const cats = Object.fromEntries([...doc.querySelectorAll("category")].map(c => [c.getAttribute("id"), c.textContent.trim()]));
  const groups = new Map();
  for(const o of doc.querySelectorAll("offer")){
    const key = o.getAttribute("group_id") || txt(o, "vendorCode") || txt(o, "name") || o.getAttribute("id");
    const param = re => [...o.querySelectorAll("param")].filter(x => re.test(x.getAttribute("name") || "")).map(x => x.textContent.trim()).filter(Boolean);
    const g = groups.get(key) || {key, name: txt(o, "name") || txt(o, "model"), brand: txt(o, "vendor"), price: +txt(o, "price") || 0, old: +(txt(o, "oldprice") || txt(o, "price_old")) || 0,
      cat: cats[txt(o, "categoryId")] || "", desc: txt(o, "description"), sku: txt(o, "vendorCode") || key, sizes: [], colors: [], imgs: [], material: param(/склад|матеріал|состав|материал/i)[0] || "",
      gender: param(/стать|пол\b|гендер/i)[0] || "", avail: false};
    g.price = g.price && +txt(o, "price") ? Math.min(g.price, +txt(o, "price")) : g.price || +txt(o, "price") || 0;
    const has = o.getAttribute("available") !== "false", sz = param(/розмір|размер|size/i); g.avail ||= has;
    g.sizes.push(...sz); if(has) (g.live ||= []).push(...sz); // live — розміри, які зараз є g.colors.push(...param(/колір|цвет|color/i));
    g.imgs.push(...[...o.querySelectorAll("picture")].map(x => x.textContent.trim()));
    groups.set(key, g);
  }
  const uniq = a => [...new Set(a)];
  let id = nextId(), skipped = 0;
  const list = [], info = new Map(); // info: id → {avail, sized} для оновлення товарів, які вже є
  for(const g of groups.values()){
    if(known.has(g.sku)){ skipped++; continue; }
    const hay = `${g.cat} ${g.name}`.toLowerCase(), m = DROP_KEYS.find(([k]) => hay.includes(k));
    const price = markup > 0 ? Math.round(g.price * (1 + markup / 100) / 10) * 10 : g.price;
    const gen = `${g.gender} ${hay}`.toLowerCase();
    list.push(clean({id: id++, name: g.name.replace(new RegExp(`\\s*${g.brand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*`, "i"), " ").trim() || g.name, brand: g.brand,
      price, old: g.old > g.price ? Math.round(g.old * price / g.price) : 0, cost: markup > 0 ? g.price : 0,
      cat: m?.[1] || "", sub: m?.[2] || "", icon: SUB_ICON[m?.[2]] || CAT_ICON[m?.[1]] || "tee",
      sizes: uniq((g.live?.length ? g.live : g.sizes).flatMap(s => s.split(/[,;]/)).map(s => s.trim()).filter(Boolean)), colors: uniq(g.colors.map(c => c[0].toUpperCase() + c.slice(1).toLowerCase())),
      imgs: uniq(g.imgs).slice(0, 12), desc: plain(g.desc), material: g.material,
      gender: /жін|жен|дівч/.test(gen) ? "Жіноче" : /чол|муж|хлоп/.test(gen) ? "Чоловіче" : "Унісекс", season: /зим|утепл|пухов/.test(hay) ? "Зима" : "",
      sups: [{s: who, sku: g.sku}], note: g.avail ? "" : `У ${who}: немає в наявності`, hidden: true, added: Date.now()}));
    info.set(id - 1, {avail: g.avail, sized: !!g.live?.length});
  }
  return {list, skipped, total: groups.size, info};
}
$("#mydrop").addEventListener("change", async e => {
  const f = e.target.files[0]; e.target.value = ""; if(!f) return;
  const m = prompt("Націнка, % (0 — ціна як у файлі MyDrop; інакше ціна з файлу стане собівартістю)", "0");
  if(m === null) return;
  let r;
  try { r = mydropParse(await f.text(), Math.max(0, +m || 0), new Set(items.flatMap(p => (p.sups || []).filter(x => x.s === "MyDrop").map(x => x.sku)))); }
  catch { return toast("Це не схоже на XML-вивантаження товарів"); }
  if(!r.list.length) return toast(r.skipped ? `Усі ${r.skipped} товарів уже є в CRM` : "У файлі немає товарів");
  if(!confirm(`Знайдено ${r.total} товарів${r.skipped ? `, ${r.skipped} уже є в CRM` : ""}.\nДодати ${r.list.length} як приховані? Переглянь категорію, ціну й фото — і зніми «Приховати», щоб вони з'явились на сайті.`)) return;
  items.push(...r.list); saveItems();
  $("#aStatus").value = "hidden"; renderRows(); // одразу показуємо нові приховані
  toast(`Додано ${r.list.length} товарів з MyDrop (приховані)${r.list.some(p => !p.cat) ? " · у деяких вибери категорію" : ""}`);
});
$("#resetAll").onclick = () => {
  if(!confirm("Скасувати всі зміни в товарах і повернутись до assets/products.js?")) return;
  localStorage.removeItem("r2man_products"); items = window.R2_PRODUCTS.map(clean); sel.clear(); renderRows(); toast("Повернуто товари з файлу");
};

// ---------- події ----------
document.addEventListener("click", e => {
  const t = e.target.closest("button"); if(!t) return;
  const d = t.dataset, [id, arg] = (d.st||d.tog||d.mv||"").split(":");
  if(d.view){ if(d.view === "products" && t.closest(".anav, .mbar") && $("#aStatus").value === "olx") $("#aStatus").value = "all"; show(d.view); } // «Товари» в меню скидає фільтр, який поставила кнопка OLX
  else if(d.go==="migrate") $("#photoMigrate").click();
  else if(d.go){ const [v, f] = d.go.split(":"); if(v==="orders") ost = f; else { $("#aStatus").value = f; $("#aCat").value = ""; $("#aq").value = ""; } show(v); }
  else if(d.sort){ psort = {key:d.sort, dir: psort.key===d.sort ? -psort.dir : 1}; renderRows(); }
  else if(d.price) editPrice(t, +d.price);
  else if(d.ofilter !== undefined){ ost = d.ofilter; renderOrders(); }
  else if(d.oprint){ // друкується тільки це замовлення (див. @media print в admin.css)
    const el = t.closest(".ord"); el.classList.add("printing"); document.body.classList.add("print-one");
    print(); el.classList.remove("printing"); document.body.classList.remove("print-one");
  }
  else if(d.ocopy){ const txt = orderText(orders[+d.ocopy]); (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast("Замовлення скопійовано"), () => prompt("Скопіюй:", txt)); }
  else if(d.tog) update(+id, p => p[arg] ? delete p[arg] : p[arg] = true,
    arg==="top" ? "Топ оновлено" : "Видимість змінено");
  else if(d.mv) move(+id, arg);
  else if(d.ed){ $("#infoDlg").close(); openForm(items.find(p => p.id==d.ed)); }
  else if(d.info) openInfo(items.find(p => p.id==d.info));
  else if(d.goprod){ // артикул у замовленні → вкладка «Товари», прокрутка й підсвітка рядка
    $("#aq").value = ""; $("#aCat").value = ""; $("#aStatus").value = $("#aStatus").options[0].value; show("products"); renderRows();
    const tr = $(`#rows [data-ed="${CSS.escape(d.goprod)}"]`)?.closest("tr"); if(!tr) return toast("Товар не знайдено");
    tr.scrollIntoView({behavior:"smooth", block:"center"}); tr.classList.remove("flash"); void tr.offsetWidth; tr.classList.add("flash"); }
  else if(d.dup){ const p = items.find(x => x.id==d.dup), i = items.indexOf(p);
    items.splice(i+1, 0, clean({...p, id:nextId(), name:p.name+" (копія)", hidden:true, top:false, ig:false}));
    saveItems(); renderRows(); toast("Копію створено (прихована)"); }
  else if(d.del) remove([+d.del]);
  else if(d.bulk){
    const ids = [...sel];
    if(d.bulk==="del") return remove(ids);
    if(d.bulk==="clear"){ sel.clear(); return renderRows(); }
    items.forEach(p => { if(!sel.has(p.id)) return;
      if(d.bulk==="show") delete p.hidden; if(d.bulk==="hide") p.hidden = true;
      if(d.bulk==="top") p.top = true; if(d.bulk==="untop") delete p.top; if(d.bulk==="desc") p.desc = genDesc(p); });
    if(saveItems()){ renderRows(); toast(`Оновлено товарів: ${ids.length}`); }
  }
  else if(d.phx){ fphotos.splice(+d.phx,1); renderPhotos(); }
  else if(d.phl){ fphotos.unshift(...fphotos.splice(+d.phl,1)); renderPhotos(); }
  else if(d.odel){ if(confirm("Видалити замовлення?")){ orders.splice(+d.odel,1); oSel = null; saveOrders(); renderOrders(); } }
  else if(t.id==="addNew") openForm(null);
  else if(d.olx) openOlx(+d.olx);
  else if(d.ig) openIg(+d.ig);
  else if(d.igph) pickIg(+d.igph);
  else if(d.onext) setStatus(+d.onext, ORDER_ST[ORDER_ST.indexOf(orders[+d.onext].status||"Нове") + 1]);
  else if(d.oclose !== undefined){ oSel = null; renderOrders(); }
  else if(d.skucopy){ navigator.clipboard?.writeText(d.skucopy).then(() => toast(`Артикул ${d.skucopy} скопійовано`), () => prompt("Скопіюй:", d.skucopy)); }
  else if(d.olxcopy){ const v = $("#olxForm").elements[d.olxcopy].value; navigator.clipboard?.writeText(v).then(() => toast("Скопійовано"), () => prompt("Скопіюй:", v)); }
  else if(d.close !== undefined) t.closest("dialog").close();
  else if(d.client){ $("#oq").value = d.client; ost = ""; $("#oSrc").value = ""; show("orders"); }
  else if(d.oix){ t.closest(".oi").remove(); oiTotal(); }
  else if(t.id==="newOrd") openOrd();
  else if(t.id==="oiAdd") addOi();
});
// клік по рядку таблиці — відкрити картку
document.addEventListener("click", e => { const r = e.target.closest("[data-orow]"); if(r && !e.target.closest("button, a")){ oSel = +r.dataset.orow; renderOrders(); } });
document.addEventListener("submit", e => { const f = e.target.closest("[data-ttn]"); if(!f) return; e.preventDefault();
  const o = orders[+f.dataset.ttn], v = f.ttn.value.replace(/\s/g, "");
  if(v && !/^\d{10,20}$/.test(v)) return toast("ТТН — це 10–20 цифр");
  if(v !== (o.ttn||"")){ o.ttn = v; (o.history ||= [{t:`Створено · ${src(o)}`, d:o.date}]).push({t: v ? `ТТН ${v}` : "ТТН видалено", d:new Date().toISOString()});
    if(v && (o.status||"Нове") !== "Відправлено" && ORDER_ST.indexOf(o.status||"Нове") < 2) o.status = "Відправлено", o.history.push({t:"Відправлено", d:new Date().toISOString()});
    saveOrders(); renderOrders(); toast(v ? "ТТН збережено, статус — Відправлено" : "ТТН видалено"); } });
document.addEventListener("change", e => {
  const t = e.target, d = t.dataset;
  if(d.sel){ t.checked ? sel.add(+d.sel) : sel.delete(+d.sel); renderRows(); }
  else if(t.id==="checkAll"){ filtered().forEach(p => t.checked ? sel.add(p.id) : sel.delete(p.id)); renderRows(); }
  else if(t.id==="aStatus"){ renderRows(); navHi("products"); }
  else if(t.id==="aCat") renderRows();
  else if(d.onote !== undefined){ orders[+d.onote].note = t.value.trim().slice(0, 1000); saveOrders(); toast("Нотатку збережено"); }
  else if(t.id==="oSrc") renderOrders();
  else if(d.ost) setStatus(+d.ost, t.value);
  else if(t.id==="oPeriod") renderOrders();
});
$("#aq").addEventListener("input", renderRows);
$("#oq").addEventListener("input", renderOrders);
$("#cq").addEventListener("input", renderClients);
// якщо в іншій вкладці оформили замовлення — оновлюємо
addEventListener("storage", e => { if(e.key==="r2man_orders"){ orders = JSON.parse(e.newValue||"[]").map(cleanOrder); renderOrders(); } });

// ---------- клієнти (збираються із замовлень за номером телефону) ----------
let accounts = []; // акаунти покупців із сайту (лише зі спільною базою)
// блокування / видалення акаунта (сайт розлогінить людину при наступному відкритті)
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-accblock], [data-accdel]"); if(!b) return;
  const login = b.dataset.accblock || b.dataset.accdel, block = !!b.dataset.b;
  if(b.dataset.accdel && !confirm(`Видалити акаунт @${login} з бази?\nЛюдина вийде з акаунта на сайті й не зможе в нього увійти. Замовлення залишаться.`)) return;
  b.disabled = true;
  try {
    if(b.dataset.accdel){ await CLOUD.customerDelete(login); accounts = accounts.filter(a => a.login !== login); toast(`Акаунт @${login} видалено`); }
    else { await CLOUD.customerBlock(login, block); accounts.find(a => a.login === login).blocked = block; toast(block ? `@${login} заблоковано` : `@${login} розблоковано`); }
    renderClients();
  } catch(err){ console.warn(err); b.disabled = false; toast("Не вийшло — запусти оновлений update.sql у Supabase"); }
});
async function loadAccounts(){ try { accounts = await CLOUD.customers(); if(!$("#vClients").hidden) renderClients(); } catch(e){ console.warn("Акаунти недоступні — запусти оновлений supabase.sql", e); } }
function renderClients(){
  renderRefs();
  const map = {};
  orders.forEach(o => { const c = o.customer||{}, k = phoneKey(c.phone) || c.name; if(!k) return;
    const x = map[k] ||= {name:c.name, phone:c.phone, city:c.city, n:0, sum:0, last:o.date, srcs:new Set(), users:new Set()};
    x.n++; if(!dead(o)) x.sum += o.total||0; x.srcs.add(src(o)); if(o.user) x.users.add(String(o.user).toLowerCase());
    if(o.date >= x.last){ x.last = o.date; x.name = c.name || x.name; x.city = c.city || x.city; } });
  for(const a of accounts){ const d = a.data || {}, own = map[phoneKey(d.phone)];
    // самого номера мало: хтось міг вказати чужий телефон — потрібне ще те саме ім'я або замовлення з цього акаунта
    const k = own && !own.login && (sameName(own.name, d.name) || own.users?.has(a.login.toLowerCase())) ? phoneKey(d.phone) : "@" + a.login;
    const x = map[k] ||= {name:d.name, phone:d.phone, city:d.city, n:0, sum:0, last:a.created_at, srcs:new Set()};
    x.login = a.login; x.blocked = a.blocked; x.name ||= d.name; x.city ||= d.city; }
  const q = $("#cq").value.trim().toLowerCase();
  const list = Object.values(map).filter(x => !q || `${x.name} ${x.phone} ${x.city} ${x.login||""}`.toLowerCase().includes(q)).sort((a,b) => b.sum - a.sum || String(b.last).localeCompare(String(a.last)));
  $("#cSum").textContent = `${list.length} · з акаунтом ${list.filter(x => x.login).length}`;
  $("#crows").innerHTML = list.length ? list.map(x => `<tr>
    <td><div class="prod"><span class="ava">${esc((x.name||"?").trim()[0]||"?").toUpperCase()}</span><div><b>${esc(x.name)}${x.login ? ` <span class="tag acc-tag" title="Зареєстрований на сайті">@${esc(x.login)}</span>${x.blocked ? ` <span class="tag blk">заблоковано</span>` : ""}` : ""}</b><small>${x.phone ? `<a href="tel:${esc(x.phone)}">${esc(x.phone)}</a>` : "телефон не вказано"}</small></div></div></td>
    <td>${esc(x.city||"—")}</td><td><b>${x.n}</b>${x.n>1?' <span class="tag on">постійний</span>':''}</td><td><b>${money(x.sum)}</b></td>
    <td>${new Date(x.last).toLocaleDateString("uk-UA")}</td><td><div class="tags">${[...x.srcs].map(s => `<span class="tag">${esc(s)}</span>`).join("")}</div></td>
    <td><div class="c-act">${x.n ? `<button class="abtn ghost sm" data-client="${esc(phoneKey(x.phone) || x.name)}">Замовлення →</button>` : `<span class="mut">ще не купував</span>`}
      ${x.login ? `${x.blocked ? `<button class="abtn ghost sm" data-accblock="${esc(x.login)}" data-b="">Розблокувати</button>` : ""}<button class="abtn ghost sm danger" data-accdel="${esc(x.login)}" aria-label="Видалити акаунт">Видалити</button>` : ""}</div></td></tr>`).join("")
    : `<tr><td colspan="7" class="empty-row">Клієнтів ще немає — вони з'являться після реєстрації на сайті або першого замовлення</td></tr>`;
}

// ---------- OLX (без сервера: готуємо текст, людина публікує сама) ----------
let olxId = null;
// розміри: цифрові підряд — «37-41», інакше списком «S, M, L»
const olxSizes = l => { const n = l.map(Number);
  if(l.length > 1 && n.every(Number.isInteger) && n.every((v,i) => !i || v === n[i-1] + 1)) return `${n[0]}-${n.at(-1)}`;
  return l.join(", "); };
// заголовок: «Кросівки Salomon XT-6 Gore-Tex»
function olxHead(p){
  const sub = (p.sub || "").trim(), name = p.name.trim(), low = s => s.toLowerCase(), lc1 = s => s.charAt(0).toLowerCase() + s.slice(1);
  // назва вже починається з типу («Пуховик Nuptse» при підкатегорії «Пуховики») — тип беремо з назви
  const first = name.split(/\s+/)[0], own = sub && low(first).slice(0, 4) === low(sub).slice(0, 4);
  const type = own ? first : sub, rest = own ? name.slice(first.length).trim() : name;
  const brand = p.brand && !low(rest).includes(low(p.brand)) ? p.brand + " " : "";
  return `${type ? type + " " : ""}${brand}${rest}`.trim();
}
// один текст для OLX та Instagram: опис товару, розміри в наявності, колір, матеріал, ціна; різниться лише кінцівка
function adText(p, end){
  const lc1 = s => s.charAt(0).toLowerCase() + s.slice(1), sizes = (p.sizes || []).filter(s => s && s !== "ONE SIZE"), head = olxHead(p);
  const desc = (p.desc || "").trim(), low = desc.toLowerCase(), mat = (p.material || "").trim();
  return [
    !low.split("\n")[0].includes(p.name.trim().toLowerCase()) && head, // назву додаємо, лише якщо опис з неї не починається
    desc, "",
    sizes.length && `${sizes.length > 1 ? "Розміри" : "Розмір"} в наявності: ${olxSizes(sizes)}`,
    p.color && `Колір: ${pcolors(p).map(c => lc1(c.trim())).join(", ")}`,
    !!mat && !low.includes(mat.toLowerCase()) && `Матеріал: ${lc1(mat)}`,
    `Ціна: ${money(p.price)}${p.old ? ` (було ${money(p.old)})` : ""}`,
    p.pre && "Під замовлення, доставка до 14 днів",
    "", end,
  ].filter(x => typeof x === "string").join("\n").replace(/\n{3,}/g, "\n\n");
}
const olxDesc = p => adText(p, "Для замовлення та з питаннями пишіть в особисті повідомлення.");
const igCaption = p => adText(p, "Для замовлення звертайтесь в дірект. Більше асортименту можете переглянути на сайті r2man.store");
console.assert(olxDesc({sub:"Кросівки", brand:"Salomon", name:"XT-6 Gore-Tex", sizes:["37","38","39"], material:"Текстиль", color:"Коричневий", price:900})
  === "Кросівки Salomon XT-6 Gore-Tex\n\nРозміри в наявності: 37-39\nКолір: коричневий\nМатеріал: текстиль\nЦіна: 900\u00a0₴\n\nДля замовлення та з питаннями пишіть в особисті повідомлення.", "olxDesc");
console.assert(igCaption({sub:"Шапки", brand:"Nike", name:"Шапка ACG", desc:"Шапка ACG. Тепла.\nМатеріал: Акрил.", sizes:["ONE SIZE"], material:"Акрил", color:"Чорний", price:699})
  === "Шапка ACG. Тепла.\nМатеріал: Акрил.\n\nКолір: чорний\nЦіна: 699\u00a0₴\n\nДля замовлення звертайтесь в дірект. Більше асортименту можете переглянути на сайті r2man.store", "igCaption");
console.assert(olxSizes(["38","40","41"]) === "38, 40, 41" && olxSizes(["42"]) === "42", "olxSizes");
// опис товару з назви й категорій: кнопка «Згенерувати» у формі товару (без ШІ — шаблони й ключові слова з назви)
const DESC_TECH = [ // [ключове слово в назві, речення, 1 = лише для взуття]
  [/gore-?tex|\bgtx\b/i, "Мембрана Gore-Tex не пропускає воду й вітер і при цьому дихає."],
  [/\bgel\b|gel-/i, "Технологія GEL у підошві м'яко гасить удари — комфортно навіть після цілого дня на ногах.", 1],
  [/air max/i, "Видима капсула Air Max в підошві дає легку амортизацію на кожному кроці.", 1],
  [/air force|\baf1\b/i, "Культовий силует Air Force 1 — база, яка пасує майже до всього.", 1],
  [/\bdunk\b/i, "Dunk — класичний баскетбольний силует, який давно став стрітвір-іконою.", 1],
  [/jordan/i, "Силует Jordan — легенда баскетболу й вуличної моди.", 1],
  [/boost/i, "Підошва Boost пружинить і повертає енергію з кожним кроком.", 1],
  [/samba|gazelle|campus|spezial/i, "Низький ретро-силует із замшевими вставками — вічна класика.", 1],
  [/new balance|\b(9060|2002r|530|550|990|1906r?)\b/i, "Підошва з амортизацією ABZORB/ENCAP тримає стопу й робить крок м'якшим.", 1],
  [/salomon|xt-?\d|trail/i, "Цупкий протектор і надійна фіксація — однаково впевнено в місті й на бездоріжжі.", 1],
  [/термо|утепл|thermo|winter|зимов/i, "Утеплена модель — тепло навіть у холодні дні."],
  [/nuptse|пуховик|\bdown\b/i, "Пуховий утеплювач легкий і добре тримає тепло."],
  [/fleece|фліс/i, "М'який фліс приємний до тіла й добре зберігає тепло."],
  [/oversize|оверсайз/i, "Вільний оверсайз-крій — сучасний і зручний."],
];
const DESC_WEAR = {"Взуття":"Легко поєднуються з джинсами, карго чи спортивними штанами.", "Худі та світшоти":"Пасує до джинсів, карго й спортивних штанів — на кожен день.",
  "Верхній одяг":"Пасує і до спортивного, і до повсякденного образу.", "Штани":"Поєднуйте з худі, футболками й кросівками.", "Шорти":"Ідеально на тепле літо з футболкою й кедами.",
  "Футболки та поло":"Основа гардеробу — і під сорочку, і окремо."};
function genDesc(d){
  const name = `${d.brand || ""} ${d.name || ""}`;
  const who = {"Чоловіче":"Чоловіча модель.", "Жіноче":"Жіноча модель.", "Унісекс":"Модель унісекс — підійде і йому, і їй."}[d.gender] || "";
  const tech = DESC_TECH.filter(([re, , shoe]) => re.test(name) && (!shoe || d.cat === "Взуття")).map(t => t[1]).slice(0, 3);
  return [
    `${olxHead(d)}${d.cond === "Вживане" ? " (вживані, в хорошому стані)" : ""}. ${who}`.trim(),
    ...tech,
    DESC_WEAR[d.cat] || "Легко поєднується з базовим гардеробом.",
    [{"Зима":"Ідеальний вибір на зиму.", "Літо":"Ідеальний вибір на літо.", "Демісезон":"Ідеальний вибір на весну та осінь.", "Всесезон":"Підходить, щоб носити круглий рік."}[d.season], d.material && `Матеріал: ${d.material.trim().replace(/\.$/, "")}.`].filter(Boolean).join(" "),
  ].filter(Boolean).join("\n");
}
console.assert(genDesc({name:"Asics Gel-NYC Cream Putty", brand:"Asics", cat:"Взуття", sub:"Кросівки", gender:"Унісекс", color:"Кремовий", season:"Демісезон", sizes:["40","41","42"]})
  === "Кросівки Asics Gel-NYC Cream Putty. Модель унісекс — підійде і йому, і їй.\nТехнологія GEL у підошві м'яко гасить удари — комфортно навіть після цілого дня на ногах.\nЛегко поєднуються з джинсами, карго чи спортивними штанами.\nІдеальний вибір на весну та осінь.", "genDesc");
// описи для всіх товарів одним натиском: спершу питаємо, чи чіпати вже написані
$("#genAll").onclick = () => {
  const has = items.filter(p => (p.desc || "").trim()).length;
  const all = !has || confirm(`У ${has} з ${items.length} товарів уже є опис.\n\nOK — згенерувати заново для ВСІХ товарів.\nСкасувати — лише для товарів без опису.`);
  const list = items.filter(p => all || !(p.desc || "").trim());
  if(!list.length) return toast("Усі товари вже мають опис");
  list.forEach(p => p.desc = genDesc(p));
  if(saveItems()){ renderRows(); toast(`Опис згенеровано для ${list.length} ${list.length % 10 === 1 && list.length % 100 !== 11 ? "товару" : "товарів"}`); }
};
$("#genDesc").onclick = () => {
  const d = readForm();
  if(!d.name.trim()) return fail(F, $("#ferr"), "Спершу введи назву товару", "name");
  if(F.elements.desc.value.trim() && !confirm("Замінити поточний опис згенерованим?")) return;
  F.elements.desc.value = genDesc(d); F.elements.desc.dispatchEvent(new Event("input", {bubbles:true})); toast("Опис згенеровано — перевір і за потреби підправ");
};
function openOlx(id){
  const p = items.find(x => x.id===id), f = $("#olxForm"); olxId = id;
  $("#olxTitle").textContent = `OLX · ${sku(id)}`;
  f.title.value = olxHead(p).slice(0, 70); // «Кросівки Nike …» — OLX дозволяє до 70 символів
  f.desc.value = olxDesc(p); f.url.value = typeof p.olx==="string" ? p.olx : "";
  f.size.innerHTML = p.sizes.map(s => `<option>${esc(s)}</option>`).join("");
  $("#olxLen").textContent = `${f.title.value.length}/70`; $("#olxOff").hidden = !p.olx; $("#olxPhotos").hidden = !p.imgs?.length;
  const ext = document.documentElement.dataset.r2olx; // ставить розширення r2man/olx-extension
  $("#olxHint").innerHTML = ext ? "Натисни «Заповнити на OLX» — відкриється OLX і форма заповниться сама. Категорію й стан обереш там. Після публікації встав сюди посилання."
    : "Щоб OLX заповнювався сам, встанови розширення з папки <code>r2man/olx-extension</code> (інструкція в «ЯК ВСТАНОВИТИ.txt»). Без нього: скопіюй текст і встав на OLX вручну.";
  $("#olxDlg").showModal();
}
$("#olxForm").title.addEventListener("input", e => $("#olxLen").textContent = `${e.target.value.length}/70`);
$("#olxForm").addEventListener("submit", e => {
  e.preventDefault(); const u = $("#olxForm").url.value.trim();
  if(u && clean({olx:u}).olx === true) return toast("Посилання має бути з olx.ua");
  update(olxId, p => p.olx = u || true, "Позначено: на OLX"); $("#olxDlg").close();
});
const OLX_ADD = "https://www.olx.ua/d/uk/adding/";
// сезон на OLX може називатись інакше — розширення пробує варіанти по черзі
// OLX має короткий список кольорів — для відтінків даємо запасний варіант
const OLX_COLOR = {"кремовий": "Бежевий", "молочний": "Бежевий", "пісочний": "Бежевий", "айворі": "Бежевий", "графітовий": "Сірий", "хакі": "Зелений", "оливковий": "Зелений", "бордовий": "Червоний", "фіолетовий": "Фіолетовий", "м'ятний": "Зелений", "темно-синій": "Синій", "блакитний": "Блакитний"};
const olxColor = c => { const alt = OLX_COLOR[(c || "").trim().toLowerCase()]; return alt && alt !== c ? [c, alt] : c; };
console.assert(JSON.stringify(olxColor("Кремовий")) === '["Кремовий","Бежевий"]' && olxColor("Чорний") === "Чорний", "olxColor");
const OLX_SEASON = {"Зима": ["Зимовий", "Зима"], "Літо": ["Літній", "Літо"], "Демісезон": ["Демісезонний", "Демісезон"], "Всесезон": ["Всесезонний", "Всесезон"]};
$("#olxAuto").onclick = () => {
  if(!document.documentElement.dataset.r2olx) return toast("Спершу встанови розширення з папки olx-extension");
  const f = $("#olxForm"), p = items.find(x => x.id===olxId);
  // params: підпис поля на OLX → значення (порожні розширення пропустить)
  const params = {"Стан": p.cond || "Нове", "Розмір": f.size.value === "ONE SIZE" ? "" : f.size.value, "Колір": olxColor(p.color), "Матеріал": p.material, "Бренд": p.brand, "Сезон": OLX_SEASON[p.season] || p.season || ""};
  dispatchEvent(new CustomEvent("r2man-olx", {detail: JSON.stringify({title:f.title.value.trim(), description:f.desc.value.trim(), price:p.price, sku:sku(p.id), photos:p.imgs||[], params, business:true})}));
  open(OLX_ADD, "_blank"); // відкриваємо одразу, поки браузер вважає це кліком (інакше заблокує вікно)
};
addEventListener("r2man-olx-ready", e => { const r = JSON.parse(e.detail); toast(r.photos < r.of ? `Передано на OLX, фото ${r.photos} з ${r.of} (решту додай вручну)` : "Передано на OLX — форма заповнюється"); });
$("#olxOff").onclick = () => { update(olxId, p => delete p.olx, "Знято з OLX"); $("#olxDlg").close(); };
$("#olxPhotos").onclick = () => { const p = items.find(x => x.id===olxId);
  p.imgs.forEach((u, i) => { const a = document.createElement("a"); a.href = u; a.download = `${sku(p.id)}-${i+1}.jpg`; a.target = "_blank"; a.click(); }); };

// ---------- Instagram (без сервера: готуємо фото й підпис, людина публікує сама) ----------
const IG = $("#igForm"), IG_MAX = 10; // карусель, зібрана в телефоні через «Поділитись»
let igId = null, igSel = [], igFiles = [], igRun = 0;
const igShare = () => matchMedia("(pointer:coarse)").matches && !!navigator.canShare?.({files:[new File([""], "a.jpg", {type:"image/jpeg"})]});
const igUrl = id => new URL("./#product-" + id, location.href).href;
const igPic = async u => { const r = await fetch(u); if(!r.ok) throw Error(r.status); const im = new Image(), o = URL.createObjectURL(await r.blob()); im.src = o; try { await im.decode(); } finally { URL.revokeObjectURL(o); } return im; };
// фото цілком, а поля заповнює воно ж, розмите: річ не обрізається (ctx.filter не працює в старих Safari, тому розмиваємо через зменшення)
function igDraw(g, im, W, H, box){
  const w = im.naturalWidth, h = im.naturalHeight, k = Math.max(W / w, H / h), t = document.createElement("canvas"); t.width = 18; t.height = Math.round(18 * H / W);
  t.getContext("2d").drawImage(im, (w - W/k) / 2, (h - H/k) / 2, W/k, H/k, 0, 0, t.width, t.height);
  g.imageSmoothingQuality = "high"; g.drawImage(t, 0, 0, W, H); g.fillStyle = box ? "rgba(13,12,16,.62)" : "rgba(13,12,16,.25)"; g.fillRect(0, 0, W, H);
  const [x, y, bw, bh] = box || [0, 0, W, H], s = Math.min(bw / w, bh / h), dw = w * s, dh = h * s, dx = x + (bw - dw) / 2, dy = y + (bh - dh) / 2;
  g.save(); if(box){ igRound(g, dx, dy, dw, dh, 44); g.clip(); } g.drawImage(im, dx, dy, dw, dh); g.restore();
}
function igRound(g, x, y, w, h, r){ g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
// текст у рядки за шириною, зайве — «…»
function igLines(g, text, max, n){
  const out = [""];
  for(const w of text.split(/\s+/)){ const t = (out.at(-1) + " " + w).trim(); if(!out.at(-1) || g.measureText(t).width <= max) out[out.length - 1] = t; else out.push(w); }
  const cut = out.length > n, l = out.slice(0, n);
  return l.map((s, i) => { let more = cut && i === n - 1; while(s && g.measureText(s + (more ? "…" : "")).width > max){ s = s.slice(0, -1).trimEnd(); more = true; } return more ? s + "…" : s; });
}
async function igRender(p, story, urls, price){
  const D = "Oswald, 'Arial Narrow', sans-serif", B = "Onest, Arial, sans-serif", W = 1080, H = story ? 1920 : 1350;
  await Promise.all(["700 90px Oswald", "600 40px Onest"].map(f => document.fonts.load(f, "Ціна ₴").catch(() => {})));
  return Promise.all(urls.map(async (u, i) => {
    const im = await igPic(u), c = document.createElement("canvas"), g = c.getContext("2d"); c.width = W; c.height = H;
    if(story){
      // зверху й знизу по ~250px лишаємо вільними: їх закриває інтерфейс Instagram
      igDraw(g, im, W, H, [90, 330, 900, 900]); g.textAlign = "center"; g.fillStyle = "#ff9ec4"; g.font = `700 54px ${D}`; g.fillText("R2MAN STORE", W/2, 290);
      g.fillStyle = "#fff"; g.font = `700 68px ${D}`; const l = igLines(g, olxHead(p).toUpperCase(), 920, 2); l.forEach((s, k) => g.fillText(s, W/2, 1325 + k * 80));
      let y = 1325 + l.length * 80; const sz = (p.sizes || []).filter(s => s && s !== "ONE SIZE");
      if(sz.length){ g.font = `500 38px ${B}`; g.fillStyle = "rgba(255,255,255,.8)"; g.fillText(igLines(g, `${sz.length > 1 ? "Розміри" : "Розмір"}: ${olxSizes(sz)}`, 920, 1)[0], W/2, y - 12); y += 52; }
      if(price){ g.font = `700 84px ${D}`; const w = g.measureText(money(p.price)).width + 90; g.fillStyle = "#ff9ec4"; igRound(g, (W - w) / 2, y - 34, w, 124, 40); g.fill(); g.fillStyle = "#0d0c10"; g.fillText(money(p.price), W/2, y + 58); }
    } else {
      igDraw(g, im, W, H);
      if(price && !i){ g.font = `700 78px ${D}`; const w = g.measureText(money(p.price)).width + 80; g.fillStyle = "#ff9ec4"; igRound(g, 50, H - 176, w, 126, 38); g.fill(); g.fillStyle = "#0d0c10"; g.fillText(money(p.price), 90, H - 84); }
    }
    const b = await new Promise((ok, no) => c.toBlob(x => x ? ok(x) : no(Error("canvas")), "image/jpeg", .92));
    return new File([b], `${sku(p.id)}-${story ? "story" : "post"}-${i + 1}.jpg`, {type:"image/jpeg"});
  }));
}
// файли готуємо наперед: iPhone відкриває «Поділитись» лише одразу після натискання
async function igBuild(){
  const run = ++igRun, p = items.find(x => x.id === igId), story = IG.mode.value === "story", btns = ["#igGo", "#igSave"].map(s => $(s));
  igFiles = []; btns.forEach(b => b.disabled = true);
  $("#igPick").innerHTML = (p.imgs || []).map((u, i) => { const n = igSel.indexOf(i) + 1; return `<button type="button" data-igph="${i}" class="${n ? "on" : ""}" aria-pressed="${!!n}" aria-label="Фото ${i + 1}"><img src="${esc(u)}" alt="" loading="lazy">${n ? `<i>${n}</i>` : ""}</button>`; }).join("");
  $("#igCount").textContent = story ? "· обери одне" : `· ${igSel.length} з ${p.imgs?.length || 0}, у порядку натискання`;
  $("#igCapBox").hidden = $("#igCopy").hidden = story;
  $("#igHint").textContent = story ? `Після відкриття в Instagram додай наліпку «Посилання»: ${igShare() ? "посилання на товар уже буде скопійоване" : "посилання на товар скопіюється саме"}.`
    : igShare() ? "Натисни кнопку, обери Instagram і встав підпис: він уже буде скопійований. Якщо Instagram бере лише одне фото, збережи їх у галерею й створи пост звідти."
    : "Фото завантажаться, підпис скопіюється, відкриється Instagram. Натисни там «Створити», перетягни фото і встав підпис.";
  $("#igGo").textContent = igShare() ? "Поділитись в Instagram" : "Відкрити Instagram ↗";
  const box = $("#igPrev"); $$("#igPrev img").forEach(i => URL.revokeObjectURL(i.src));
  if(!igSel.length){ box.innerHTML = `<p class="hint">${p.imgs?.length ? "Обери хоча б одне фото" : "У товару немає фото — додай їх у «Змінити»"}</p>`; return; }
  box.innerHTML = `<p class="hint">Готую фото…</p>`;
  try {
    const files = await igRender(p, story, igSel.map(i => p.imgs[i]), IG.price.checked); if(run !== igRun) return;
    igFiles = files; box.innerHTML = files.map(f => `<img src="${URL.createObjectURL(f)}" alt="">`).join(""); btns.forEach(b => b.disabled = false);
  } catch(e){ if(run !== igRun) return; console.warn(e); box.innerHTML = `<p class="hint">Не вдалося підготувати фото. Перевір інтернет або прибери фото з іншого сайту.</p>`; }
}
function openIg(id){
  const p = items.find(x => x.id === id); igId = id; IG.reset(); IG.cap.value = igCaption(p);
  igSel = (p.imgs || []).slice(0, IG_MAX).map((_, i) => i); $("#igTitle").textContent = `Instagram · ${sku(id)}`; $("#igOff").hidden = !p.ig;
  $("#igDlg").showModal(); igBuild();
}
function pickIg(i){
  if(IG.mode.value === "story") igSel = [i];
  else if(igSel.includes(i)) igSel = igSel.filter(x => x !== i);
  else if(igSel.length >= IG_MAX) return toast(`Не більше ${IG_MAX} фото`);
  else igSel.push(i);
  igBuild();
}
IG.addEventListener("change", e => {
  if(e.target.name === "mode") igSel = IG.mode.value === "story" ? igSel.slice(0, 1) : (items.find(x => x.id === igId).imgs || []).slice(0, IG_MAX).map((_, i) => i);
  if(e.target.name !== "cap") igBuild();
});
const igText = () => IG.mode.value === "story" ? igUrl(igId) : IG.cap.value;
const igClip = async () => { try { await navigator.clipboard.writeText(igText()); return true; } catch { return false; } };
const igDown = () => igFiles.forEach(f => { const a = document.createElement("a"), u = URL.createObjectURL(f); a.href = u; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); });
$("#igCopy").onclick = async () => { await igClip() ? toast("Підпис скопійовано") : prompt("Скопіюй:", igText()); };
$("#igSave").onclick = () => igDown();
// з розширенням форма OLX відкривається й заповнюється одразу, без нього — вікно OLX з готовим текстом
$("#igOlx").onclick = () => { $("#igDlg").close(); openOlx(igId); if(document.documentElement.dataset.r2olx) $("#olxAuto").click(); };
$("#igGo").onclick = async () => {
  const clip = igClip(), what = IG.mode.value === "story" ? "посилання" : "підпис"; // без await до share/open: інакше браузер уже не вважає це натисканням
  if(igShare()){
    try { await navigator.share({files: igFiles}); } catch(e){ if(e.name !== "AbortError") toast("Не вийшло поділитись — натисни «Завантажити фото»"); return; }
  } else { igDown(); open("https://www.instagram.com/", "_blank", "noopener"); }
  toast(await clip ? `Готово, ${what} скопійовано` : `Фото готові. Не вдалося скопіювати ${what}, скопіюй вручну`);
};
IG.addEventListener("submit", e => { e.preventDefault(); update(igId, p => p.ig = true, "Позначено: в Instagram"); $("#igDlg").close(); });
$("#igOff").onclick = () => { update(igId, p => delete p.ig, "Позначку Instagram знято"); $("#igDlg").close(); };

// ---------- ручне замовлення (OLX, Instagram, телефон) ----------
const OF = $("#ordForm");
function addOi(){
  const live = items.filter(p => !p.hidden);
  if(!live.length) return toast("Немає товарів на сайті");
  $("#oiAll").innerHTML = live.map(p => `<option value="${esc(oiName(p))}">`).join("");
  $("#oiRows").insertAdjacentHTML("beforeend", `<div class="oi"><input class="oi-p" list="oiAll" placeholder="Почни вводити назву або ID…" autocomplete="off" aria-label="Товар"><select class="oi-s" aria-label="Розмір"></select><input class="oi-q" type="number" min="1" value="1" aria-label="Кількість"><button type="button" class="x" data-oix aria-label="Прибрати">×</button></div>`);
  oiSizes($("#oiRows").lastElementChild); oiTotal();
}
// товар рядка: вибраний зі списку, введений ID (R2-0089) або назва, що підходить лише до одного товару
const oiName = p => `${sku(p.id)} · ${fullName(p)} — ${money(p.price)}`;
function oiProd(row){
  const q = row.querySelector(".oi-p").value.trim().toLowerCase(), m = q.match(/^r2-?0*(\d+)(?!\d)/); if(!q) return;
  if(m) return items.find(p => p.id == m[1]);
  const hits = items.filter(p => !p.hidden && fullName(p).toLowerCase().includes(q)); return hits.length === 1 ? hits[0] : undefined;
}
function oiSizes(row){ row.querySelector(".oi-s").innerHTML = (oiProd(row)?.sizes || []).map(s => `<option>${esc(s)}</option>`).join(""); }
// однакові товар+розмір зливаються в один рядок
const oiList = () => Object.values($$("#oiRows .oi").reduce((acc, r) => { const p = oiProd(r); if(!p) return acc; const size = r.querySelector(".oi-s").value, qty = Math.max(1, Math.round(+r.querySelector(".oi-q").value||1)), k = p.id + "|" + size;
  acc[k] ? acc[k].qty += qty : acc[k] = {id:p.id, brand:p.brand, name:p.name, price:p.price, size, qty}; return acc; }, {}));
function oiTotal(){ $("#oiTotal").innerHTML = `Разом: <b>${money(oiList().reduce((s,i) => s + i.price*i.qty, 0))}</b>`; }
function openOrd(){ OF.reset(); $("#oiRows").innerHTML = ""; $("#oerr").textContent = ""; addOi(); $("#ordDlg").showModal(); }
$("#oiRows").addEventListener("change", e => { if(e.target.matches(".oi-p")) oiSizes(e.target.closest(".oi")); oiTotal(); });
$("#oiRows").addEventListener("input", e => { if(e.target.matches(".oi-p")) oiSizes(e.target.closest(".oi")); oiTotal(); });
OF.addEventListener("submit", e => {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(OF)), list = oiList(), ph = d.phone.replace(/[\s()-]/g, "");
  const bad = [[d.name.trim().length < 2, "Вкажи ім'я", "name"], [!/^\+?3?8?0\d{9}$/.test(ph), "Телефон у форматі +380XXXXXXXXX", "phone"],
    [!list.length, "Обери товар зі списку", ""], [$$("#oiRows .oi").some(r => r.querySelector(".oi-p").value.trim() && !oiProd(r)), "Не впізнав один із товарів — обери його зі списку", ""]].find(c => c[0]);
  if(bad) return fail(OF, $("#oerr"), bad[1], bad[2]);
  const {source, ...customer} = d;
  orders.push({id:"R" + Date.now().toString().slice(-6), date:new Date().toISOString(), source, status:"Підтверджено",
    customer:{...customer, phone:"+380" + ph.slice(-9)}, items:list, total:list.reduce((s,i) => s + i.price*i.qty, 0)});
  if(saveOrders()){ $("#ordDlg").close(); ost = ""; renderOrders(); toast(`Замовлення з ${source} додано`); }
});

// ---------- чат з клієнтами ----------
let chatMsgs = [], chatSel = "", chatLast = 0;
let chatSeen = {}; // розмова -> останнє прочитане повідомлення
try { const v = JSON.parse(localStorage.getItem("r2man_crm_chat_seen") || "{}"); if(v && typeof v === "object") chatSeen = v; } catch {}
async function chatPull(first){
  try {
    const m = await CLOUD.chatAll(chatLast); if(!m.length) return;
    chatMsgs.push(...m); chatLast = m.at(-1).id;
    const fresh = m.filter(x => !x.staff);
    if(!first && fresh.length && !(chatSel === fresh.at(-1).thread && !$("#vChat").hidden)) toast(`Нове повідомлення в чаті: ${fresh.at(-1).name || "Гість"}`);
    renderChat();
  } catch(e){ console.warn("Чат недоступний", e); }
}
function chatThreads(){
  const by = {};
  for(const m of chatMsgs) (by[m.thread] ||= []).push(m);
  return Object.entries(by).map(([id, ms]) => ({id, ms, name: ms.findLast(x => !x.staff && x.name)?.name || "Гість", last: ms.at(-1),
    login: ms.findLast(x => !x.staff && x.login)?.login || "", phone: ms.findLast(x => !x.staff && x.phone)?.phone || "",
    unread: ms.filter(x => !x.staff && x.id > (chatSeen[id] || 0)).length})).sort((a,b) => b.last.id - a.last.id);
}
function renderChat(){
  const ts = chatThreads(), unread = ts.filter(t => t.unread).length;
  $("#chatCount").textContent = unread; $("#chatCount").hidden = !unread;
  if($("#vChat").hidden) return;
  if(!CLOUD){ $("#chatList").innerHTML = `<p class="hint">Підключи спільну базу (config.js), і клієнти зможуть писати тобі із сайту.</p>`; $("#chatPane").innerHTML = ""; return; }
  if(!chatSel && ts.length && innerWidth > 860) chatSel = ts[0].id;
  const t = ts.find(x => x.id === chatSel);
  if(t && t.unread){ chatSeen[t.id] = t.last.id; localStorage.setItem("r2man_crm_chat_seen", JSON.stringify(chatSeen)); t.unread = 0;
    const n = ts.filter(x => x.unread).length; $("#chatCount").textContent = n; $("#chatCount").hidden = !n; }
  $("#chatList").innerHTML = ts.length ? ts.map(x => `<button class="ct ${x.id===chatSel?"on":""}" data-chat="${x.id}"><span class="ava">${esc(x.name[0])}</span><span><b>${esc(x.name)}${x.login ? ` <u class="acc">@${esc(x.login)}</u>` : ""}</b><small>${x.last.staff ? "Ти: " : ""}${esc(x.last.body.slice(0, 60))}</small></span><em>${ago(x.last.created_at)}</em>${x.unread ? `<i>${x.unread}</i>` : ""}</button>`).join("")
    : `<p class="hint">Повідомлень ще немає. Щойно клієнт напише в чат на сайті — розмова з'явиться тут.</p>`;
  document.body.classList.toggle("chat-open", !!t);
  const draft = $("#chatReply")?.dataset.t === chatSel ? $("#chatReply textarea").value : ""; // нове повідомлення не стирає набрану відповідь
  $("#chatPane").innerHTML = t ? `<header><button class="ct-back" data-chat="" aria-label="До списку">←</button><span class="ava">${esc(t.name[0])}</span><div class="ct-who"><b>${esc(t.name)}</b><small>${[t.login ? "акаунт @" + esc(t.login) : "без акаунта", t.phone ? `<a href="tel:${esc(t.phone)}">${esc(t.phone)}</a>` : ""].filter(Boolean).join(" · ")}</small></div></header>
    <div class="ct-log">${t.ms.map(m => `<p class="${m.staff ? "me" : "them"}">${esc(m.body).replace(/^🛍 .*$/m, "<b class=\"ref\">$&</b>")}<time>${new Date(m.created_at).toLocaleString("uk-UA", {day:"numeric", month:"short", hour:"2-digit", minute:"2-digit"})}</time></p>`).join("")}</div>
    <div class="qr">${QUICK.map(q => `<button type="button" data-qr="${esc(q)}">${esc(q)}</button>`).join("")}</div><form class="ct-form" id="chatReply" data-t="${t.id}"><textarea name="body" rows="2" maxlength="2000" placeholder="Відповідь клієнту… (Enter — надіслати)"></textarea><button class="abtn" type="submit">Надіслати</button></form>`
    : `<p class="hint ct-empty">Вибери розмову зліва</p>`;
  const log = $("#chatPane .ct-log"); if(log) log.scrollTop = log.scrollHeight;
  if(draft) $("#chatReply textarea").value = draft;
}
document.addEventListener("click", e => { const b = e.target.closest("[data-chat]"); if(!b) return; chatSel = b.dataset.chat; renderChat(); $("#chatReply textarea")?.focus(); });
// швидкі відповіді: натиск вставляє шаблон у поле (можна дописати перед надсиланням)
const QUICK = ["Так, є в наявності 👍", "Який розмір потрібен?", "Відправимо сьогодні Новою поштою", "Оплата при отриманні, без передоплати", "Дякуємо за замовлення! ❤️"];
document.addEventListener("click", e => { const b = e.target.closest("[data-qr]"), ta = $("#chatReply textarea"); if(!b || !ta) return;
  ta.value = (ta.value.trim() ? ta.value.trim() + " " : "") + b.dataset.qr; ta.focus(); });
document.addEventListener("keydown", e => { if(e.key === "Enter" && !e.shiftKey && e.target.closest("#chatReply")){ e.preventDefault(); e.target.form.requestSubmit(); } });
document.addEventListener("submit", async e => {
  if(e.target.id !== "chatReply") return; e.preventDefault();
  const ta = e.target.elements.body, body = ta.value.trim(); if(!body) return;
  ta.disabled = true;
  try { await CLOUD.chatSend(chatSel, body, "", true); ta.value = ""; await chatPull(); }
  catch(err){ toast("Не вдалося надіслати: " + (err.message || err)); }
  finally { ta.disabled = false; ($("#chatReply textarea") || ta).focus(); }
});

// ---------- розділи ----------
const VIEWS = {overview:"Огляд", products:"Товари", orders:"Замовлення", clients:"Клієнти", chat:"Чат", reviews:"Відгуки", settings:"Налаштування"};
const navHi = v => { const olx = v === "products" && $("#aStatus").value === "olx";
  $$(".anav button, .mbar button").forEach(b => b.classList.toggle("on", b.dataset.view===v && !olx || b.dataset.go==="products:olx" && olx)); };
function show(v){
  navHi(v);
  for(const k in VIEWS) $("#v"+k[0].toUpperCase()+k.slice(1)).hidden = k!==v;
  $("#addNew").hidden = !["overview", "products"].includes(v); // «+ Додати товар» лише там, де він доречний
  const h = new Date().getHours(), fresh = orders.filter(o => (o.status||"Нове")==="Нове").length;
  $("#vTitle").textContent = v==="overview" ? (h < 12 ? "Доброго ранку" : h < 18 ? "Доброго дня" : "Доброго вечора") : VIEWS[v];
  $("#vSub").textContent = {
    overview: new Date().toLocaleDateString("uk-UA", {weekday:"long", day:"numeric", month:"long"}) + (fresh ? ` · нових замовлень, що чекають на підтвердження: ${fresh}` : " · нових замовлень немає"),
    products: `${items.length} товарів · ${items.filter(p => !p.hidden).length} на сайті`,
    orders: `${orders.length} замовлень · нових: ${fresh}`,
    clients: "Хто купував, скільки разів і на яку суму",
    reviews: "Нові відгуки з сайту чекають на перевірку — на сайті видно лише опубліковані",
    chat: CLOUD ? "Питання клієнтів із сайту — відповідай тут, клієнт побачить відповідь у чаті на сайті" : "Чат працює лише зі спільною базою (Supabase)",
    settings: "Магазин, постачальники, пароль і резервні копії",
  }[v];
  $("#ovPeriod").hidden = v !== "overview";
  document.body.classList.remove("rail-open");
  ({overview:renderStats, products:renderRows, orders:renderOrders, clients:renderClients, chat:renderChat, reviews:renderReviews, settings:fillSettings})[v]();
  scrollTo(0,0);
}

// ---------- швидка зміна ціни ----------
function editPrice(btn, id){
  const p = items.find(x => x.id===id), inp = document.createElement("input");
  Object.assign(inp, {type:"number", min:1, value:p.price, className:"price-in"});
  btn.replaceWith(inp); inp.focus(); inp.select();
  let fin = false;
  const done = ok => { if(fin) return; fin = true;
    if(ok && +inp.value > 0 && Math.round(+inp.value) !== p.price) update(id, x => { x.price = Math.round(+inp.value); if(x.old && x.old <= x.price) delete x.old; }, "Ціну змінено");
    else renderRows(); };
  inp.addEventListener("keydown", e => { if(e.key==="Enter") done(true); if(e.key==="Escape") done(false); });
  inp.addEventListener("blur", () => done(true));
}

// ---------- налаштування сайту ----------
const S_KEYS = ["announce","phone","hours","instagram","tiktok","refOff","refBonus","loyalN","loyalOff"];
const cleanSettings = o => Object.fromEntries(S_KEYS.map(k => {
  let v = String(o?.[k] ?? "").trim().slice(0, 200);
  if((k==="instagram"||k==="tiktok") && v && !/^https?:\/\//.test(v)) v = "";
  if(["refOff","refBonus","loyalN","loyalOff"].includes(k)) v = v === "" ? "" : String(Math.min(k === "loyalN" ? 50 : 5000, Math.max(0, Math.round(+v) || 0)));
  return [k, v];
}));
console.assert(cleanSettings({refOff:"-5"}).refOff === "0" && cleanSettings({refOff:"150.4"}).refOff === "150" && cleanSettings({}).refOff === "", "cleanSettings refOff");
console.assert(cleanSettings({instagram:"javascript:alert(1)"}).instagram === "" && cleanSettings({phone:" 1 "}).phone === "1", "cleanSettings пропустив небезпечне посилання");
let settings = cleanSettings(JSON.parse(localStorage.getItem("r2man_settings") || "null") || window.R2_SETTINGS || {});
function fillSettings(){ for(const k of S_KEYS) $("#sform").elements[k].value = settings[k]; renderSup(); }

// ---------- постачальники (лише в CRM, у products.js не публікуються) ----------
const cleanSup = a => (Array.isArray(a) ? a : []).map(x => ({name: String(x?.name ?? "").trim().slice(0, 60), contact: String(x?.contact ?? "").trim().slice(0, 120)}))
  .filter((x, i, all) => x.name && all.findIndex(y => y.name.toLowerCase() === x.name.toLowerCase()) === i);
console.assert(cleanSup([{name:" A "},{name:"a"},{name:""}]).length === 1, "cleanSup");
let suppliers = cleanSup(JSON.parse(localStorage.getItem("r2man_suppliers") || "[]"));
// рядки «постачальник + артикул» у формі товару
function supRow(x = {}){
  const names = suppliers.map(y => y.name); if(x.s && !names.includes(x.s)) names.push(x.s);
  return `<div class="sup-row"><select aria-label="Постачальник"><option value="">— Постачальник —</option>${names.map(n => `<option ${n===x.s?'selected':''}>${esc(n)}</option>`).join("")}</select>`
    + `<input maxlength="60" placeholder="Артикул, напр. NK-4471-BLK" aria-label="Артикул постачальника" value="${esc(x.sku || "")}"><button type="button" class="sup-x" aria-label="Прибрати">✕</button></div>`;
}
function supRows(list){ $("#supRows").innerHTML = (list?.length ? list : [{}]).map(supRow).join(""); }
$("#supAdd").onclick = () => { $("#supRows").insertAdjacentHTML("beforeend", supRow()); $("#supRows .sup-row:last-child select").focus(); };
$("#supRows").addEventListener("click", e => { const r = e.target.closest(".sup-x")?.closest(".sup-row"); if(!r) return;
  if($("#supRows").children.length > 1) r.remove(); else { r.querySelector("select").value = ""; r.querySelector("input").value = ""; } F.dispatchEvent(new Event("input")); });
const supCount = name => items.filter(p => p.sups?.some(x => x.s === name)).length;
function renderSup(){
  $("#supList").innerHTML = suppliers.map((x, k) => { const n = supCount(x.name);
    return `<li><b>${esc(x.name)}</b><span>${esc(x.contact) || "—"}</span><small>${n} тов.</small><button type="button" class="abtn ghost danger" data-supdel="${k}">Видалити</button></li>`; }).join("")
    || `<li class="hint">Ще немає постачальників</li>`;
}
$("#supform").addEventListener("submit", e => {
  e.preventDefault(); const f = e.target, x = cleanSup([{name:f.elements.supName.value, contact:f.elements.supContact.value}])[0];
  if(!x) return;
  if(suppliers.some(y => y.name.toLowerCase() === x.name.toLowerCase())){ toast("Такий постачальник уже є"); return; }
  suppliers.push(x); if(store("r2man_suppliers", suppliers)){ f.reset(); renderSup(); toast("Постачальника додано"); }
});
$("#supList").addEventListener("click", e => {
  const k = e.target.closest("[data-supdel]")?.dataset.supdel; if(k == null) return;
  const x = suppliers[k], n = supCount(x.name);
  if(!confirm(`Видалити постачальника «${x.name}»?` + (n ? ` У ${n} тов. він залишиться вказаним.` : ""))) return;
  suppliers.splice(k, 1); store("r2man_suppliers", suppliers); renderSup();
});
$("#sform").addEventListener("submit", e => {
  e.preventDefault();
  const raw = Object.fromEntries(new FormData(e.target)); settings = cleanSettings(raw);
  const bad = ["instagram","tiktok"].some(k => raw[k].trim() && !settings[k]);
  if(store("r2man_settings", settings)) toast(bad ? "Збережено, але посилання мають починатися з https://" : "Налаштування збережено");
  fillSettings();
});
$("#pwform").addEventListener("submit", async e => {
  e.preventDefault(); const f = e.target;
  if(CLOUD){
    if(f.next.value.length < 6) return toast("Новий пароль — мінімум 6 символів");
    try { await CLOUD.login((await CLOUD.session()).user.email, f.cur.value); } catch { return toast("Поточний пароль невірний"); }
    try { await CLOUD.setPassword(f.next.value); f.reset(); toast("Пароль змінено"); } catch(err){ toast("Не вдалося: " + err.message); }
    return;
  }
  if(await hash(f.cur.value) !== localStorage.getItem("r2man_admin_pass")) return toast("Поточний пароль невірний");
  if(f.next.value.length < 4) return toast("Новий пароль — мінімум 4 символи");
  localStorage.setItem("r2man_admin_pass", await hash(f.next.value)); f.reset(); toast("Пароль змінено");
});

// ---------- швидкий пошук по всьому (Ctrl K) ----------
function cmdSearch(){
  const q = $("#cmdQ").value.trim().toLowerCase(), qd = q.replace(/\D/g, "");
  const os = !q ? orders.map((o,k) => ({o,k})).slice(-5).reverse() : orders.map((o,k) => ({o,k})).filter(({o}) => `${o.id} ${o.customer?.name} ${o.customer?.city} ${o.ttn||""}`.toLowerCase().includes(q) || (qd.length > 3 && String(o.customer?.phone).replace(/\D/g,"").includes(qd))).reverse().slice(0, 6);
  const ps = !q ? [] : items.filter(p => `${p.brand} ${p.name} ${p.sub} ${sku(p.id)}`.toLowerCase().includes(q) || String(p.id)===q.replace(/^r2-?0*/, "")).slice(0, 6);
  $("#cmdRes").innerHTML = (os.length ? `<h4>${q ? "Замовлення" : "Останні замовлення"}</h4>` + os.map(({o,k}) => `<button data-cmd="o:${k}"><b>№ ${esc(o.id)}</b><span>${esc(o.customer?.name)} · ${esc(o.customer?.phone)}</span>${stPill(o.status||"Нове")}</button>`).join("") : "")
    + (ps.length ? `<h4>Товари</h4>` + ps.map(p => `<button data-cmd="p:${p.id}"><b>${sku(p.id)}</b><span>${esc(p.brand)} ${esc(p.name)} · ${money(p.price)}</span><em>${p.hidden ? "приховано" : "на сайті"}</em></button>`).join("") : "")
    || `<p class="empty-row">Нічого не знайдено</p>`;
}
function openCmd(){ $("#cmdQ").value = ""; cmdSearch(); $("#cmdDlg").showModal(); $("#cmdQ").focus(); }
$("#cmdOpen").onclick = openCmd;
$("#cmdQ").addEventListener("input", cmdSearch);
$("#cmdQ").addEventListener("keydown", e => { if(e.key==="Enter"){ e.preventDefault(); $("#cmdRes [data-cmd]")?.click(); } if(e.key==="Escape"){ e.preventDefault(); $("#cmdDlg").close(); } });
$("#cmdDlg").addEventListener("click", e => {
  if(e.target === $("#cmdDlg")) return $("#cmdDlg").close(); // клік по фону
  const b = e.target.closest("[data-cmd]"); if(!b) return;
  const [kind, v] = b.dataset.cmd.split(":"); $("#cmdDlg").close();
  if(kind==="o"){ ost = ""; $("#oq").value = ""; $("#oSrc").value = ""; $("#oPeriod").value = ""; oSel = +v; show("orders"); }
  else openForm(items.find(p => p.id==v));
});
document.addEventListener("keydown", e => { if((e.ctrlKey || e.metaKey) && (e.key==="k" || e.key==="л") && !$("#lock")){ e.preventDefault(); openCmd(); } });

// гарячі клавіші: N — новий товар, / — пошук
document.addEventListener("keydown", e => {
  if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || $("#edit").open || $("#lock") || e.ctrlKey || e.metaKey || e.altKey) return;
  if(e.key==="n" || e.key==="т"){ e.preventDefault(); openForm(null); }
  if(e.key==="/"){ e.preventDefault(); if($("#vOrders").hidden) show("products"); ($("#vOrders").hidden ? $("#aq") : $("#oq")).focus(); }
});

show("overview");

// ---------- тема (спільна з сайтом: r2man_theme) ----------
$("#themeBtn").addEventListener("click", () => {
  const dark = document.documentElement.dataset.theme !== "dark";
  document.documentElement.dataset.theme = dark ? "dark" : "";
  try { localStorage.setItem("r2man_theme", dark ? "dark" : "light"); } catch {}
});

// ---------- відгуки ----------
// без бази — localStorage цього браузера (як і на сайті), з базою — таблиця reviews
let reviews = [];
const revLocal = () => JSON.parse(localStorage.getItem("r2man_reviews") || "[]");
async function revPull(){
  try { reviews = CLOUD ? await CLOUD.reviewsAll() : revLocal().sort((a,b) => String(b.created_at).localeCompare(String(a.created_at))); }
  catch(e){ reviews = []; console.warn("Відгуки недоступні — запусти reviews.sql у Supabase", e); }
  renderReviews();
}
function renderReviews(){
  const n = reviews.filter(r => !r.approved).length;
  $("#revCount").textContent = n; $("#revCount").hidden = !n;
  if($("#vReviews").hidden) return;
  const fv = $("#revF").value, list = reviews.filter(r => fv === "new" ? !r.approved : fv === "ok" ? r.approved : true);
  $("#revList").innerHTML = list.map(r => `<div class="panel rev-it${r.approved ? "" : " pending"}"><div class="rev-h"><b>${esc(r.name)}</b><span class="rev-st">${"★".repeat(r.stars)}<i>${"★".repeat(5 - r.stars)}</i></span><small>${new Date(r.created_at).toLocaleString("uk-UA", {day:"numeric", month:"short", hour:"2-digit", minute:"2-digit"})}</small></div>
    <p>${esc(r.body)}</p><div class="rev-act">${r.approved ? `<button class="abtn ghost" data-rev="hide" data-id="${r.id}">Сховати з сайту</button>` : `<button class="abtn" data-rev="ok" data-id="${r.id}">✓ Опублікувати</button>`}<button class="abtn ghost danger" data-rev="del" data-id="${r.id}">Видалити</button></div></div>`).join("")
    || `<p class="hint">${fv === "new" ? "Нових відгуків немає." : "Тут поки порожньо."}${CLOUD ? "" : " Без спільної бази видно лише відгуки, залишені в цьому браузері."}</p>`;
}
$("#revF").onchange = renderReviews;
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-rev]"); if(!b) return;
  const id = +b.dataset.id, act = b.dataset.rev;
  if(act === "del" && !confirm("Видалити відгук назавжди?")) return;
  b.disabled = true;
  try {
    if(CLOUD) act === "del" ? await CLOUD.reviewDel(id) : await CLOUD.reviewSet(id, act === "ok");
    else localStorage.setItem("r2man_reviews", JSON.stringify(act === "del" ? revLocal().filter(r => r.id !== id) : revLocal().map(r => r.id === id ? {...r, approved: act === "ok"} : r)));
    toast({ok: "Відгук опубліковано", hide: "Відгук сховано з сайту", del: "Відгук видалено"}[act]); await revPull();
  } catch(err){ console.warn(err); toast("Не вдалося — перевір інтернет або reviews.sql"); b.disabled = false; }
});
if(!CLOUD) revPull();

// ---------- реферальна програма ----------
// замовлення друга має ref (логін того, хто запросив); підтверджене замовлення друга = одна знижка refBonus,
// її витрачає замовлення самого клієнта (refUse — скільки знижок). Ті самі правила, що й ref_bonus у referrals.sql
function setN(k, d){ return settings[k] === "" || settings[k] == null ? d : +settings[k]; }
function refBonus(){ return setN("refBonus", 200); }
const REF_ST = ["Підтверджено", "Відправлено", "Виконано"];
function refStats(){
  const by = {}, get = l => by[l] ||= {login:l, n:0, earned:0, used:0};
  for(const o of orders){
    if(o.ref){ const x = get(o.ref); x.n++; if(REF_ST.includes(o.status)) x.earned++; }
    if(+o.refUse && o.user && !dead(o)) get(String(o.user).toLowerCase()).used += +o.refUse;
  }
  return Object.values(by).map(x => ({...x, left: Math.max(0, Math.min(1, x.earned) - x.used)})) // одноразова акція.sort((a,b) => b.left - a.left || b.n - a.n);
}
function renderRefs(){
  const list = refStats(), P = $("#refPanel"); P.hidden = !list.length; if(!list.length) return;
  P.innerHTML = `<h3>Приведи друга</h3><p class="hint">Одноразова акція: коли ти підтвердиш перше замовлення друга, клієнт отримує −${money(refBonus())} на своє замовлення — знижка сама з'являється в нього в кошику.</p>
    <div class="ref-rows">${list.map(x => `<div class="ref-r"><b>@${esc(x.login)}</b><span>друзі замовили: ${x.n} · підтверджено: ${x.earned}</span><strong>${x.left ? `доступно −${money(refBonus())}` : x.used ? "використано" : "—"}</strong></div>`).join("")}</div>`;
}
