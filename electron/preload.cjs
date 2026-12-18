/**
 * Preload bridge: exposes window.desktop to the renderer.
 * Shape mirrors src/lib/home-hub/desktopBridge.ts — keep both in sync.
 */
const { contextBridge, ipcRenderer } = require("electron");

const invoke =
  (channel) =>
  (...args) =>
    ipcRenderer.invoke(channel, ...args);

contextBridge.exposeInMainWorld("desktop", {
  data: {
    read: invoke("ppr:data:read"),
    write: invoke("ppr:data:write"),
    path: invoke("ppr:data:path"),
  },
  warp: {
    status: invoke("ppr:warp:status"),
    setConnected: invoke("ppr:warp:set"),
  },
  vpn: {
    setConnected: invoke("ppr:vpn:set"),
    pickExe: invoke("ppr:vpn:pick-exe"),
  },
  ahk: {
    setRunning: invoke("ppr:ahk:set"),
    pickScript: invoke("ppr:ahk:pick-script"),
    pickFolder: invoke("ppr:ahk:pick-folder"),
    scanFolder: invoke("ppr:ahk:scan-folder"),
    running: invoke("ppr:ahk:running"),
  },
  sys: {
    stats: invoke("ppr:sys:stats"),
  },
  openPath: invoke("ppr:shell:open-path"),
  pickFolder: invoke("ppr:dialog:pick-folder"),
});
