const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('nova', {
  platform: process.platform,
  webviewPreload: ipcRenderer.sendSync('wv-preload'),
  onCmd: (cb) => ipcRenderer.on('cmd', (_e, cmd, arg) => cb(cmd, arg)),
  setAdblock: (on) => ipcRenderer.send('adblock', on),
  clearData: () => ipcRenderer.invoke('clear-data'),
  importChrome: () => ipcRenderer.invoke('import-chrome'),
  getGpu: () => ipcRenderer.invoke('get-gpu'),
  setGpu: (on) => ipcRenderer.invoke('set-gpu', on),
  pwGet: (origin) => ipcRenderer.invoke('pw-get', origin),
  pwSave: (cred) => ipcRenderer.invoke('pw-save', cred),
  pwList: () => ipcRenderer.invoke('pw-list'),
  pwReveal: (i) => ipcRenderer.invoke('pw-reveal', i),
  pwDelete: (i) => ipcRenderer.invoke('pw-delete', i),
  pwClear: () => ipcRenderer.invoke('pw-clear')
});
