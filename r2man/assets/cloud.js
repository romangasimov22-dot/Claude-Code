// Спільна база (Supabase). Якщо config.js порожній — CLOUD = null і все працює локально, як раніше.
// поля товару, яких не бачить сайт
const R2_PRIVATE = ["sups", "note", "cost", "costCn", "supplier", "supSku"]; // supplier/supSku — старий формат (до кількох постачальників)
const CLOUD = (() => {
  const c = window.R2_SUPABASE || {};
  if(!c.url || !c.key || !window.supabase) return null;
  // сайт завжди ходить у базу як анонімний відвідувач; вхід зберігається лише в CRM
  const sb = window.supabase.createClient(c.url, c.key, {auth: {persistSession: !!window.R2_ADMIN, storageKey: "r2man_auth"}});
  const ok = ({data, error}) => { if(error) throw error; return data; };
  // товар у базі: data — те, що бачить сайт; private — лише для CRM (постачальник, закупівля, артикул постачальника)
  const toRow = (p, pos) => { const data = {...p}, priv = {}; for(const k of R2_PRIVATE) if(k in data){ priv[k] = data[k]; delete data[k]; } return {id: p.id, pos, data, private: priv}; };
  const fromRow = r => ({...r.data, ...(r.private || {}), id: r.id});
  let snapP = new Map(), snapO = new Map(); // що зараз лежить у базі — щоб відправляти лише змінене
  const rememberP = list => { snapP = new Map(list.map((p,i) => [p.id, JSON.stringify(toRow(p,i))])); };
  const rememberO = list => { snapO = new Map(list.map(o => [o.id, JSON.stringify(o)])); };
  return {
    sb,
    // сайт: публічні товари й налаштування
    async loadShop(){
      const [ps, kv] = await Promise.all([
        sb.from("products").select("id,pos,data").order("pos").then(ok),
        sb.from("kv").select("value").eq("key", "settings").maybeSingle().then(ok),
      ]);
      return {products: ps.map(fromRow), settings: kv?.value || null};
    },
    // фото товарів — у сховищі (bucket «photos»), у товарі лишається коротке посилання; кеш у браузері на рік
    async uploadPhoto(dataUrl){
      const blob = await (await fetch(dataUrl)).blob(), path = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}.jpg`;
      ok(await sb.storage.from("photos").upload(path, blob, {contentType: "image/jpeg", cacheControl: "31536000"}));
      return sb.storage.from("photos").getPublicUrl(path).data.publicUrl;
    },
    async addOrder(o){ ok(await sb.from("orders").insert({id: o.id, data: o})); },
    // CRM
    async session(){ return (await sb.auth.getSession()).data.session; },
    async login(email, password){ ok(await sb.auth.signInWithPassword({email, password})); },
    async logout(){ await sb.auth.signOut(); },
    async setPassword(password){ ok(await sb.auth.updateUser({password})); },
    async isStaff(){ return (ok(await sb.from("staff").select("email").limit(1))).length > 0; },
    async loadAdmin(){
      const [ps, os, kv] = await Promise.all([
        sb.from("products").select("id,pos,data,private").order("pos").then(ok),
        sb.from("orders").select("data").order("created_at").then(ok),
        sb.from("kv").select("key,value").then(ok),
      ]);
      const products = ps.map(fromRow), orders = os.map(r => r.data).sort((a,b) => String(a.date).localeCompare(String(b.date))), k = Object.fromEntries(kv.map(r => [r.key, r.value]));
      rememberP(products); rememberO(orders);
      return {products, orders, settings: k.settings || null, suppliers: k.suppliers || null};
    },
    async saveProducts(list){
      const rows = list.map(toRow), ids = new Set(list.map(p => p.id));
      const changed = rows.filter(r => snapP.get(r.id) !== JSON.stringify(r));
      const gone = [...snapP.keys()].filter(id => !ids.has(id));
      if(changed.length) ok(await sb.from("products").upsert(changed));
      if(gone.length) ok(await sb.from("products").delete().in("id", gone));
      rememberP(list); return changed.length + gone.length;
    },
    async saveOrders(list){
      const ids = new Set(list.map(o => o.id));
      const changed = list.filter(o => snapO.get(o.id) !== JSON.stringify(o)).map(o => ({id: o.id, data: o,
        created_at: new Date(isNaN(new Date(o.date)) ? Date.now() : o.date).toISOString()})); // справжня дата: інакше імпорт пачки старих замовлень вмикає ліміт «30 за 10 хв» і блокує покупців
      const gone = [...snapO.keys()].filter(id => !ids.has(id));
      if(changed.length) ok(await sb.from("orders").upsert(changed));
      if(gone.length) ok(await sb.from("orders").delete().in("id", gone));
      rememberO(list); return changed.length + gone.length;
    },
    async setKV(key, value){ ok(await sb.from("kv").upsert({key, value})); },
    // чат: клієнт бачить лише свою розмову (знає її uuid), працівники — усі
    async chatRead(thread, after = 0){ return ok(await sb.rpc("chat_read", {t: thread, after})); },
    async chatSend(thread, body, name = "", staff = false, who = {}){
      const row = {thread, body, name: String(name).slice(0, 60), staff, login: String(who.login || "").slice(0, 40), phone: String(who.phone || "").slice(0, 20)};
      const r = await sb.from("chat").insert(row);
      // база ще без колонок login/phone (не запустили новий SQL) — надсилаємо без них
      if(r.error && /login|phone/.test(r.error.message)){ delete row.login; delete row.phone; return ok(await sb.from("chat").insert(row)); }
      ok(r);
    },
    // акаунти покупців: сайт зберігає профіль (без пароля), CRM читає всі
    async customerSave(login, token, data){ return ok(await sb.rpc("customer_save", {l: login, tok: token, d: data})); }, // "ok" | "blocked" | "gone" | "other"
    async customers(){ return ok(await sb.from("customers").select("*").order("created_at")); },
    async customerBlock(login, b){ ok(await sb.rpc("customer_block", {l: login, b})); },
    async customerDelete(login){ ok(await sb.rpc("customer_delete", {l: login})); },
    // відгуки: сайт бачить лише схвалені (RLS), новий відгук іде на перевірку
    async refBonus(login){ return ok(await sb.rpc("ref_bonus", {l: login})) || 0; }, // скільки знижок «за друзів» доступно
    async orderCount(login){ return ok(await sb.rpc("order_count", {l: login})) || 0; }, // для «кожне N-те замовлення зі знижкою»
    async reviews(){ return ok(await sb.from("reviews").select("id,created_at,name,stars,body").order("created_at", {ascending: false}).limit(60)); },
    async reviewAdd(r){ ok(await sb.from("reviews").insert(r)); },
    async reviewsAll(){ return ok(await sb.from("reviews").select("*").order("created_at", {ascending: false}).limit(500)); },
    async reviewSet(id, approved){ ok(await sb.from("reviews").update({approved}).eq("id", id)); },
    async reviewDel(id){ ok(await sb.from("reviews").delete().eq("id", id)); },
    async chatAll(after = 0){ return ok(await sb.from("chat").select("*").gt("id", after).order("id").limit(1000)); },
  };
})();
window.R2_CLOUD = !!CLOUD;
