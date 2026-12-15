import { useEffect, useMemo, useState } from "react";
import {
  DIFFICULTY_LABEL,
  boxOf,
  colOf,
  conflicts,
  rowOf,
  type Difficulty,
} from "@/lib/home-hub/sudoku";
import { MAX_MISTAKES, useSudoku } from "./useSudoku";

const fmt = (s: number) =>
  `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

/** Playable 9×9 Sudoku: click or arrow keys to select, 1–9 to fill, Backspace to erase. */
export function SudokuGame({ active }: { active: boolean }) {
  const { game, lost, newGame, restart, input, hint } = useSudoku(active);
  const [sel, setSel] = useState<number | null>(null);
  const bad = useMemo(() => conflicts(game.grid), [game.grid]);
  const selVal = sel !== null ? game.grid[sel] : 0;

  const counts = useMemo(() => {
    const c = Array(10).fill(0) as number[];
    game.grid.forEach((v, i) => {
      if (v && v === game.solution[i]) c[v]!++;
    });
    return c;
  }, [game.grid, game.solution]);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (/^[1-9]$/.test(e.key) && sel !== null) {
        input(sel, Number(e.key));
        e.preventDefault();
      } else if ((e.key === "Backspace" || e.key === "Delete" || e.key === "0") && sel !== null) {
        input(sel, 0);
        e.preventDefault();
      } else if (e.key.startsWith("Arrow")) {
        const cur = sel ?? 40;
        const r = rowOf(cur);
        const c = colOf(cur);
        const next =
          e.key === "ArrowUp"
            ? ((r + 8) % 9) * 9 + c
            : e.key === "ArrowDown"
              ? ((r + 1) % 9) * 9 + c
              : e.key === "ArrowLeft"
                ? r * 9 + ((c + 8) % 9)
                : r * 9 + ((c + 1) % 9);
        setSel(next);
        e.preventDefault();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, sel, input]);

  const startNew = (d: Difficulty) => {
    newGame(d);
    setSel(null);
  };

  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-start">
      <div className="mx-auto w-full max-w-[min(100%,26rem)]">
        <div
          role="grid"
          aria-label="Bảng Sudoku"
          className="grid aspect-square grid-cols-9 overflow-hidden rounded-2xl border-2 border-foreground/70 bg-card"
        >
          {game.grid.map((v, i) => {
            const given = game.puzzle[i] !== 0;
            const r = rowOf(i);
            const c = colOf(i);
            const isSel = sel === i;
            const related =
              sel !== null && (rowOf(sel) === r || colOf(sel) === c || boxOf(sel) === boxOf(i));
            const sameNum = !!selVal && v === selVal;
            const wrong = !given && v !== 0 && (v !== game.solution[i] || bad.has(i));
            return (
              <button
                key={i}
                type="button"
                role="gridcell"
                aria-label={`Hàng ${r + 1}, cột ${c + 1}${v ? `, số ${v}` : ", trống"}`}
                onClick={() => setSel(i)}
                className={[
                  "grid place-items-center text-base font-semibold tabular-nums transition-colors sm:text-xl",
                  c % 3 === 2 && c !== 8
                    ? "border-r-2 border-r-foreground/60"
                    : "border-r border-r-border",
                  r % 3 === 2 && r !== 8
                    ? "border-b-2 border-b-foreground/60"
                    : "border-b border-b-border",
                  isSel
                    ? "bg-primary/30"
                    : sameNum
                      ? "bg-primary/18"
                      : related
                        ? "bg-muted/70"
                        : "bg-card",
                  given ? "text-foreground" : wrong ? "text-destructive" : "text-primary",
                ].join(" ")}
              >
                {v || ""}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex w-full flex-col gap-3 md:w-56">
        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          <Stat label="Thời gian" value={fmt(game.seconds)} />
          <Stat label="Lỗi" value={`${game.mistakes}/${MAX_MISTAKES}`} danger={game.mistakes > 0} />
          <Stat label="Mức" value={DIFFICULTY_LABEL[game.difficulty]} />
        </div>

        {(game.won || lost) && (
          <div
            className={`rounded-2xl p-3 text-center text-sm font-semibold ${
              game.won ? "bg-primary/15 text-primary" : "bg-destructive/15 text-destructive"
            }`}
          >
            {game.won
              ? `🎉 Giải xong trong ${fmt(game.seconds)}${game.hints ? ` · ${game.hints} gợi ý` : ""}`
              : "Sai 3 lần rồi. Chơi lại ván này hoặc mở ván mới nhé."}
          </div>
        )}

        <div className="grid grid-cols-5 gap-1.5 md:grid-cols-3">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
            <button
              key={n}
              type="button"
              disabled={sel === null || counts[n]! >= 9 || game.won || lost}
              onClick={() => sel !== null && input(sel, n)}
              className="relative aspect-square rounded-xl border border-border bg-background text-lg font-bold text-primary transition hover:bg-primary/10 disabled:opacity-35"
            >
              {n}
              <span className="absolute bottom-0.5 right-1 text-[9px] font-normal text-muted-foreground">
                {9 - counts[n]!}
              </span>
            </button>
          ))}
          <button
            type="button"
            disabled={sel === null || game.won || lost}
            onClick={() => sel !== null && input(sel, 0)}
            className="aspect-square rounded-xl border border-border bg-background text-sm transition hover:bg-muted disabled:opacity-35 md:col-span-3 md:aspect-auto md:py-2"
            aria-label="Xóa số"
          >
            ⌫ <span className="hidden md:inline">Xóa</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              const t = hint(sel);
              if (t !== null) setSel(t);
            }}
            disabled={game.won || lost}
            className="rounded-xl border border-border px-3 py-2 text-xs font-medium hover:bg-muted disabled:opacity-40"
          >
            💡 Gợi ý
          </button>
          <button
            type="button"
            onClick={() => {
              restart();
              setSel(null);
            }}
            className="rounded-xl border border-border px-3 py-2 text-xs font-medium hover:bg-muted"
          >
            ↺ Chơi lại
          </button>
        </div>

        <div>
          <p className="mb-1.5 text-xs text-muted-foreground">Ván mới</p>
          <div className="grid grid-cols-3 gap-1.5">
            {(Object.keys(DIFFICULTY_LABEL) as Difficulty[]).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => startNew(d)}
                className="rounded-xl bg-primary/10 px-2 py-2 text-xs font-semibold text-primary hover:bg-primary/20"
              >
                {DIFFICULTY_LABEL[d]}
              </button>
            ))}
          </div>
        </div>
        <p className="hidden text-[11px] text-muted-foreground md:block">
          Phím 1–9 để điền, ← ↑ → ↓ để di chuyển, Backspace để xóa.
        </p>
      </div>
    </div>
  );
}

function Stat({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  return (
    <div className="rounded-xl bg-muted/60 px-2 py-1.5">
      <p className="text-[10px] text-muted-foreground">{label}</p>
      <p className={`font-bold tabular-nums ${danger ? "text-destructive" : ""}`}>{value}</p>
    </div>
  );
}
