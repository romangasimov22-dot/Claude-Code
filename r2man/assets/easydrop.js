// EasyDrop → CRM: замовлення продавця, статуси й ТТН. Документація: https://easydrop.one/swagger
// Лише читання (GET): створити замовлення в EasyDrop їхнє API не дозволяє. Ключ лежить тільки в цьому браузері, у базу й на сайт не потрапляє.
const ED_API = "https://easydrop.one/api/v1/", ED_KEY = "r2man_ed_key", ED_T = "r2man_ed_t", ED_DAYS = 90, ED_EVERY = 5 * 60000;
const edKey = () => localStorage.getItem(ED_KEY) || "";
let edRun = false, edLast = 0, edStats = null; // edStats: id статусу доставки → {name, codes}
async function edGet(path){
  const r = await fetch(ED_API + path, {headers: {Authorization: edKey()}});
  if(r.status === 401) throw Error("EasyDrop не приймає ключ — перевір його в кабінеті");
  if(!r.ok) throw Error(`EasyDrop відповів помилкою ${r.status}`);
  return r.json();
}
// коди Нової Пошти, зведені до статусів CRM
const ED_NP = [["Виконано", [9, 10, 11, 106]], ["Відправлено", [4, 5, 6, 7, 8, 12, 14, 41, 101, 104, 111, 112]]];
function edStatus(cat, st){
  if(cat !== "new" && cat !== "declined" && (st?.codes.some(c => c === 102 || c === 103) || /відмов/i.test(st?.name))) return "Відмова"; // і коли посилку вже оформили як повернення
  if(cat === "returned" || cat === "declined") return "Скасовано";
  if(cat === "new") return "Нове";
  return ED_NP.find(([, codes]) => codes.some(c => st?.codes.includes(c)))?.[0] || (/отримано/i.test(st?.name) ? "Виконано" : /відхил|видален/i.test(st?.name) ? "Скасовано" : "Підтверджено");
}
console.assert(edStatus("accepted", {name:"Отримано", codes:[9,10]}) === "Виконано" && edStatus("accepted", {name:"У дорозі", codes:[4,5]}) === "Відправлено"
  && edStatus("accepted") === "Підтверджено" && edStatus("new") === "Нове" && edStatus("returned", {name:"Отримано", codes:[9]}) === "Скасовано"
  && edStatus("returned", {name:"Відмова", codes:[102]}) === "Відмова" && edStatus("accepted", {name:"Відмова", codes:[103]}) === "Відмова", "edStatus");
// замовлення, яке вже є в CRM (з сайту, OLX…): та сама ТТН або той самий телефон, оформлене не раніше ніж за 14 днів до EasyDrop
function edMatch(list, r){
  const ph = phoneKey(r.person_phone), t = new Date(r.date_created);
  return list.find(o => !o.ed && r.ttn && o.ttn === r.ttn)
    || (ph.length === 9 ? list.filter(o => { const d = t - new Date(o.date); return !o.ed && !dead(o) && phoneKey(o.customer?.phone) === ph && d > -864e5 && d < 14 * 864e5; })
      .sort((a, b) => Math.abs(t - new Date(a.date)) - Math.abs(t - new Date(b.date)))[0] : undefined);
}
// rows — позиції з GET /order/ (один товар одного розміру); names: "i<id>" / "s<id>" → {brand, name, sku} / розмір
function edApply(list, rows, stats, names = {}){
  const groups = new Map(), str = v => String(v ?? "").trim(); let added = 0, updated = 0;
  for(const r of rows) groups.set(r.id, [...(groups.get(r.id) || []), r]);
  for(const g of [...groups.values()].sort((a, b) => String(a[0].date_created).localeCompare(String(b[0].date_created)))){
    const r = g[0], phone = phoneKey(r.person_phone); let o = list.find(x => x.ed?.id === r.id), isNew = false;
    if(!o && (o = edMatch(list, r))) o.ed = {id: r.id};
    if(!o){
      isNew = true; added++;
      o = {id: "ED" + r.id, date: r.date_created, source: "EasyDrop", status: "Нове", items: [], total: 0, ed: {id: r.id, own: 1}, history: [{t: "Створено · EasyDrop", d: r.date_created}],
        customer: {name: `${str(r.first_name)} ${str(r.last_name)}`.trim() || "Без імені", phone: phone.length === 9 ? "+380" + phone : str(r.person_phone), city: str(r.person_city_name), branch: str(r.person_post_office),
          pay: +r.cost > 0 ? "Накладений платіж" : "Повна оплата", comment: str(r.comment)}};
      list.push(o);
    }
    const before = JSON.stringify(o), ed = o.ed = {...o.ed, pos: {...o.ed.pos}}, log = t => (o.history ||= [{t: `Створено · ${src(o)}`, d: o.date}]).push({t, d: new Date().toISOString()});
    // з фільтром modified_from приходять лише змінені позиції, тому решту пам'ятаємо
    for(const x of g) ed.pos[x.order_id] = {c: x.category_name, st: x.delivery_status_id, item: x.item_id, size: x.size_id, sell: +x.sell || 0, drop: +x.drop || 0, profit: +x.profit || 0};
    const all = Object.values(ed.pos), live = all.filter(x => x.c !== "returned" && x.c !== "declined"), use = live.length ? live : all;
    ed.drop = use.reduce((s, x) => s + x.drop, 0); ed.profit = live.reduce((s, x) => s + x.profit, 0);
    const mark = g.find(x => x.return_status)?.return_status; if(mark) ed.mark = str(mark).slice(0, 40);
    if(ed.own){
      const m = new Map();
      for(const x of use){ const n = names["i" + x.item], k = `${x.item}|${x.size}|${x.sell}`, p = items.find(p => p.sups?.some(s => s.s === "EasyDrop" && (s.sku === String(x.item) || n?.sku && s.sku === n.sku)));
        const old = o.items.find(i => i.edk === k);
        m.has(k) ? m.get(k).qty++ : m.set(k, old && !n ? {...old, qty: 1} : {id: p?.id || 0, brand: p?.brand || n?.brand || "", name: p?.name || n?.name || `Товар EasyDrop №${x.item}`, price: x.sell, size: names["s" + x.size] || old?.size || "—", qty: 1, edk: k}); }
      o.items = [...m.values()]; o.total = o.items.reduce((s, i) => s + i.price * i.qty, 0);
    }
    const ttn = str(g.find(x => x.ttn)?.ttn); if(/^\d{10,20}$/.test(ttn) && ttn !== ed.ttn){ ed.ttn = ttn; if(o.ttn !== ttn){ o.ttn = ttn; log(`ТТН ${ttn}`); } }
    // статус чіпаємо, лише коли він змінився в EasyDrop: ручні правки в CRM лишаються, назад («Підтверджено» → «Нове») не відкочуємо
    ed.name = stats[use[0].st]?.name || {new: "Чекає прийняття", accepted: "Прийнято", returned: "Повернення", declined: "Відхилено"}[use[0].c] || "";
    const s = edStatus(use[0].c, stats[use[0].st]), cur = o.status || "Нове";
    if(s !== ed.st){ ed.st = s; if(s !== cur && ORDER_ST.indexOf(s) > ORDER_ST.indexOf(cur)){ o.status = s; log(`${s} · EasyDrop`); } }
    if(!isNew && JSON.stringify(o) !== before) updated++;
  }
  return {added, updated};
}
// назви товарів і розміри; продавцю EasyDrop може їх не віддавати — після трьох невдач не питаємо далі
async function edNames(rows){
  const names = {};
  for(const [key, path, make] of [["item_id", "item", x => ({brand: "", name: String(x.model || "").trim(), sku: String(x.code || "").trim()})], ["size_id", "size", x => String(x.val || "").trim()]]){
    let miss = 0;
    for(const id of new Set(rows.map(r => +r[key]).filter(Boolean))){
      if(miss >= 3) break;
      const x = await edGet(`${path}/?id=${id}`).then(a => a[0], () => null);
      if(x){ names[path[0] + id] = make(x); miss = 0; } else miss++;
    }
  }
  return names;
}
function edSay(text, bad){ const el = $("#edSt"); if(el){ el.textContent = text; el.classList.toggle("danger", !!bad); } }
async function edSync(manual){
  if(edRun || !edKey()) return; edRun = true; edLast = Date.now(); edSay("Синхронізую…");
  try {
    edStats ||= Object.fromEntries((await edGet("delivery-status/")).map(x => { let codes = []; try { codes = JSON.parse(x.values).map(Number); } catch {} return [x.id, {name: String(x.name || ""), codes}]; }));
    const from = localStorage.getItem(ED_T) || new Date(Date.now() - ED_DAYS * 864e5).toISOString(), rows = [];
    for(let before = "";;){
      const page = await edGet(`order/?limit=100&modified_from=${encodeURIComponent(from)}${before && "&before_order_id=" + before}`);
      rows.push(...page); if(page.length < 100) break;
      before = Math.min(...page.map(x => x.order_id));
    }
    const names = await edNames(rows), cur = orders[oSel];
    const res = edApply(orders, rows, edStats, names);
    if(res.added || res.updated){
      orders.sort((a, b) => String(a.date).localeCompare(String(b.date))); oSel = cur ? orders.indexOf(cur) : oSel;
      if(!saveOrders()) throw Error("Немає місця в браузері");
      if($("#vOrders").hidden) renderStats(); else renderOrders();
      while(busy()) await new Promise(ok => setTimeout(ok, 200));
      if($("#cloudSt")?.classList.contains("bad")) throw Error("Не вдалося зберегти в базі"); // позначку часу не рухаємо — наступна спроба забере те саме
    }
    if(rows.length) localStorage.setItem(ED_T, rows.map(r => r.last_modified).sort().at(-1));
    edSay(`Підключено · перевірено о ${new Date().toLocaleTimeString("uk-UA", {hour: "2-digit", minute: "2-digit"})}`);
    if(manual || res.added || res.updated) toast(res.added || res.updated ? `EasyDrop: нових ${res.added}, оновлено ${res.updated}` : "EasyDrop: змін немає");
  } catch(e){ console.warn(e); const m = e instanceof TypeError ? "Немає зв'язку з EasyDrop" : e.message; edSay(m, true); if(manual) toast(m); }
  finally { edRun = false; }
}
function edUi(){ const on = !!edKey(); $("#edNow").hidden = $("#edOff").hidden = $("#edBar").hidden = !on; $("#edForm").key.placeholder = on ? "Ключ збережено" : "Встав ключ із кабінету"; if(!on) edSay("Не підключено"); }
$("#edForm").addEventListener("submit", e => {
  e.preventDefault(); const k = e.target.key.value.trim(); if(!k) return toast("Встав API-ключ");
  if(!/^[\x21-\x7e]+$/.test(k)) return toast("У ключі зайві символи — скопіюй його ще раз");
  localStorage.setItem(ED_KEY, k); localStorage.removeItem(ED_T); e.target.reset(); edUi(); edSync(true);
});
$("#edNow").onclick = $("#edBar").onclick = () => edSync(true);
$("#edOff").onclick = () => { if(!confirm("Відключити EasyDrop на цьому пристрої? Замовлення в CRM залишаться.")) return; [ED_KEY, ED_T].forEach(k => localStorage.removeItem(k)); edUi(); };
// ---------- товари: YML-вивантаження з кабінету («Експорт товарів на Prom»), за посиланням або файлом ----------
// посилання може містити таємний код, тому, як і ключ, лежить лише в цьому браузері
const ED_FEED = "r2man_ed_feed", ED_FEED_T = "r2man_ed_feed_t", ED_FEED_EVERY = 60 * 60000, ED_OUT = "Сховано автоматично: немає в EasyDrop";
const edFeed = () => { try { return JSON.parse(localStorage.getItem(ED_FEED)) || {}; } catch { return {}; } };
const edUrlOk = u => { try { const x = new URL(u); return x.protocol === "https:" && (x.hostname === "easydrop.one" || x.hostname.endsWith(".easydrop.one")); } catch { return false; } };
const edNorm = p => fullName(p).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
// товари, які вже є: за артикулом EasyDrop, інакше за точною назвою. Чого у файлі немає — не чіпаємо: файл міг прийти неповним
function edMerge(list, r){
  const by = new Map(), names = new Map(), fresh = [], n = {upd: 0, out: 0, back: 0};
  for(const p of list){
    const skus = (p.sups || []).filter(s => s.s === "EasyDrop" && s.sku); skus.forEach(s => by.set(s.sku, p));
    if(!skus.length) names.set(edNorm(p), names.has(edNorm(p)) ? null : p); // дві однакові назви — не вгадуємо
  }
  for(const f of r.list){
    const sku = f.sups?.find(s => s.s === "EasyDrop")?.sku || "", cur = by.get(sku) || names.get(edNorm(f)), i = r.info.get(f.id);
    if(!cur){ fresh.push(f); continue; }
    const before = JSON.stringify(cur);
    if(!by.has(sku) && sku){ (cur.sups ||= []).push({s: "EasyDrop", sku}); by.set(sku, cur); }
    if((cur.sups || []).every(s => s.s === "EasyDrop") && !cur.pre){ // є інший постачальник або це «під замовлення» — розміри й наявність лишаємо як є
      if(f.cost) cur.cost = f.cost;
      const auto = (cur.note || "").includes(ED_OUT);
      if(!i.avail){ if(!cur.hidden){ cur.hidden = true; cur.note = [ED_OUT, cur.note].filter(Boolean).join("\n"); n.out++; } }
      else {
        if(i.sized && f.sizes.join() !== cur.sizes.join()) cur.sizes = [...f.sizes];
        if(auto){ cur.note = cur.note.split("\n").filter(l => l !== ED_OUT).join("\n"); if(!cur.note) delete cur.note; if(cur.hidden){ delete cur.hidden; n.back++; } }
      }
    }
    if(JSON.stringify(cur) !== before) n.upd++;
  }
  return {...n, fresh};
}
function edFeedSay(text, bad){ const el = $("#edFeedSt"); el.textContent = text; el.classList.toggle("danger", !!bad); }
let edFeedRun = false;
// manual — людина натиснула кнопку: лише тоді пропонуємо додати нові товари; сама CRM тільки оновлює ті, що є
async function edItems(xml, manual){
  if(edFeedRun) return; edFeedRun = true; localStorage.setItem(ED_FEED_T, Date.now());
  try {
    if(!xml){
      const u = edFeed().url; if(!edUrlOk(u)) throw Error("Встав посилання на YML з easydrop.one або вибери файл");
      edFeedSay("Завантажую товари…"); const res = await fetch(u, {credentials: "omit"}); if(!res.ok) throw Error(`EasyDrop не віддав файл (помилка ${res.status})`);
      xml = await res.text();
    }
    let r; try { r = mydropParse(xml, edFeed().uah || 0, new Set(), "EasyDrop"); } catch { throw Error("Це не YML-файл з товарами. Посилання має відкривати сам файл, а не сторінку кабінету"); }
    if(!manual && busy()) return;
    const m = edMerge(items, r), add = manual && m.fresh.length && confirm(`У файлі ${r.total} товарів, з них нових: ${m.fresh.length}.\nДодати нові як приховані? Перевір категорію, ціну й фото, а тоді відкрий їх на сайті.`);
    if(add){ let id = nextId(); items.push(...m.fresh.map(p => ({...p, id: id++}))); }
    if(add || m.upd){ if(!saveItems()) throw Error("Немає місця в браузері"); if(add){ $("#aStatus").value = "hidden"; show("products"); } else if($("#vProducts").hidden) renderStats(); else renderRows(); }
    const text = `оновлено ${m.upd}${m.out ? `, сховано ${m.out} (немає в наявності)` : ""}${m.back ? `, знову на сайті ${m.back}` : ""}${add ? `, додано ${m.fresh.length}` : m.fresh.length ? `, ще не додано ${m.fresh.length}` : ""}`;
    edFeedSay(`${new Date().toLocaleTimeString("uk-UA", {hour: "2-digit", minute: "2-digit"})}: ${text}`);
    if(manual || m.upd) toast(`Товари EasyDrop: ${text}`);
  } catch(e){ console.warn(e); const t = e instanceof TypeError ? "Не вдалося відкрити посилання. Скачай файл у кабінеті й вибери його тут" : e.message; edFeedSay(t, true); if(manual) toast(t); }
  finally { edFeedRun = false; }
}
function edFeedKeep(){
  const f = $("#edFeed"), old = edFeed(), url = f.url.value.trim() || old.url || "", uah = Math.min(100000, Math.max(0, Math.round(+f.uah.value || 0)));
  if(url && !edUrlOk(url)){ toast("Посилання має бути з https://easydrop.one"); return false; }
  localStorage.setItem(ED_FEED, JSON.stringify({url, uah})); f.url.value = ""; edFeedUi(); return true;
}
function edFeedUi(){ const f = $("#edFeed"), d = edFeed(); f.url.placeholder = d.url ? "Посилання збережено" : "https://easydrop.one/…"; f.uah.value = d.uah || ""; $("#edFeedOff").hidden = !d.url; if(!d.url) edFeedSay(""); }
$("#edFeed").addEventListener("submit", e => { e.preventDefault(); if(edFeedKeep()) edItems("", true); });
$("#edFile").addEventListener("change", async e => { const f = e.target.files[0]; e.target.value = ""; if(f && edFeedKeep()) edItems(await f.text(), true); });
$("#edFeedOff").onclick = () => { if(!confirm("Прибрати посилання? Товари в CRM залишаться, але наявність більше не оновлюватиметься.")) return; [ED_FEED, ED_FEED_T].forEach(k => localStorage.removeItem(k)); edFeedUi(); };
edFeedUi();
// сама перевіряє кожні 5 хв, поки CRM відкрита; не заважає, якщо щось друкують чи відкрите вікно
setInterval(() => {
  if(document.hidden || $("#lock") || (CLOUD && !cloudOn) || busy() || $("dialog[open]") || document.activeElement?.closest("#opanel,.price-ed,#rows")) return;
  if(Date.now() - edLast >= ED_EVERY && edKey()) edSync();
  else if(edFeed().url && Date.now() - (+localStorage.getItem(ED_FEED_T) || 0) >= ED_FEED_EVERY) edItems();
}, 3000);
edUi(); if(edKey()) edSay("Підключено");
