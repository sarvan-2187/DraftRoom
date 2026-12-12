// The only bridge the page gets: save the current print layout as a PDF.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("draftroom", {
  savePdf: (name) => ipcRenderer.invoke("draftroom:savePdf", String(name || "")),
});
