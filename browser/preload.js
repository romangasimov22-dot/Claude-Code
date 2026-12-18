const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('nova', {
  platform: process.platform,
  onCmd: (cb) => ipcRenderer.on('cmd', (_e, cmd, arg) => cb(cmd, arg)),
  setAdblock: (on) => ipcRenderer.send('adblock', on),
  clearData: () => ipcRenderer.invoke('clear-data'),
  importChrome: () => ipcRenderer.invoke('import-chrome')
});
