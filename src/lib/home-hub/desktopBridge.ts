/**
 * Bridge to the future desktop (Electron) shell.
 *
 * In the browser `window.desktop` is undefined, so every card runs as a mock UI.
 * The Electron preload script will later expose the same shape via
 * `contextBridge.exposeInMainWorld("desktop", { ... })`, and the cards start
 * running real commands without UI changes.
 */
export interface DesktopBridge {
  warp?: {
    status(): Promise<boolean>;
    setConnected(on: boolean): Promise<void>; // warp-cli connect / disconnect
  };
  vpn?: {
    setConnected(on: boolean, region: string): Promise<void>;
  };
  ahk?: {
    setRunning(path: string, on: boolean): Promise<void>;
    pickScript(): Promise<string | null>;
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
