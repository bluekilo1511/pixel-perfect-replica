<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

<!-- LOVABLE:END -->

- Game rules live as pure functions in src/lib/tracker/{model,gamify,extras,boss}.ts with vitest tests; components/store only wire them, so rules stay testable without browser APIs.
- Browser-only modules (timeCapsule.ts IndexedDB, ambient.ts Web Audio, html2canvas-pro dynamic import) are called only from effects/handlers to stay SSR-safe.
- Every new persisted field must be normalized in migrate() so old JSON files load safely.
- SkyExperience owns transient focus/ripple presentation; the pure streak model owns active freeze lifecycle so saved JSON can restore frost without changing reward rules.
- Desktop (Electron): `npm run electron:dev` runs Vite (:8080) + Electron with HMR; `npm run electron:build`/`dist` packages a Windows installer (output in `release/`). The renderer talks to the main process only through `window.desktop` (src/lib/home-hub/desktopBridge.ts ↔ electron/preload.cjs ↔ electron/main.cjs); tracker JSON auto-persists to `%APPDATA%/<app>/task-tracker-data.json` via IPC, falling back to File System Access API in the browser. `electron/run-app.mjs` strips `ELECTRON_RUN_AS_NODE` leaked by Electron-based IDEs. Production builds must use `build:desktop` (NITRO_PRESET=node-server) — the default `build` targets Cloudflare Workers and cannot run inside Electron.
- Auto-update: packaged builds check GitHub Releases (`bluekilo1511/pixel-perfect-replica`) via electron-updater on launch + every 6h (electron/main.cjs `setupAutoUpdate`). To ship an update: bump `version` in package.json, `npm run electron:build`, then create a GitHub Release tagged `v<version>` and upload `release/latest.yml`, `release/TaskTrackerPro-Setup-<version>.exe` and its `.blockmap` (or `electron-builder --publish always` with GH_TOKEN). Auto-update only works for the NSIS-installed build, not the portable exe, and the installed copy must already contain electron-updater (builds before v1.0.1 do not). `build.files` re-includes the electron-updater dependency tree after `!node_modules/**` — keep that list in sync if updater deps change. `.output/**` must stay in `asarUnpack`: the Nitro SSR server runs as plain Node (ELECTRON_RUN_AS_NODE) and its ESM loader cannot resolve `node_modules` inside app.asar (routes 500 → no window). `startProdServer` therefore prefers `app.asar.unpacked` paths.
