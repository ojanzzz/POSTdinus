const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("postdinusDesktop", {
  isDesktop: true,
  platform: process.platform,
});
