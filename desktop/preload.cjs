const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("postdinusDesktop", {
  isDesktop: true,
  platform: process.platform,
  getVersion: () => ipcRenderer.invoke("app:get-version"),
  checkForUpdates: () => ipcRenderer.invoke("updater:check"),
  downloadAndInstallUpdate: (payload) => ipcRenderer.invoke("updater:download-install", payload),
  openExternal: (url) => ipcRenderer.invoke("app:open-external", url),
  listPrinters: () => ipcRenderer.invoke("print:list-printers"),
  silentPrint: (html, options) => ipcRenderer.invoke("print:silent", { html, options }),
  onUpdateProgress: (cb) => {
    const handler = (_event, data) => cb(data);
    ipcRenderer.on("updater:progress", handler);
    return () => ipcRenderer.removeListener("updater:progress", handler);
  },
});
