const { app, BrowserWindow, Menu, session, ipcMain, safeStorage } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');
const fs = require('fs');
const crypto = require('crypto');

// Sandboxed preloads can't resolve paths; hand the webview preload URL to the renderer.
ipcMain.on('wv-preload', (e) => { e.returnValue = pathToFileURL(path.join(__dirname, 'webview-preload.js')).href; });
const { ElectronBlocker } = require('@ghostery/adblocker-electron');

let win;

/* ---------- password manager ----------
 * Saved logins are encrypted at rest: Windows DPAPI via safeStorage, with a
 * local AES-256-GCM key as fallback. Plaintext is never written to disk. */
const pwFile = () => path.join(app.getPath('userData'), 'logins.dat');
const keyFile = () => path.join(app.getPath('userData'), 'logins.key');
const useSafe = (() => { try { return safeStorage.isEncryptionAvailable(); } catch { return false; } })();
function localKey() {
  const f = keyFile();
  if (!fs.existsSync(f)) { fs.writeFileSync(f, crypto.randomBytes(32)); try { fs.chmodSync(f, 0o600); } catch {} }
  return fs.readFileSync(f);
}
function enc(str) {
  if (useSafe) return safeStorage.encryptString(str);
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', localKey(), iv);
  const body = Buffer.concat([c.update(str, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]);
}
function dec(buf) {
  if (useSafe) return safeStorage.decryptString(buf);
  const d = crypto.createDecipheriv('aes-256-gcm', localKey(), buf.subarray(0, 12));
  d.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8');
}
let logins = null;
function loadLogins() {
  if (logins) return logins;
  try { logins = JSON.parse(dec(fs.readFileSync(pwFile()))); } catch { logins = []; }
  return logins;
}
function persistLogins() { try { fs.writeFileSync(pwFile(), enc(JSON.stringify(logins))); } catch (e) { console.warn('pw save failed', e.message); } }

ipcMain.handle('pw-get', (_e, origin) => loadLogins().filter(l => l.origin === origin).map(l => ({ username: l.username, password: l.password })));
ipcMain.handle('pw-save', (_e, { origin, username, password }) => {
  loadLogins();
  const i = logins.findIndex(l => l.origin === origin && l.username === username);
  if (i >= 0) logins[i].password = password; else logins.push({ origin, username, password });
  persistLogins();
});
ipcMain.handle('pw-list', () => loadLogins().map((l, i) => ({ i, origin: l.origin, username: l.username })));
ipcMain.handle('pw-reveal', (_e, i) => (loadLogins()[i] || {}).password || '');
ipcMain.handle('pw-delete', (_e, i) => { loadLogins(); if (i >= 0 && i < logins.length) { logins.splice(i, 1); persistLogins(); } });
ipcMain.handle('pw-clear', () => { logins = []; persistLogins(); });

/* ---------- GPU ----------
 * Some Windows GPUs paint a blank/black page inside <webview> when GPU
 * compositing is on. Default to software compositing for reliability; the
 * user can re-enable hardware acceleration in Settings (needs a restart). */
const gpuFile = () => path.join(app.getPath('userData'), 'hwaccel');
let hwAccel = false;
try { hwAccel = fs.readFileSync(gpuFile(), 'utf8').trim() === 'on'; } catch {}
if (!hwAccel) app.disableHardwareAcceleration();
ipcMain.handle('get-gpu', () => hwAccel);
ipcMain.handle('set-gpu', (_e, on) => { try { fs.writeFileSync(gpuFile(), on ? 'on' : 'off'); } catch {} });

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 820, minWidth: 600, minHeight: 400,
    backgroundColor: '#111114',
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'build/icon.png'),
    // Own tab strip in the title bar; Windows/Linux keep native min/max/close buttons drawn over it.
    titleBarStyle: 'hidden',
    titleBarOverlay: process.platform === 'darwin' ? true : { color: '#111114', symbolColor: '#a0a0ad', height: 42 },
    webPreferences: { preload: path.join(__dirname, 'preload.js'), webviewTag: true }
  });
  win.loadFile('index.html');
}

// Hidden menu = global hotkeys that work even when focus is inside the page.
const send = (cmd) => () => win && win.webContents.send('cmd', cmd);
Menu.setApplicationMenu(Menu.buildFromTemplate([{
  label: 'Nova',
  submenu: [
    { label: 'Нова вкладка', accelerator: 'CmdOrCtrl+T', click: send('new-tab') },
    { label: 'Закрити вкладку', accelerator: 'CmdOrCtrl+W', click: send('close-tab') },
    { label: 'Відновити вкладку', accelerator: 'CmdOrCtrl+Shift+T', click: send('reopen-tab') },
    { label: 'Наступна вкладка', accelerator: 'Ctrl+Tab', click: send('next-tab') },
    { label: 'Попередня вкладка', accelerator: 'Ctrl+Shift+Tab', click: send('prev-tab') },
    { label: 'Адресний рядок', accelerator: 'CmdOrCtrl+L', click: send('focus-url') },
    { label: 'Пошук на сторінці', accelerator: 'CmdOrCtrl+F', click: send('find') },
    { label: 'Оновити', accelerator: 'CmdOrCtrl+R', click: send('reload') },
    { label: 'Оновити', accelerator: 'F5', click: send('reload'), visible: false },
    { label: 'Назад', accelerator: 'Alt+Left', click: send('back') },
    { label: 'Вперед', accelerator: 'Alt+Right', click: send('forward') },
    { label: 'Історія', accelerator: 'CmdOrCtrl+H', click: send('history') },
    { label: 'Налаштування', accelerator: 'CmdOrCtrl+,', click: send('settings') },
    { label: 'Закладка', accelerator: 'CmdOrCtrl+D', click: send('bookmark') },
    { label: 'Збільшити', accelerator: 'CmdOrCtrl+=', click: send('zoom-in') },
    { label: 'Зменшити', accelerator: 'CmdOrCtrl+-', click: send('zoom-out') },
    { label: 'Скинути масштаб', accelerator: 'CmdOrCtrl+0', click: send('zoom-reset') },
    { label: 'Повний екран', accelerator: 'F11', click: () => win.setFullScreen(!win.isFullScreen()) },
    { label: 'DevTools', accelerator: 'F12', click: send('devtools') },
    { role: 'copy' }, { role: 'paste' }, { role: 'cut' }, { role: 'selectAll' }, { role: 'undo' }, { role: 'redo' },
    { role: 'quit' }
  ]
}]));

// Links with target=_blank / window.open open as a new tab instead of a new window.
app.on('web-contents-created', (_e, wc) => {
  if (wc.getType() !== 'webview') return;
  wc.setWindowOpenHandler(({ url }) => {
    win.webContents.send('cmd', 'open-url', url);
    return { action: 'deny' };
  });
});

// Ads + trackers blocked network-wide (also YouTube ads). Offline start = no blocking, browser still works.
let blocker, blocking = false, wantBlock = true;
function applyBlock() {
  if (!blocker || blocking === wantBlock) return;
  const web = session.fromPartition('persist:web');
  wantBlock ? blocker.enableBlockingInSession(web) : blocker.disableBlockingInSession(web);
  blocking = wantBlock;
}
ipcMain.on('adblock', (_e, on) => { wantBlock = !!on; applyBlock(); });
ipcMain.handle('clear-data', async () => {
  const web = session.fromPartition('persist:web');
  await web.clearStorageData();
  await web.clearCache();
});

// Import bookmarks from a Chromium browser's unencrypted "Bookmarks" JSON file.
// Passwords are NOT read here: they are OS-encrypted and need a real password manager.
ipcMain.handle('import-chrome', () => {
  const home = app.getPath('home');
  const roots = process.platform === 'win32'
    ? [['Chrome', `${process.env.LOCALAPPDATA}\\Google\\Chrome\\User Data`],
       ['Edge', `${process.env.LOCALAPPDATA}\\Microsoft\\Edge\\User Data`],
       ['Brave', `${process.env.LOCALAPPDATA}\\BraveSoftware\\Brave-Browser\\User Data`]]
    : process.platform === 'darwin'
    ? [['Chrome', `${home}/Library/Application Support/Google/Chrome`],
       ['Edge', `${home}/Library/Application Support/Microsoft Edge`],
       ['Brave', `${home}/Library/Application Support/BraveSoftware/Brave-Browser`]]
    : [['Chrome', `${home}/.config/google-chrome`],
       ['Chromium', `${home}/.config/chromium`],
       ['Brave', `${home}/.config/BraveSoftware/Brave-Browser`]];

  const out = [], seen = new Set();
  const walk = (node) => {
    if (!node) return;
    if (node.type === 'url' && node.url && /^https?:/i.test(node.url) && !seen.has(node.url)) {
      seen.add(node.url); out.push({ title: (node.name || node.url).slice(0, 40), url: node.url });
    }
    (node.children || []).forEach(walk);
  };
  for (const [name, dir] of roots) {
    let file = path.join(dir, 'Default', 'Bookmarks');
    if (!fs.existsSync(file)) file = path.join(dir, 'Bookmarks');
    if (!fs.existsSync(file)) continue;
    try {
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      Object.values(data.roots || {}).forEach(walk);
      if (out.length) return { source: name, marks: out };
    } catch { /* unreadable profile, try next */ }
  }
  return { source: null, marks: [] };
});

app.whenReady().then(() => {
  ElectronBlocker.fromPrebuiltAdsAndTracking(fetch)
    .then((b) => { blocker = b; applyBlock(); })
    .catch((e) => console.warn('Adblock off:', e.message));
  createWindow();
});

app.on('window-all-closed', () => app.quit());
