/* є спільна база — спершу беремо товари з неї (чекаємо до 4 с), інакше показуємо products.js */
(function(){
  var load = function(src){ return new Promise(function(ok, no){ var s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = no; document.body.append(s); }); };
  var app = function(){ load("assets/app.js"); };
  if(!(window.R2_SUPABASE && R2_SUPABASE.url && R2_SUPABASE.key)) return app();
  load("assets/vendor/supabase.js").then(function(){ return load("assets/cloud.js"); }).then(function(){
    return Promise.race([CLOUD.loadShop(), new Promise(function(_, no){ setTimeout(function(){ no(new Error("timeout")); }, 4000); })]);
  }).then(function(d){
    try { localStorage.setItem("r2man_shop", JSON.stringify(d)); } catch(e){} // запас на випадок, якщо база не відповість
    if(d.products.length) window.R2_PRODUCTS = d.products;
    if(d.settings) window.R2_SETTINGS = Object.assign({}, window.R2_SETTINGS, d.settings);
  }).catch(function(e){
    var d = null; try { d = JSON.parse(localStorage.getItem("r2man_shop")); } catch(_){}
    if(d && d.products && d.products.length){ window.R2_PRODUCTS = d.products; if(d.settings) window.R2_SETTINGS = Object.assign({}, window.R2_SETTINGS, d.settings); }
    console.warn("База недоступна — показую " + (d ? "останню збережену копію" : "assets/products.js"), e);
  }).then(app);
})();
