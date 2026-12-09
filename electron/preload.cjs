const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  const listener = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('theiaElectron', {
  tcp: {
    start: (port) => ipcRenderer.invoke('theia:tcp-start', port),
    stop: () => ipcRenderer.invoke('theia:tcp-stop'),
    send: (data) => ipcRenderer.invoke('theia:tcp-send', data),
    onData: (callback) => subscribe('theia:tcp-data', callback),
    onDisconnect: (callback) => subscribe('theia:tcp-disconnected', callback),
  },
});
