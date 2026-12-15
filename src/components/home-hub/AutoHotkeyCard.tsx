import { useState } from "react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { getDesktop, isDesktop } from "@/lib/home-hub/desktopBridge";
import { scriptNameFromPath, type AhkScript, type HubState } from "@/lib/home-hub/hubState";
import { HubCard, MockBadge } from "./HubCard";

interface Props {
  state: HubState;
  patch: (p: (s: HubState) => Partial<HubState>) => void;
}

/** Card 3: list of .ahk scripts with per-script on/off and "+" to add a path. */
export function AutoHotkeyCard({ state, patch }: Props) {
  const [adding, setAdding] = useState(false);
  const [path, setPath] = useState("");
  const running = state.scripts.filter((s) => s.enabled).length;

  const setScripts = (fn: (list: AhkScript[]) => AhkScript[]) =>
    patch((s) => ({ scripts: fn(s.scripts) }));

  const toggle = async (script: AhkScript, on: boolean) => {
    setScripts((list) => list.map((x) => (x.id === script.id ? { ...x, enabled: on } : x)));
    try {
      await getDesktop()?.ahk?.setRunning(script.path, on);
    } catch {
      setScripts((list) => list.map((x) => (x.id === script.id ? { ...x, enabled: !on } : x)));
      toast.error(`Không chạy được ${script.name}`);
    }
  };

  const add = (raw: string) => {
    const p = raw.trim().replace(/^"|"$/g, "");
    if (!p) return;
    if (!/\.ahk$/i.test(p)) {
      toast.error("Đường dẫn phải là file .ahk");
      return;
    }
    if (state.scripts.some((s) => s.path.toLowerCase() === p.toLowerCase())) {
      toast.error("Script này đã có trong danh sách");
      return;
    }
    setScripts((list) => [
      ...list,
      { id: crypto.randomUUID(), name: scriptNameFromPath(p), path: p, enabled: false },
    ]);
    setPath("");
    setAdding(false);
    toast.success(`Đã thêm ${scriptNameFromPath(p)}`);
  };

  const onPlus = async () => {
    const pick = getDesktop()?.ahk?.pickScript;
    if (pick) {
      const picked = await pick();
      if (picked) add(picked);
      return;
    }
    setAdding((v) => !v);
  };

  return (
    <HubCard
      icon="⌨️"
      title="Quản lý AutoHotkey"
      subtitle={`${running}/${state.scripts.length} script đang chạy`}
      action={
        <div className="flex items-center gap-2">
          {!isDesktop() && <MockBadge />}
          <button
            type="button"
            onClick={onPlus}
            className="grid size-8 place-items-center rounded-xl bg-primary text-lg font-bold leading-none text-primary-foreground shadow hover:opacity-90"
            aria-label="Thêm script mới"
            title="Thêm đường dẫn script .ahk"
          >
            +
          </button>
        </div>
      }
      className="lg:col-span-2"
    >
      {adding && (
        <form
          className="mb-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            add(path);
          }}
        >
          <input
            autoFocus
            value={path}
            onChange={(e) => setPath(e.target.value)}
            placeholder="C:\Scripts\ten-script.ahk"
            className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground"
          >
            Thêm
          </button>
        </form>
      )}
      {state.scripts.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
          Chưa có script nào. Bấm + để thêm file .ahk.
        </p>
      ) : (
        <ul className="space-y-2 overflow-y-auto">
          {state.scripts.map((s) => (
            <li
              key={s.id}
              className="group flex items-center justify-between gap-3 rounded-2xl border border-border/60 bg-background/60 px-4 py-2.5"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{s.name}</p>
                <p className="truncate font-mono text-[11px] text-muted-foreground" title={s.path}>
                  {s.path}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setScripts((list) => list.filter((x) => x.id !== s.id))}
                  className="rounded-lg px-1.5 text-xs text-muted-foreground opacity-0 transition hover:text-destructive group-hover:opacity-100 focus:opacity-100"
                  aria-label={`Xóa ${s.name}`}
                  title="Xóa khỏi danh sách"
                >
                  ✕
                </button>
                <Switch
                  checked={s.enabled}
                  onCheckedChange={(on) => toggle(s, on)}
                  aria-label={`Bật/tắt ${s.name}`}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </HubCard>
  );
}
