/**
 * Bridge to the desktop (Electron) shell.
 *
 * In the browser `window.desktop` is undefined, so every card runs as a mock UI.
 * The Electron preload script exposes the same shape via
 * `contextBridge.exposeInMainWorld("desktop", { ... })`, and the cards run real
 * commands without UI changes. Keep in sync with electron/preload.cjs.
 */
export interface SysStats {
  cpu?: number;
  memTotalGb?: number;
  memUsedGb?: number;
  uptimeSec?: number;
  hostname?: string;
  os?: string;
  battery?: { pct?: number; onAc?: boolean } | null;
  /** Pin health % (full-charge / design capacity), null on desktops/no battery. */
  batteryHealth?: number | null;
  disks?: { name: string; freeGb: number; totalGb: number }[];
}

export interface DesktopBridge {
  data?: {
    /** Reads the local JSON data file; null when missing/unreadable. */
    read(): Promise<string | null>;
    /** Atomically writes the JSON data file on local disk. */
    write(text: string): Promise<void>;
    /** Absolute path of the data file. */
    path(): Promise<string>;
  };
  sys?: {
    stats(): Promise<SysStats>;
  };
  warp?: {
    status(): Promise<boolean>;
    setConnected(on: boolean): Promise<void>; // warp-cli connect / disconnect
  };
  vpn?: {
    setConnected(on: boolean, region: string, exePath?: string): Promise<void>;
    /** Native dialog to pick the VPN .exe; null when cancelled. */
    pickExe(): Promise<string | null>;
  };
  ahk?: {
    setRunning(path: string, on: boolean): Promise<void>;
    pickScript(): Promise<string | null>;
    /** Native dialog to pick a folder of .ahk scripts; null when cancelled. */
    pickFolder(): Promise<string | null>;
    /** Recursively lists .ahk file paths inside a folder. */
    scanFolder(dir: string): Promise<string[]>;
    /** .ahk scripts actually running right now (path + pid). */
    running(): Promise<{ pid: number; path: string }[]>;
  };
  openPath?(path: string): Promise<void>;
  pickFolder?(): Promise<string | null>;
}

declare global {
  interface Window {
    desktop?: DesktopBridge;
  }
}

export function getDesktop(): DesktopBridge | undefined {
  return typeof window === "undefined" ? undefined : window.desktop;
}

export const isDesktop = () => getDesktop() !== undefined;
