/**
 * Electron main process for Task Tracker Pro.
 *
 * - Serves the Vite dev server in development, the bundled Nitro server in production.
 * - Persists the tracker JSON file on local disk (userData/task-tracker-data.json)
 *   instead of relying on browser storage.
 * - IPC bridge for Home Hub cards: Cloudflare WARP (warp-cli), region VPN exe,
 *   AutoHotkey script runner, and native file/folder dialogs.
 */
const { app, BrowserWindow, ipcMain, dialog, shell } = require("electron");
const { spawn, execFile } = require("node:child_process");

// Auto-update qua GitHub Releases (electron-builder publish config trong
// package.json). Chỉ chạy trong bản đóng gói — bản dev không có latest.yml.
let autoUpdater = null;
try {
  ({ autoUpdater } = require("electron-updater"));
} catch {
  /* electron-updater chưa cài — bỏ qua cập nhật tự động */
}
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { promisify } = require("node:util");

const execFileAsync = promisify(execFile);

const isDev = !app.isPackaged;
const DEV_URL = process.env.VITE_DEV_SERVER_URL || "http://localhost:8080";
// Port ngẫu nhiên mỗi lần mở: instance cũ bị kill dở có thể còn giữ port 3100
// với SSR server đã chết file → instance mới phải đổi port mới boot được.
const PROD_PORT = 3100 + Math.floor(Math.random() * 400);

/** JSON data file on local disk — survives reinstalls of the app UI. */
function dataFilePath() {
  return path.join(app.getPath("userData"), "task-tracker-data.json");
}

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function run(cmd, args, opts = {}) {
  return execFileAsync(cmd, args, { windowsHide: true, timeout: 15000, ...opts });
}

/** Resolve the AutoHotkey executable (v1 or v2), cached after first lookup. */
let ahkExeCache = null;
async function resolveAhkExe() {
  if (ahkExeCache) return ahkExeCache;
  const candidates = ["AutoHotkey.exe", "AutoHotkey64.exe", "AutoHotkey32.exe", "AutoHotk.exe"];
  for (const exe of candidates) {
    try {
      await run("where", [exe]);
      ahkExeCache = exe;
      return exe;
    } catch {
      /* not on PATH */
    }
  }
  const roots = [
    process.env.ProgramFiles,
    process.env["ProgramFiles(x86)"],
    "C:\\Program Files",
    "C:\\Program Files (x86)",
  ].filter(Boolean);
  for (const root of roots) {
    const base = path.join(root, "AutoHotkey");
    try {
      for (const ver of fs.readdirSync(base)) {
        for (const exe of ["AutoHotkey64.exe", "AutoHotkey32.exe", "AutoHotkey.exe"]) {
          const p = path.join(base, ver, exe);
          if (fs.existsSync(p)) {
            ahkExeCache = p;
            return p;
          }
        }
      }
    } catch {
      /* dir missing */
    }
  }
  throw new Error(
    "Không tìm thấy AutoHotkey.exe — hãy cài AutoHotkey (v1 hoặc v2) hoặc thêm vào PATH.",
  );
}

/** Kill every AutoHotkey process whose command line contains `scriptPath`.
 *  Catches orphaned scripts left behind when the app restarted (the in-memory
 *  ahkProcs map is empty after a relaunch, but the OS processes survive). */
async function killAhkByPath(scriptPath) {
  const esc = String(scriptPath).replace(/'/g, "''");
  try {
    const { stdout } = await run(
      "powershell",
      [
        "-NoProfile",
        "-Command",
        `Get-CimInstance Win32_Process -Filter "Name LIKE 'AutoHotkey%'" | Where-Object { $_.CommandLine -like '*${esc}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`,
      ],
      { timeout: 20000 },
    );
    return stdout;
  } catch {
    return "";
  }
}

/** Recursively collect .ahk files under dir (bounded depth to stay fast). */
function scanAhk(dir, depth = 0, out = []) {
  if (depth > 4 || out.length >= 500) return out;
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (!e.name.startsWith(".")) scanAhk(p, depth + 1, out);
    } else if (e.isFile() && /\.ahk$/i.test(e.name)) {
      out.push(p);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Process tracking: running AHK scripts and the region-VPN exe
// ---------------------------------------------------------------------------

/** @type {Map<string, import("node:child_process").ChildProcess>} */
const ahkProcs = new Map();
/** @type {import("node:child_process").ChildProcess | null} */
let vpnProc = null;

const normKey = (p) => String(p).toLowerCase();

function killProc(proc) {
  try {
    if (proc && !proc.killed && proc.exitCode === null) proc.kill();
  } catch {
    /* already gone */
  }
}

/** Kill a process AND its children (VPN apps spawn helper processes). */
function killTree(proc) {
  if (!proc || proc.exitCode !== null) return;
  try {
    execFile("taskkill", ["/pid", String(proc.pid), "/T", "/F"], { windowsHide: true }, () => {});
  } catch {
    killProc(proc);
  }
}

// ---------------------------------------------------------------------------
// IPC handlers
// ---------------------------------------------------------------------------

function registerIpc() {
  // -- Local JSON data file -------------------------------------------------
  ipcMain.handle("ppr:data:read", async () => {
    try {
      return await fs.promises.readFile(dataFilePath(), "utf8");
    } catch {
      return null; // missing or unreadable -> renderer boots fresh
    }
  });
  ipcMain.handle("ppr:data:write", async (_e, text) => {
    const file = dataFilePath();
    await fs.promises.mkdir(path.dirname(file), { recursive: true });
    const tmp = `${file}.tmp`;
    await fs.promises.writeFile(tmp, String(text), "utf8");
    await fs.promises.rename(tmp, file); // atomic-ish replace
  });
  ipcMain.handle("ppr:data:path", async () => dataFilePath());

  // -- Cloudflare WARP (1.1.1.1) -------------------------------------------
  ipcMain.handle("ppr:warp:status", async () => {
    try {
      const { stdout } = await run("warp-cli", ["status"]);
      return /connected/i.test(stdout);
    } catch {
      return false;
    }
  });
  ipcMain.handle("ppr:warp:set", async (_e, on) => {
    await run("warp-cli", [on ? "connect" : "disconnect"]);
  });

  // -- Region VPN (user-supplied .exe) --------------------------------------
  ipcMain.handle("ppr:vpn:pick-exe", async (e) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    const r = await dialog.showOpenDialog(win, {
      title: "Chọn file thực thi VPN (.exe)",
      properties: ["openFile"],
      filters: [{ name: "Executable", extensions: ["exe"] }],
    });
    return r.canceled ? null : r.filePaths[0];
  });
  // Renderer calls setConnected(on, region, exePath) — keep arg order in sync
  // with desktopBridge.ts / NetworkCard.tsx.
  ipcMain.handle("ppr:vpn:set", async (_e, on, _region, exePath) => {
    killTree(vpnProc);
    vpnProc = null;
    if (!on) return;
    const exe = String(exePath || "").trim();
    if (!exe || !fs.existsSync(exe)) {
      throw new Error("Chưa chọn file .exe của VPN hoặc file không tồn tại.");
    }
    const child = spawn(exe, [], { windowsHide: false });
    child.on("error", () => {
      if (vpnProc === child) vpnProc = null;
    });
    child.on("exit", () => {
      if (vpnProc === child) vpnProc = null;
    });
    vpnProc = child;
    // GUI VPN launchers (Urban VPN etc.) take a moment — if the exe dies
    // immediately the path is wrong or the app needs elevation.
    await new Promise((r) => setTimeout(r, 900));
    if (child.exitCode !== null) {
      vpnProc = null;
      throw new Error("File VPN thoát ngay sau khi mở — kiểm tra lại đường dẫn .exe.");
    }
  });

  // -- AutoHotkey ------------------------------------------------------------
  ipcMain.handle("ppr:ahk:pick-script", async (e) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    const r = await dialog.showOpenDialog(win, {
      title: "Chọn script AutoHotkey (.ahk)",
      properties: ["openFile"],
      filters: [{ name: "AutoHotkey Script", extensions: ["ahk"] }],
    });
    return r.canceled ? null : r.filePaths[0];
  });
  ipcMain.handle("ppr:ahk:pick-folder", async (e) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    const r = await dialog.showOpenDialog(win, {
      title: "Chọn thư mục chứa script .ahk",
      properties: ["openDirectory"],
    });
    return r.canceled ? null : r.filePaths[0];
  });
  ipcMain.handle("ppr:ahk:scan-folder", async (_e, dir) => {
    const d = String(dir || "").trim();
    if (!d || !fs.existsSync(d)) return [];
    return scanAhk(d);
  });
  ipcMain.handle("ppr:ahk:set", async (_e, scriptPath, on) => {
    const key = normKey(scriptPath);
    const existing = ahkProcs.get(key);
    if (!on) {
      killProc(existing);
      ahkProcs.delete(key);
      await killAhkByPath(scriptPath); // also kill orphans from older sessions
      return;
    }
    // Never double-run the same script — kill stale instances first.
    killProc(existing);
    ahkProcs.delete(key);
    await killAhkByPath(scriptPath);
    if (!fs.existsSync(scriptPath)) throw new Error(`Không thấy file: ${scriptPath}`);
    const exe = await resolveAhkExe();
    const child = spawn(exe, [scriptPath], { windowsHide: false });
    child.on("exit", () => ahkProcs.delete(key));
    child.on("error", () => ahkProcs.delete(key));
    ahkProcs.set(key, child);
  });

  // Lists .ahk scripts actually running right now (catches orphans too).
  ipcMain.handle("ppr:ahk:running", async () => {
    try {
      const { stdout } = await run(
        "powershell",
        [
          "-NoProfile",
          "-Command",
          "Get-CimInstance Win32_Process -Filter \"Name LIKE 'AutoHotkey%'\" | ForEach-Object { $m = [regex]::Match($_.CommandLine, '([A-Za-z]:[\\\\/][^\"]*?\\.ahk)', 'IgnoreCase'); if ($m.Success) { [pscustomobject]@{ pid = $_.ProcessId; path = $m.Groups[1].Value } } } | ConvertTo-Json -Compress",
        ],
        { timeout: 20000 },
      );
      const parsed = JSON.parse(stdout || "[]");
      const arr = Array.isArray(parsed) ? parsed : parsed ? [parsed] : [];
      return arr.filter((p) => p && p.path);
    } catch {
      return [];
    }
  });

  // -- System stats for OPS DECK ---------------------------------------------
  let statsCache = { at: 0, data: null };
  let batteryWearCache = { at: 0, healthPct: null };

  /** Battery health % via powercfg /batteryreport (design vs full-charge mWh). */
  async function getBatteryHealth() {
    if (batteryWearCache.healthPct != null && Date.now() - batteryWearCache.at < 6 * 3600e3) {
      return batteryWearCache.healthPct;
    }
    try {
      const out = path.join(os.tmpdir(), "ppr-battery-report.html");
      await run("powercfg", ["/batteryreport", "/output", out, "/duration", "14"], {
        timeout: 40000,
      });
      const html = await fs.promises.readFile(out, "utf8");
      const design = html.match(/DESIGN CAPACITY[\s\S]{0,400}?([\d,]+)\s*mWh/i);
      const full = html.match(/FULL CHARGE CAPACITY[\s\S]{0,400}?([\d,]+)\s*mWh/i);
      if (design && full) {
        const d = parseInt(design[1].replace(/,/g, ""), 10);
        const f = parseInt(full[1].replace(/,/g, ""), 10);
        if (d > 0 && f > 0) {
          const healthPct = Math.max(0, Math.min(100, Math.round((f / d) * 100)));
          batteryWearCache = { at: Date.now(), healthPct };
          return healthPct;
        }
      }
    } catch {
      /* no battery / powercfg unavailable */
    }
    batteryWearCache = { at: Date.now(), healthPct: null };
    return null;
  }

  ipcMain.handle("ppr:sys:stats", async () => {
    if (statsCache.data && Date.now() - statsCache.at < 2000) return statsCache.data;
    const ps =
      "$os=Get-CimInstance Win32_OperatingSystem;" +
      "$cpu=(Get-CimInstance Win32_Processor|Measure-Object LoadPercentage -Average).Average;" +
      "$bat=Get-CimInstance Win32_Battery -ErrorAction SilentlyContinue;" +
      '$disks=@(Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3"|ForEach-Object{@{name=$_.DeviceID;freeGb=[math]::Round($_.FreeSpace/1GB,1);totalGb=[math]::Round($_.Size/1GB,1)}});' +
      "$availMb=$null;try{$availMb=(Get-Counter '\\Memory\\Available MBytes' -ErrorAction Stop).CounterSamples[0].CookedValue}catch{};" +
      "$usedKb=if($availMb -ne $null){$os.TotalVisibleMemorySize - $availMb*1024}else{$os.TotalVisibleMemorySize - $os.FreePhysicalMemory};" +
      "$b=($bat|Select-Object -First 1);" +
      "$o=[pscustomobject]@{cpu=[math]::Round($cpu);memTotalGb=[math]::Round($os.TotalVisibleMemorySize/1MB,1);memUsedGb=[math]::Round($usedKb/1MB,1);uptimeSec=[math]::Round(((Get-Date)-$os.LastBootUpTime).TotalSeconds);hostname=$env:COMPUTERNAME;os=$os.Caption;battery=($b|ForEach-Object{@{pct=[int]$_.EstimatedChargeRemaining;onAc=([int]$_.BatteryStatus -ne 1)}});disks=$disks};" +
      "$o|ConvertTo-Json -Depth 5 -Compress";
    const [{ stdout }, batteryHealth] = await Promise.all([
      run("powershell", ["-NoProfile", "-Command", ps], { timeout: 25000 }),
      getBatteryHealth(),
    ]);
    const data = { ...JSON.parse(stdout || "{}"), batteryHealth };
    statsCache = { at: Date.now(), data };
    return data;
  });

  // -- Shell / dialogs --------------------------------------------------------
  ipcMain.handle("ppr:shell:open-path", async (_e, p) => {
    const target = String(p || "").trim();
    if (!target) throw new Error("Đường dẫn trống.");
    if (!fs.existsSync(target)) throw new Error(`Không tìm thấy đường dẫn: ${target}`);
    const err = await shell.openPath(target);
    if (err) throw new Error(err || "Không mở được đường dẫn.");
  });
  ipcMain.handle("ppr:dialog:pick-folder", async (e) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    const r = await dialog.showOpenDialog(win, {
      title: "Chọn thư mục",
      properties: ["openDirectory"],
    });
    return r.canceled ? null : r.filePaths[0];
  });
}

// ---------------------------------------------------------------------------
// Window + lifecycle
// ---------------------------------------------------------------------------

/** Start the bundled Nitro SSR server for packaged builds (ELECTRON_RUN_AS_NODE). */
function startProdServer() {
  return new Promise((resolve, reject) => {
    const candidates = [
      // asarUnpack đặt .output ra app.asar.unpacked — ESM loader của Nitro cần
      // node_modules thật trên disk, không resolve được bên trong asar.
      path.join(process.resourcesPath || "", "app.asar.unpacked", ".output", "server", "index.mjs"),
      path.join(__dirname, "..", ".output", "server", "index.mjs"),
      path.join(process.resourcesPath || "", "app", ".output", "server", "index.mjs"),
    ];
    const entry = candidates.find((p) => fs.existsSync(p));
    if (!entry)
      return reject(new Error("Không tìm thấy .output/server/index.mjs — hãy build trước."));
    const env = {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "1",
      PORT: String(PROD_PORT),
      NITRO_PORT: String(PROD_PORT),
      HOST: "127.0.0.1",
      NITRO_HOST: "127.0.0.1",
    };
    const server = spawn(process.execPath, [entry], { env, stdio: "ignore" });
    server.unref();
    const tryUrl = async (n) => {
      if (n <= 0) return reject(new Error("SSR server không khởi động được."));
      try {
        const res = await fetch(`http://127.0.0.1:${PROD_PORT}/`, { method: "HEAD" });
        if (res.status < 500) return resolve(`http://127.0.0.1:${PROD_PORT}`);
      } catch {
        /* not ready */
      }
      setTimeout(() => tryUrl(n - 1), 400);
    };
    server.on("error", reject);
    setTimeout(() => tryUrl(75), 600); // ~30s max
  });
}

let mainWindow = null;

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1024,
    minHeight: 700,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: "#0b1020",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false, // preload uses require('electron') only — still sandboxed APIs
    },
  });
  mainWindow.once("ready-to-show", () => mainWindow?.show());
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
  mainWindow.webContents.on("did-fail-load", (_e, code, desc) => {
    console.error(`[electron] page failed to load: ${code} ${desc}`);
  });
  if (isDev) {
    mainWindow.webContents.on("console-message", (event) => {
      if (event.level >= 2) console.error(`[renderer] ${event.message}`);
    });
  }

  if (isDev) {
    await mainWindow.loadURL(DEV_URL);
    mainWindow.webContents.openDevTools({ mode: "detach" });
  } else {
    const url = await startProdServer();
    await mainWindow.loadURL(url);
  }
}

// ---------------------------------------------------------------------------
// Auto-update
// ---------------------------------------------------------------------------

const UPDATE_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

function setupAutoUpdate() {
  if (isDev || !autoUpdater) return;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on("error", (err) => {
    console.error("[updater]", err?.message || err);
  });
  const check = () => {
    autoUpdater.checkForUpdates().catch((err) => {
      console.error("[updater] check failed:", err?.message || err);
    });
  };
  // Nhắc cài khi đã tải xong; người dùng bấm Restart để cập nhật ngay.
  autoUpdater.on("update-downloaded", (info) => {
    dialog
      .showMessageBox({
        type: "info",
        title: "Đã có bản cập nhật",
        message: `Task Tracker Pro ${info?.version ?? ""} đã sẵn sàng.`,
        detail: "Khởi động lại để cài đặt ngay, hoặc bản mới sẽ tự cài khi bạn thoát app.",
        buttons: ["Khởi động lại ngay", "Để sau"],
        defaultId: 0,
        cancelId: 1,
      })
      .then(({ response }) => {
        if (response === 0) autoUpdater.quitAndInstall();
      })
      .catch(() => {});
  });
  // Check ngay khi mở app + định kỳ 6 tiếng.
  setTimeout(check, 10_000);
  setInterval(check, UPDATE_CHECK_INTERVAL_MS);
}

app.whenReady().then(async () => {
  registerIpc();
  setupAutoUpdate();
  await createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) void createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", () => {
  for (const p of ahkProcs.values()) killProc(p);
  ahkProcs.clear();
  killTree(vpnProc);
  vpnProc = null;
});
