import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { toast } from "sonner";
import {
  BatteryCharging,
  Clock,
  Cpu,
  FolderOpen,
  FolderSearch,
  Globe,
  HardDrive,
  MemoryStick,
  Play,
  Plus,
  Power,
  Square,
  Terminal,
  Trash2,
} from "lucide-react";
import { getDesktop, isDesktop, type SysStats } from "@/lib/home-hub/desktopBridge";
import { scriptNameFromPath, type AhkScript, type HubState } from "@/lib/home-hub/hubState";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { HubCard, MockBadge } from "./HubCard";

/**
 * OPS DECK — a dark mission-control terminal card merging system vitals,
 * AutoHotkey process control and network toggles, plus a real command line
 * (`help` lists everything). Zero emoji: Lucide icons tinted per metric.
 * IPC-dependent features degrade to a labelled mock in the browser.
 */

type Patch = (p: Partial<HubState> | ((s: HubState) => Partial<HubState>)) => void;

interface LogLine {
  id: number;
  text: string;
  cls: "cmd" | "out" | "ok" | "err" | "dim";
}

const THEMES: Record<string, { label: string; color: string }> = {
  green: { label: "Xanh lá", color: "#4ade80" },
  amber: { label: "Hổ phách", color: "#fbbf24" },
  cyan: { label: "Lục lam", color: "#22d3ee" },
  ice: { label: "Băng", color: "#7dd3fc" },
  violet: { label: "Tím", color: "#a78bfa" },
  red: { label: "Đỏ", color: "#f87171" },
};
const THEME_KEY = "ppr.opsdeck.theme";
const MATRIX_KEY = "ppr.opsdeck.matrix";

const MATRIX_CHARS = "0123456789ABCDEFZXCV<>/\\|";

const CLS: Record<LogLine["cls"], string> = {
  cmd: "text-slate-100",
  out: "text-slate-400",
  ok: "text-emerald-400",
  err: "text-red-400",
  dim: "text-slate-500",
};

let logSeq = 0;

function fakeStats(): SysStats {
  return {
    cpu: 12 + Math.floor(Math.random() * 40),
    memTotalGb: 16,
    memUsedGb: 6 + Math.random() * 5,
    uptimeSec: 3600 * 2 + Math.floor(Math.random() * 7200),
    hostname: "MOCK-PC",
    os: "Windows 11 Pro (mô phỏng)",
    battery: { pct: 82, onAc: true },
    batteryHealth: 91,
    disks: [{ name: "C:", freeGb: 132.4, totalGb: 475 }],
  };
}

const fmtUptime = (s?: number) => {
  if (s == null) return "—";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}h ${m}m` : `${m}m`;
};

/** Home Hub tile: a normal card that opens the full OPS DECK console. */
export function OpsDeckTile({ state, patch }: { state: HubState; patch: Patch }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <HubCard
        icon={<Terminal className="size-5" />}
        title="OPS DECK"
        subtitle="Mission control — hệ thống, tiến trình & mạng"
        className="lg:col-span-3"
        onClick={() => setOpen(true)}
      >
        <div className="mt-auto flex flex-col gap-1 rounded-2xl bg-black/50 p-3 font-mono text-[10px] leading-relaxed text-slate-500">
          <p>
            <span className="text-emerald-400">&gt;</span> stats — CPU · RAM · pin health
          </p>
          <p>
            <span className="text-emerald-400">&gt;</span> ahk list — {state.scripts.length} scripts
          </p>
          <p>
            <span className="text-emerald-400">&gt;</span> warp status —{" "}
            {state.warpOn ? "connected" : "disconnected"}
          </p>
          <p className="pt-1.5 text-slate-400">Mở bảng điều khiển →</p>
        </div>
      </HubCard>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex h-[62dvh] max-h-[520px] min-h-[380px] w-[min(96vw,960px)] max-w-none flex-col gap-0 border-white/10 bg-[#0b0f14] p-0 text-slate-200">
          <DialogHeader className="shrink-0 border-b border-white/10 px-4 py-3">
            <DialogTitle className="font-mono text-sm font-bold tracking-widest text-slate-100">
              OPS_DECK
            </DialogTitle>
            <DialogDescription className="font-mono text-[11px] text-slate-500">
              mission control — gõ `help` trong terminal để xem lệnh
            </DialogDescription>
          </DialogHeader>
          <OpsDeckConsole state={state} patch={patch} />
        </DialogContent>
      </Dialog>
    </>
  );
}

/** The full mission-control console (rendered inside the OPS DECK dialog). */
function OpsDeckConsole({ state, patch }: { state: HubState; patch: Patch }) {
  const desktop = isDesktop();
  const [stats, setStats] = useState<SysStats | null>(null);
  const [ahkRunning, setAhkRunning] = useState<Record<string, number>>({});
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [input, setInput] = useState("");
  const [themeKey, setThemeKey] = useState(() => {
    try {
      return localStorage.getItem(THEME_KEY) || "green";
    } catch {
      return "green";
    }
  });
  const [matrixOn, setMatrixOn] = useState(() => {
    try {
      return localStorage.getItem(MATRIX_KEY) === "1";
    } catch {
      return false;
    }
  });
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const accent = THEMES[themeKey]?.color ?? "#4ade80";

  const push = useCallback((text: string, cls: LogLine["cls"] = "out") => {
    setLogs((l) => [...l.slice(-199), { id: ++logSeq, text, cls }]);
  }, []);

  /* ---------- data polling ---------- */
  const refreshRunning = useCallback(async () => {
    try {
      const r = await getDesktop()?.ahk?.running?.();
      if (r) setAhkRunning(Object.fromEntries(r.map((p) => [p.path.toLowerCase(), p.pid])));
    } catch {
      /* noop */
    }
  }, []);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const d = getDesktop();
      if (d?.sys?.stats) {
        try {
          const s = await d.sys.stats();
          if (alive) setStats(s);
        } catch {
          /* noop */
        }
      } else {
        setStats((s) => s ?? fakeStats());
      }
      await refreshRunning();
    };
    void load();
    const t = setInterval(load, 2500);
    return () => {
      alive = false;
      clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync real WARP status once on mount.
  useEffect(() => {
    const d = getDesktop();
    if (!d?.warp?.status) return;
    void d.warp
      .status()
      .then((on) => patch({ warpOn: on }))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-scan remembered AHK folder once on mount (same as old card).
  const scannedRef = useRef(false);
  useEffect(() => {
    if (scannedRef.current || !desktop || !state.ahkFolder) return;
    scannedRef.current = true;
    const ahk = getDesktop()?.ahk;
    if (!ahk?.scanFolder) return;
    void ahk
      .scanFolder(state.ahkFolder)
      .then((paths) => {
        if (paths.length) importPaths(paths, state.ahkFolder);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [logs]);

  useEffect(() => {
    push("OPS DECK v1.0 — mission control online", "ok");
    push("gõ `help` để xem danh sách lệnh", "dim");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------- ahk helpers ---------- */
  const setScripts = (fn: (list: AhkScript[]) => AhkScript[]) =>
    patch((s) => ({ scripts: fn(s.scripts) }));

  const importPaths = (paths: string[], folder: string) => {
    patch((s) => {
      const seen = new Set(s.scripts.map((x) => x.path.toLowerCase()));
      const fresh = paths
        .filter((p) => !seen.has(p.toLowerCase()))
        .map((p) => ({
          id: crypto.randomUUID(),
          name: scriptNameFromPath(p),
          path: p,
          enabled: false,
        }));
      return { scripts: [...s.scripts, ...fresh], ahkFolder: folder };
    });
    return paths.length;
  };

  const scanFolder = async (dir: string, quiet = false) => {
    const ahk = getDesktop()?.ahk;
    if (!ahk?.scanFolder) return;
    try {
      const paths = await ahk.scanFolder(dir);
      if (!paths.length) {
        if (!quiet) push(`scan ${dir}: 0 file .ahk`, "err");
        return;
      }
      const n = importPaths(paths, dir);
      push(`scan ${dir}: ${paths.length} file (${n} mới)`, "ok");
      if (!quiet) toast.success(`Đã quét ${paths.length} script .ahk`);
    } catch {
      push(`scan ${dir}: lỗi truy cập thư mục`, "err");
    }
  };

  const pickAndScan = async () => {
    const pick = getDesktop()?.ahk?.pickFolder;
    if (!pick) return;
    const dir = await pick();
    if (dir) void scanFolder(dir);
  };

  const addScriptPath = (raw: string) => {
    const p = raw.trim().replace(/^"|"$/g, "");
    if (!p) return;
    if (!/\.ahk$/i.test(p)) {
      push("đường dẫn phải là file .ahk", "err");
      return;
    }
    if (state.scripts.some((s) => s.path.toLowerCase() === p.toLowerCase())) {
      push("script đã có trong danh sách", "err");
      return;
    }
    setScripts((list) => [
      ...list,
      { id: crypto.randomUUID(), name: scriptNameFromPath(p), path: p, enabled: false },
    ]);
    push(`added: ${scriptNameFromPath(p)}`, "ok");
  };

  const pickScript = async () => {
    const pick = getDesktop()?.ahk?.pickScript;
    if (!pick) return;
    const p = await pick();
    if (p) addScriptPath(p);
  };

  /** Returns true on success. */
  const setScriptRunning = async (script: AhkScript, on: boolean): Promise<boolean> => {
    setScripts((list) => list.map((x) => (x.id === script.id ? { ...x, enabled: on } : x)));
    try {
      await getDesktop()?.ahk?.setRunning(script.path, on);
      await refreshRunning();
      return true;
    } catch {
      setScripts((list) => list.map((x) => (x.id === script.id ? { ...x, enabled: !on } : x)));
      return false;
    }
  };

  const isScriptOn = (s: AhkScript) => {
    if (desktop) return ahkRunning[s.path.toLowerCase()] != null;
    return s.enabled;
  };

  /* ---------- warp / vpn actions ---------- */
  const warpSet = async (on: boolean): Promise<boolean> => {
    try {
      await getDesktop()?.warp?.setConnected(on);
      patch({ warpOn: on });
      return true;
    } catch {
      return false;
    }
  };

  const vpnPick = async () => {
    const pick = getDesktop()?.vpn?.pickExe;
    if (!pick) return;
    const p = await pick();
    if (p) {
      patch({ vpnExe: p });
      push(`vpn exe → ${p}`, "ok");
    }
  };

  const vpnLaunch = async () => {
    const d = getDesktop();
    if (!d?.vpn) {
      push("vpn chỉ khả dụng trong app Desktop", "err");
      return;
    }
    if (!state.vpnExe) {
      push("chưa chọn exe — dùng `vpn pick`", "err");
      return;
    }
    try {
      await d.vpn.setConnected(true, state.vpnRegion, state.vpnExe);
      patch({ vpnOn: true });
      push(`launched: ${state.vpnExe}`, "ok");
    } catch (e) {
      push(`vpn lỗi: ${e instanceof Error ? e.message : "unknown"}`, "err");
    }
  };

  /* ---------- command formatting ---------- */
  const formatStats = (s: SysStats | null): string[] => {
    if (!s) return ["stats: đang tải…"];
    const lines = [
      `host     : ${s.hostname ?? "—"}`,
      `os       : ${s.os ?? "—"}`,
      `cpu      : ${s.cpu ?? "—"}%`,
      `ram      : ${s.memUsedGb ?? "—"} / ${s.memTotalGb ?? "—"} GB`,
      `uptime   : ${fmtUptime(s.uptimeSec)}`,
    ];
    const d = s.disks?.[0];
    if (d) lines.push(`disk ${d.name} : ${d.freeGb} GB free / ${d.totalGb} GB`);
    if (s.battery) {
      lines.push(
        `battery  : ${s.battery.pct ?? "—"}% · ${s.battery.onAc ? "AC" : "pin"}` +
          (s.batteryHealth != null ? ` · health ${s.batteryHealth}%` : ""),
      );
    } else {
      lines.push("battery  : không có pin (desktop)");
    }
    return lines;
  };

  const matrixCols = useMemo(
    () =>
      Array.from({ length: 26 }, (_, i) => ({
        left: 1.5 + i * 3.8,
        dur: 6 + Math.random() * 9,
        delay: -Math.random() * 14,
        ch: MATRIX_CHARS[Math.floor(Math.random() * MATRIX_CHARS.length)],
        size: 12 + Math.random() * 9,
      })),
    [],
  );

  /* ---------- command parser ---------- */
  const runCommand = async (raw: string) => {
    const line = raw.trim();
    push(`> ${line}`, "cmd");
    if (!line) return;
    const [c, ...args] = line.split(/\s+/);
    const cmd = c?.toLowerCase() ?? "";
    const rest = args.join(" ");

    switch (cmd) {
      case "help":
        push("commands:", "dim");
        [
          "  stats | fetch      — thông tin hệ thống",
          "  warp on|off|status — Cloudflare WARP",
          "  vpn [pick|start]   — chọn / mở app VPN",
          "  ahk list|scan      — danh sách / quét script",
          "  ahk start|stop <tên> — chạy / dừng script",
          "  color <theme>      — green amber cyan ice violet red",
          "  matrix [on|off]    — mưa ký tự nền",
          "  date, echo <txt>, clear",
          "  sudo make me a sandwich",
        ].forEach((l) => push(l, "dim"));
        return;
      case "clear":
      case "cls":
        setLogs([]);
        return;
      case "date":
        push(new Date().toLocaleString("vi-VN"), "out");
        return;
      case "echo":
        push(rest || "", "out");
        return;
      case "whoami":
        push(stats?.hostname ?? "unknown", "out");
        return;
      case "stats":
        formatStats(stats).forEach((l) => push(l, "out"));
        return;
      case "fetch":
      case "neofetch": {
        const s = stats;
        [
          "      OPS_DECK",
          "  ▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄",
          `  host     : ${s?.hostname ?? "—"}`,
          `  os       : ${s?.os ?? "—"}`,
          `  cpu      : ${s?.cpu ?? "—"}%`,
          `  ram      : ${s?.memUsedGb ?? "—"}/${s?.memTotalGb ?? "—"} GB`,
          `  uptime   : ${fmtUptime(s?.uptimeSec)}`,
          `  battery  : ${s?.battery ? `${s.battery.pct ?? "—"}%` : "none"}` +
            (s?.batteryHealth != null ? ` health ${s.batteryHealth}%` : ""),
        ].forEach((l) => push(l, "out"));
        return;
      }
      case "warp": {
        const a = args[0]?.toLowerCase();
        if (a === "status") {
          const on = await getDesktop()
            ?.warp?.status?.()
            .catch(() => null);
          push(
            `warp-cli: ${on ? "Connected (1.1.1.1)" : on === false ? "Disconnected" : "unavailable"}`,
            on ? "ok" : "dim",
          );
          if (on != null) patch({ warpOn: on });
        } else if (a === "on" || a === "off") {
          const ok = await warpSet(a === "on");
          push(
            ok
              ? `warp-cli ${a === "on" ? "connect" : "disconnect"}: OK`
              : "warp-cli lỗi — kiểm tra cài đặt",
            ok ? "ok" : "err",
          );
        } else {
          push("usage: warp on|off|status", "err");
        }
        return;
      }
      case "vpn": {
        const a = args[0]?.toLowerCase();
        if (a === "pick") return void (await vpnPick());
        if (a === "stop") {
          try {
            await getDesktop()?.vpn?.setConnected(
              false,
              state.vpnRegion,
              state.vpnExe || undefined,
            );
            patch({ vpnOn: false });
            push("vpn: stopped", "ok");
          } catch {
            push("vpn stop lỗi", "err");
          }
          return;
        }
        return void (await vpnLaunch());
      }
      case "ahk": {
        const [sub, ...q] = args;
        const query = q.join(" ").toLowerCase();
        if (sub === "list") {
          if (!state.scripts.length) push("(trống — dùng `ahk scan`)", "dim");
          state.scripts.forEach((s) =>
            push(`  ${isScriptOn(s) ? "[RUN]" : "[STOP]"} ${s.name}`, isScriptOn(s) ? "ok" : "dim"),
          );
          return;
        }
        if (sub === "scan") return void (await scanFolder(state.ahkFolder, true));
        if ((sub === "start" || sub === "stop") && query) {
          const targets = state.scripts.filter(
            (s) => s.name.toLowerCase().includes(query) || s.path.toLowerCase().includes(query),
          );
          if (!targets.length) {
            push(`không thấy script khớp "${query}"`, "err");
            return;
          }
          for (const s of targets) {
            const ok = await setScriptRunning(s, sub === "start");
            push(`${sub} ${s.name}: ${ok ? "OK" : "FAILED"}`, ok ? "ok" : "err");
          }
          return;
        }
        push("usage: ahk list|scan|start <tên>|stop <tên>", "err");
        return;
      }
      case "color":
      case "theme": {
        const t = args[0]?.toLowerCase();
        if (!t) {
          push(`themes: ${Object.keys(THEMES).join(" ")}`, "dim");
          return;
        }
        if (!THEMES[t]) {
          push(`theme không tồn tại — có: ${Object.keys(THEMES).join(" ")}`, "err");
          return;
        }
        setThemeKey(t);
        try {
          localStorage.setItem(THEME_KEY, t);
        } catch {
          /* noop */
        }
        push(`accent → ${THEMES[t].label}`, "ok");
        return;
      }
      case "matrix": {
        const a = args[0]?.toLowerCase();
        const next = a === "on" ? true : a === "off" ? false : !matrixOn;
        setMatrixOn(next);
        try {
          localStorage.setItem(MATRIX_KEY, next ? "1" : "0");
        } catch {
          /* noop */
        }
        push(`matrix rain: ${next ? "ON" : "OFF"}`, "dim");
        return;
      }
      case "sudo":
        push(rest.toLowerCase() === "make me a sandwich" ? "Okay." : "nice try.", "dim");
        return;
      case "exit":
      case "logout":
        push("there is no escape.", "dim");
        return;
      case "rm":
      case "del":
        push("nice try. not deleting anything.", "err");
        return;
      default:
        push(`command not found: ${cmd} — gõ \`help\``, "err");
    }
  };

  /* ---------- render helpers ---------- */
  const memPct =
    stats?.memTotalGb && stats.memUsedGb != null
      ? Math.min(100, Math.round((stats.memUsedGb / stats.memTotalGb) * 100))
      : null;
  const disk = stats?.disks?.[0];
  const diskPct =
    disk && disk.totalGb ? Math.min(100, Math.round((1 - disk.freeGb / disk.totalGb) * 100)) : null;

  const Metric = ({
    icon: Icon,
    color,
    label,
    value,
    pct,
    sub,
  }: {
    icon: typeof Cpu;
    color: string;
    label: string;
    value: string;
    pct?: number | null;
    sub?: string | undefined;
  }) => (
    <div className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          <Icon className="size-3.5" style={{ color }} />
          {label}
        </span>
        <span className="font-mono text-[11px] font-bold text-slate-200">{value}</span>
      </div>
      {pct != null && (
        <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full transition-all duration-700"
            style={{ width: `${pct}%`, background: color }}
          />
        </div>
      )}
      {sub && <p className="mt-1 font-mono text-[9px] text-slate-500">{sub}</p>}
    </div>
  );

  return (
    <div
      className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[#0b0f14]"
      style={{ "--ops-accent": accent } as CSSProperties}
    >
      {/* matrix rain overlay */}
      {matrixOn && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
          {matrixCols.map((c, i) => (
            <span
              key={i}
              className="ops-matrix-glyph absolute"
              style={{
                left: `${c.left}%`,
                top: -30,
                fontSize: c.size,
                color: accent,
                textShadow: `0 0 10px ${accent}`,
                animationDuration: `${c.dur}s`,
                animationDelay: `${c.delay}s`,
              }}
            >
              {c.ch}
            </span>
          ))}
        </div>
      )}

      {/* header */}
      <header className="relative z-10 flex items-center justify-between gap-3 border-b border-white/10 px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <span
            className="grid size-8 place-items-center rounded-lg"
            style={{ background: `${accent}1f`, color: accent }}
          >
            <Terminal className="size-4" />
          </span>
          <div>
            <h2 className="font-mono text-sm font-bold tracking-widest text-slate-100">OPS_DECK</h2>
            <p className="font-mono text-[10px] text-slate-500">
              mission control · {THEMES[themeKey]?.label.toLowerCase()}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {!desktop && <MockBadge />}
          <span
            className="rounded px-1.5 py-0.5 font-mono text-[10px]"
            style={{ color: accent, border: `1px solid ${accent}55` }}
          >
            v1.0
          </span>
        </div>
      </header>

      {/* 3-column control deck */}
      <div className="relative z-10 grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto p-3 md:grid-cols-3">
        {/* SYS */}
        <div className="flex flex-col gap-1.5">
          <PanelTitle label="SYS" color={accent} right={stats?.hostname ?? "…"} />
          <Metric
            icon={Cpu}
            color="#22d3ee"
            label="CPU"
            value={stats?.cpu != null ? `${stats.cpu}%` : "—"}
            pct={stats?.cpu ?? null}
          />
          <Metric
            icon={MemoryStick}
            color="#a78bfa"
            label="RAM"
            value={
              stats?.memUsedGb != null && stats?.memTotalGb != null
                ? `${stats.memUsedGb}/${stats.memTotalGb}G`
                : "—"
            }
            pct={memPct}
          />
          <Metric
            icon={BatteryCharging}
            color="#4ade80"
            label="PIN"
            value={stats?.battery ? `${stats.battery.pct ?? "—"}%` : "AC"}
            pct={stats?.battery?.pct ?? null}
            sub={
              stats?.batteryHealth != null
                ? `health ${stats.batteryHealth}%${stats.battery?.onAc ? " · sạc" : ""}`
                : stats?.battery
                  ? "desktop/no batt"
                  : undefined
            }
          />
          <Metric
            icon={HardDrive}
            color="#fbbf24"
            label={disk?.name ?? "DISK"}
            value={disk ? `${disk.freeGb}G free` : "—"}
            pct={diskPct}
          />
          <Metric icon={Clock} color="#94a3b8" label="UPTIME" value={fmtUptime(stats?.uptimeSec)} />
        </div>

        {/* PROCESSES — AHK scripts */}
        <div className="flex min-h-0 flex-col gap-1.5">
          <PanelTitle
            label="PROCESSES"
            color={accent}
            right={`${state.scripts.filter(isScriptOn).length}/${state.scripts.length}`}
            actions={
              <>
                <IconBtn title="Quét thư mục .ahk" onClick={pickAndScan}>
                  <FolderSearch className="size-3" />
                </IconBtn>
                <IconBtn title="Thêm script .ahk" onClick={pickScript}>
                  <Plus className="size-3" />
                </IconBtn>
              </>
            }
          />
          <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
            {state.scripts.length === 0 && (
              <p className="rounded-lg border border-dashed border-white/15 px-2 py-3 text-center font-mono text-[10px] text-slate-500">
                no scripts — `ahk scan`
              </p>
            )}
            {state.scripts.map((s) => {
              const on = isScriptOn(s);
              return (
                <div
                  key={s.id}
                  className="group flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1.5"
                >
                  <span
                    className={`size-1.5 shrink-0 rounded-full ${on ? "bg-emerald-400" : "bg-slate-600"}`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-[11px] text-slate-200">{s.name}</p>
                    <p className="truncate font-mono text-[9px] text-slate-500" title={s.path}>
                      {ahkRunning[s.path.toLowerCase()] != null
                        ? `pid ${ahkRunning[s.path.toLowerCase()]}`
                        : s.path.split(/[\\/]/).pop()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void setScriptRunning(s, !on).then((ok) => {
                        if (!ok) toast.error(`Không ${on ? "dừng" : "chạy"} được ${s.name}`);
                      })
                    }
                    className={`grid size-6 shrink-0 place-items-center rounded-md border transition ${
                      on
                        ? "border-red-400/40 text-red-300 hover:bg-red-400/10"
                        : "border-emerald-400/40 text-emerald-300 hover:bg-emerald-400/10"
                    }`}
                    title={on ? "Dừng script" : "Chạy script"}
                    aria-label={on ? `Dừng ${s.name}` : `Chạy ${s.name}`}
                  >
                    {on ? <Square className="size-3" /> : <Play className="size-3" />}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* NET */}
        <div className="flex flex-col gap-1.5">
          <PanelTitle label="NET" color="#38bdf8" />
          <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2">
            <Power
              className="size-3.5 shrink-0"
              style={{ color: state.warpOn ? "#fb923c" : "#64748b" }}
            />
            <div className="min-w-0 flex-1">
              <p className="font-mono text-[11px] text-slate-200">warp-cli 1.1.1.1</p>
              <p className="font-mono text-[9px] text-slate-500">
                {state.warpOn ? "connected" : "disconnected"}
              </p>
            </div>
            <button
              type="button"
              disabled={!desktop}
              onClick={() => void warpSet(!state.warpOn)}
              className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold transition disabled:opacity-40 ${
                state.warpOn
                  ? "border-orange-400/40 text-orange-300 hover:bg-orange-400/10"
                  : "border-white/20 text-slate-300 hover:bg-white/10"
              }`}
            >
              {state.warpOn ? "OFF" : "ON"}
            </button>
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2">
            <Globe className="size-3.5 shrink-0 text-sky-400" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-mono text-[11px] text-slate-200">
                {state.vpnExe ? state.vpnExe.split(/[\\/]/).pop() : "vpn.exe"}
              </p>
              <p className="font-mono text-[9px] text-slate-500">
                {state.vpnExe ? "launcher ready" : "chưa chọn file"}
              </p>
            </div>
            <button
              type="button"
              disabled={!desktop}
              onClick={() => void vpnPick()}
              className="grid size-6 place-items-center rounded-md border border-white/20 text-slate-300 transition hover:bg-white/10 disabled:opacity-40"
              title="Chọn file .exe"
              aria-label="Chọn VPN exe"
            >
              <FolderOpen className="size-3" />
            </button>
            <button
              type="button"
              disabled={!desktop}
              onClick={() => void vpnLaunch()}
              className="grid size-6 place-items-center rounded-md border border-sky-400/40 text-sky-300 transition hover:bg-sky-400/10 disabled:opacity-40"
              title="Mở VPN"
              aria-label="Mở VPN"
            >
              <Play className="size-3" />
            </button>
          </div>
          <p className="mt-auto px-1 font-mono text-[9px] leading-relaxed text-slate-600">
            {`> vpn chỉ là launcher — connect trong app VPN.`}
            <br />
            {`> warp on|off|status qua command line.`}
          </p>
        </div>
      </div>

      {/* terminal */}
      <div className="relative z-10 flex min-h-0 flex-1 flex-col border-t border-white/10">
        <div
          ref={logRef}
          className="min-h-0 flex-1 overflow-y-auto px-3 py-2 font-mono text-[11px] leading-relaxed"
        >
          {logs.map((l) => (
            <div key={l.id} className={`whitespace-pre-wrap ${CLS[l.cls]}`}>
              {l.text}
            </div>
          ))}
        </div>
        <form
          className="flex items-center gap-2 border-t border-white/10 px-3 py-2"
          onSubmit={(e) => {
            e.preventDefault();
            const v = input;
            setInput("");
            void runCommand(v);
          }}
        >
          <span className="font-mono text-xs font-bold" style={{ color: accent }}>
            &gt;
          </span>
          <input
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="gõ help để xem lệnh…"
            spellCheck={false}
            autoComplete="off"
            className="min-w-0 flex-1 bg-transparent font-mono text-xs text-slate-200 outline-none placeholder:text-slate-600"
            aria-label="OPS DECK command line"
          />
          <button
            type="button"
            onClick={() => setLogs([])}
            className="text-slate-600 transition hover:text-slate-300"
            title="Xóa log"
            aria-label="Xóa log"
          >
            <Trash2 className="size-3.5" />
          </button>
        </form>
      </div>
    </div>
  );
}

function PanelTitle({
  label,
  color,
  right,
  actions,
}: {
  label: string;
  color: string;
  right?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-2 px-0.5 pb-0.5">
      <span className="font-mono text-[10px] font-bold tracking-[0.2em]" style={{ color }}>
        {label}
      </span>
      <span className="flex items-center gap-1.5">
        {right && <span className="font-mono text-[9px] text-slate-500">{right}</span>}
        {actions}
      </span>
    </div>
  );
}

function IconBtn({
  children,
  onClick,
  title,
}: {
  children: ReactNode;
  onClick: () => void;
  title: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      className="grid size-5 place-items-center rounded border border-white/15 text-slate-400 transition hover:bg-white/10 hover:text-slate-200"
    >
      {children}
    </button>
  );
}
