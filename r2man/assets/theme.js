/* тема ставиться до показу сторінки, щоб не блимало; окремий файл — щоб CSP могла заборонити вбудовані скрипти */
try{var t=localStorage.getItem("r2man_theme");if(t==="dark"||(!t&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.dataset.theme="dark"}catch(e){}
if(document.currentScript && document.currentScript.hasAttribute("data-admin")) window.R2_ADMIN = true; // admin.html: сесія менеджера зберігається
