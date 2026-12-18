import { useEffect, useState } from "react";

export interface AhkScript {
  id: string;
  name: string;
  path: string;
  enabled: boolean;
}

export interface HubState {
  warpOn: boolean;
  vpnOn: boolean;
  vpnRegion: string;
  /** Absolute path of the VPN .exe launched by the "VPN đổi vùng" toggle. */
  vpnExe: string;
  /** Folder scanned for .ahk scripts (e.g. D:\Scripts). */
  ahkFolder: string;
  scripts: AhkScript[];
  docsPath: string;
}

export const VPN_REGIONS = [
  { id: "sg", label: "🇸🇬 Singapore" },
  { id: "jp", label: "🇯🇵 Nhật Bản" },
  { id: "us", label: "🇺🇸 Mỹ" },
  { id: "kr", label: "🇰🇷 Hàn Quốc" },
] as const;

export const DEFAULT_HUB_STATE: HubState = {
  warpOn: false,
  vpnOn: false,
  vpnRegion: "sg",
  vpnExe: "",
  ahkFolder: "D:\\Scripts",
  scripts: [
    { id: "s1", name: "Gõ tắt tiếng Việt", path: "C:\\Scripts\\hotstrings.ahk", enabled: true },
    {
      id: "s2",
      name: "Ghim cửa sổ lên trên",
      path: "C:\\Scripts\\always-on-top.ahk",
      enabled: false,
    },
    { id: "s3", name: "Phím tắt âm lượng", path: "C:\\Scripts\\volume-keys.ahk", enabled: false },
  ],
  docsPath: "C:\\Users\\Documents",
};

const KEY = "ppr.homeHub";

export function loadHubState(): HubState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_HUB_STATE;
    const v = JSON.parse(raw) as Partial<HubState>;
    return {
      ...DEFAULT_HUB_STATE,
      ...v,
      scripts: Array.isArray(v.scripts) ? v.scripts : DEFAULT_HUB_STATE.scripts,
    };
  } catch {
    return DEFAULT_HUB_STATE;
  }
}

/** Card settings for the Home Hub, kept in localStorage (separate from tracker data). */
export function useHubState() {
  const [state, setState] = useState<HubState>(loadHubState);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* storage unavailable */
    }
  }, [state]);
  const patch = (p: Partial<HubState> | ((s: HubState) => Partial<HubState>)) =>
    setState((s) => ({ ...s, ...(typeof p === "function" ? p(s) : p) }));
  return [state, patch] as const;
}

/** Turns "C:\\x\\my-script.ahk" into "my-script". */
export function scriptNameFromPath(path: string): string {
  const base = path.trim().split(/[\\/]/).pop() ?? "";
  return base.replace(/\.ahk$/i, "") || "Script mới";
}
