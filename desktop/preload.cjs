const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld(
  'cirra',
  Object.freeze({
    call: (method, ...args) => ipcRenderer.invoke('cirra', method, ...args),
    listen: (fn) => ipcRenderer.on('cirra-event', (_event, type, data) => fn(type, data)),
  }),
);
