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
// сама перевіряє кожні 5 хв, поки CRM відкрита; не заважає, якщо щось друкують чи відкрите вікно
setInterval(() => { if(Date.now() - edLast < ED_EVERY || document.hidden || $("#lock") || (CLOUD && !cloudOn) || busy() || $("dialog[open]") || document.activeElement?.closest("#opanel")) return; edSync(); }, 3000);
edUi(); if(edKey()) edSay("Підключено");
