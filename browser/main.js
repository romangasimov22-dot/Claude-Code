const { app, BrowserWindow, Menu, session, ipcMain } = require('electron');
const path = require('path');
const { ElectronBlocker } = require('@ghostery/adblocker-electron');

let win;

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

app.whenReady().then(() => {
  ElectronBlocker.fromPrebuiltAdsAndTracking(fetch)
    .then((b) => { blocker = b; applyBlock(); })
    .catch((e) => console.warn('Adblock off:', e.message));
  createWindow();
});

app.on('window-all-closed', () => app.quit());
