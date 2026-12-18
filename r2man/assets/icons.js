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
