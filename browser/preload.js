const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('nova', {
  onCmd: (cb) => ipcRenderer.on('cmd', (_e, cmd, arg) => cb(cmd, arg))
});
