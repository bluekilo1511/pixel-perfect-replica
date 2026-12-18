import { useState } from "react";
import { toast } from "sonner";
import { getDesktop, isDesktop } from "@/lib/home-hub/desktopBridge";
import type { HubState } from "@/lib/home-hub/hubState";
import { HubCard } from "./HubCard";

interface Props {
  state: HubState;
  patch: (p: Partial<HubState>) => void;
  onOpenSudoku: () => void;
  sudokuStatus: string;
}

/** Card 4: quick open documents folder + Sudoku tile. */
export function UtilitiesCard({ state, patch, onOpenSudoku, sudokuStatus }: Props) {
  const [editing, setEditing] = useState(false);

  const openDocs = async () => {
    const d = getDesktop();
    if (d?.openPath) {
      try {
        await d.openPath(state.docsPath);
      } catch {
        toast.error("Không mở được thư mục này");
      }
      return;
    }
    toast("Mở thư mục chỉ chạy trong bản app Desktop", {
      description: `Thư mục đã lưu: ${state.docsPath}`,
    });
  };

  const changeFolder = async () => {
    const pick = getDesktop()?.pickFolder;
    if (pick) {
      const p = await pick();
      if (p) patch({ docsPath: p });
      return;
    }
    setEditing((v) => !v);
  };

  return (
    <HubCard
      icon="🧰"
      title="Tiện ích & Giải trí"
      subtitle="Mở nhanh tài liệu, nghỉ giải lao với Sudoku"
      className="lg:col-span-3"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-border/60 bg-background/60 p-4">
          <div className="flex items-start gap-3">
            <span className="text-3xl">📁</span>
            <div className="min-w-0">
              <p className="text-sm font-semibold">Thư mục tài liệu</p>
              {editing ? (
                <input
                  autoFocus
                  defaultValue={state.docsPath}
                  onBlur={(e) => {
                    const v = e.target.value.trim();
                    if (v) patch({ docsPath: v });
                    setEditing(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                    if (e.key === "Escape") setEditing(false);
                  }}
                  className="mt-1 w-full rounded-lg border border-border bg-background px-2 py-1 font-mono text-[11px]"
                />
              ) : (
                <p
                  className="truncate font-mono text-[11px] text-muted-foreground"
                  title={state.docsPath}
                >
                  {state.docsPath}
                </p>
              )}
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={openDocs}
              className="flex-1 whitespace-nowrap rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground shadow hover:opacity-90"
            >
              Mở thư mục
            </button>
            <button
              type="button"
              onClick={changeFolder}
              className="rounded-xl border border-border px-3 py-2 text-xs font-medium hover:bg-muted"
            >
              {isDesktop() ? "Chọn…" : editing ? "Xong" : "Đổi đường dẫn"}
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenSudoku}
          className="group flex items-center gap-4 rounded-2xl border border-primary/25 bg-gradient-to-br from-primary/10 to-accent/10 p-4 text-left transition hover:border-primary/50 hover:shadow-md"
        >
          <div className="grid size-16 shrink-0 grid-cols-3 gap-0.5 rounded-xl bg-primary/20 p-1">
            {[5, 0, 3, 0, 7, 0, 9, 0, 1].map((n, i) => (
              <span
                key={i}
                className="grid place-items-center rounded-[4px] bg-card text-[10px] font-bold text-primary"
              >
                {n || ""}
              </span>
            ))}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold">Sudoku</p>
            <p className="text-xs text-muted-foreground">{sudokuStatus}</p>
            <span className="mt-2 inline-block text-xs font-semibold text-primary transition group-hover:translate-x-0.5">
              Chơi ngay →
            </span>
          </div>
        </button>
      </div>
    </HubCard>
  );
}
