/**
 * Launches the Electron binary with a clean environment.
 *
 * IDEs built on Electron (VS Code, Devin, Cursor…) leak
 * ELECTRON_RUN_AS_NODE=1 into integrated terminals, which would make
 * electron.exe behave as plain Node and crash on `require("electron")`.
 * This launcher strips that variable before spawning the real binary.
 */
import { spawn } from "node:child_process";
import electronPath from "electron";

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const child = spawn(electronPath, [process.cwd()], {
  stdio: "inherit",
  env,
});

child.on("close", (code) => process.exit(code ?? 0));
child.on("error", (err) => {
  console.error("Failed to launch Electron:", err);
  process.exit(1);
});
