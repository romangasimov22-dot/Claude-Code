/* сайт темний, поки відвідувач сам не ввімкне світлу; адмінка — за темою пристрою.
   тема ставиться до показу сторінки, щоб не блимало; окремий файл — щоб CSP могла заборонити вбудовані скрипти */
try{var t=localStorage.getItem("r2man_theme");if(t==="dark"||(!t&&(!document.currentScript.hasAttribute("data-admin")||matchMedia("(prefers-color-scheme: dark)").matches)))document.documentElement.dataset.theme="dark"}catch(e){}
if(document.currentScript && document.currentScript.hasAttribute("data-admin")) window.R2_ADMIN = true; // admin.html: сесія менеджера зберігається
// хостинг тримає index.html і admin.html у браузері 30 днів; після кожної нової версії один раз перекачуємо їх повз кеш
try{var v=document.currentScript.src.split("?")[1]||"";if(/^http/.test(location.protocol)&&localStorage.getItem("r2man_v")!==v)Promise.all(["index.html","admin.html"].map(function(u){return fetch(u,{cache:"reload"})})).then(function(){localStorage.setItem("r2man_v",v)}).catch(function(){})}catch(e){}
