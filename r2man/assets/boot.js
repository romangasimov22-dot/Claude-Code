/* Є спільна база — товари беремо з неї напряму (без бібліотеки, паралельно з нею).
   Є збережена копія — показуємо її майже одразу; свіжі дані прийдуть пізніше й запропонують оновити.
   Демо-товари з products.js при підключеній базі не показуються ніколи. */
(function(){
  var V = (document.currentScript.src.split("?")[1] || ""); V = V ? "?" + V : ""; // версія з index.html, щоб після оновлення не брався старий кеш
  var load = function(src){ return new Promise(function(ok, no){ var s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = no; document.body.append(s); }); };
  // app.js не дійшов до кінця — у кеші браузера змішались старі й нові файли (сайт відкрили під час заливки):
  // перекачуємо все повз кеш і перезавантажуємо; до 6 спроб, бо заливка може ще тривати
  var heal = function(){
    if(window.R2_READY){ try { sessionStorage.removeItem("r2man_heal"); } catch(e){} return; }
    var n = 6; try { n = +sessionStorage.getItem("r2man_heal") || 0; sessionStorage.setItem("r2man_heal", n + 1); } catch(e){}
    if(n >= 6) return;
    setTimeout(function(){
      var urls = ["assets/app.js" + V, "assets/cloud.js" + V].concat([].map.call(document.querySelectorAll('script[src*="assets/"],link[href*="assets/"]'), function(x){ return x.src || x.href; }));
      Promise.all(urls.map(function(u){ return fetch(u, {cache: "reload"}).catch(function(){}); })).then(function(){ location.reload(); });
    }, n ? 20000 : 0);
  };
  var app = function(){ load("assets/app.js" + V).then(heal, heal); };
  var C = window.R2_SUPABASE;
  if(!(C && C.url && C.key)) return app();

  var wait = function(ms){ return new Promise(function(_, no){ setTimeout(function(){ no(new Error("timeout")); }, ms); }); };
  var api = function(path){
    return fetch(C.url.replace(/\/$/, "") + "/rest/v1/" + path, {headers: {apikey: C.key, Authorization: "Bearer " + C.key}})
      .then(function(r){ if(!r.ok) throw new Error("HTTP " + r.status); return r.json(); });
  };
  var use = function(d){ window.R2_PRODUCTS = d.products; if(d.settings) window.R2_SETTINGS = Object.assign({}, window.R2_SETTINGS, d.settings); };
  var cache = null; try { cache = JSON.parse(localStorage.getItem("r2man_shop")); } catch(e){}
  if(!(cache && cache.products && cache.products.length)) cache = null;

  var fresh = Promise.all([api("products?select=id,pos,data&order=pos"), api("kv?select=value&key=eq.settings")]).then(function(r){
    var d = {products: r[0].map(function(x){ var p = x.data || {}; p.id = x.id; return p; }), settings: (r[1][0] && r[1][0].value) || null};
    var s = JSON.stringify(d);
    try { localStorage.setItem("r2man_shop", s); } catch(e){} // запас на випадок, якщо база не відповість
    return {d: d, s: s};
  });
  var lib = load("assets/vendor/supabase.js" + V).then(function(){ return load("assets/cloud.js" + V); }).catch(function(e){ console.warn("Бібліотека бази не завантажилась", e); });

  // є копія — чекаємо свіже недовго; копії нема — чекаємо довше, показуючи заглушки карток
  var shown = Promise.race([fresh, wait(cache ? 1500 : 15000)]).then(function(f){ use(f.d); return f.s; }, function(e){
    if(cache){ use(cache); console.warn("Показую збережену копію каталогу", e); return JSON.stringify(cache); }
    window.R2_PRODUCTS = []; window.R2_OFFLINE = true; console.warn("Каталог не завантажився", e); return null;
  });
  Promise.all([shown, lib]).then(function(r){
    app();
    fresh.then(function(f){ if(f.s !== r[0]) offer(); }, function(){});
  });

  // свіжі дані прийшли вже після показу і відрізняються — пропонуємо оновити сторінку
  function offer(){
    var b = document.createElement("button");
    b.className = "upd-btn"; b.type = "button"; b.textContent = "Каталог оновився — показати";
    b.onclick = function(){ location.reload(); };
    document.body.append(b);
  }
})();
