import { useState } from "react";
import { useTracker } from "@/lib/tracker/store";
import { toast } from "sonner";
import { RAID_HP, raidStatus } from "@/lib/tracker/quests";
import { logPetEvent } from "@/lib/tracker/petLog";
import {
  bumpStats,
  expeditionStatus,
  grantPetXp,
  petEmoji,
  petTitle,
  petXpForLevel,
  startExpedition,
  TIER_BADGE,
  tierOf,
} from "@/lib/tracker/extras";
import { moodOf, MOOD_META, SPECIES } from "@/lib/tracker/gamify";
import { isChoreTask, WATER_GOAL, dateStr } from "@/lib/tracker/model";
import { requestTimerFullscreen } from "./TimerFullscreen";
import { MidBreakButton } from "./MidBreakButton";
import { CompleteTaskDialog } from "./CompleteTaskDialog";
import { matchSubject } from "@/lib/tracker/tkb";
import { Button } from "@/components/ui/button";

interface Props {
  onSelectTask?: (id: string) => void;
}

export function CompanionZenHud({ onSelectTask }: Props) {
  const { data, update, timer, startTimer, pauseTimer, resetTimer, finish, drinkWater } =
    useTracker();
  const activeTaskId = timer?.taskId ?? null;
  const [finishOpen, setFinishOpen] = useState(false);
  const today = dateStr();
  const focusToday = data.dailyStats[today]?.focusMin ?? 0;
  const pet = data.petState;
  const game = data.game;
  const mood = moodOf(pet);
  const moodMeta = MOOD_META[mood];
  const tier = tierOf(pet.petLevel || 1);
  const tierBadge = TIER_BADGE[tier];
  const neededXp = petXpForLevel(pet.petLevel || 1);
  const xpPercent = Math.min(100, Math.round(((pet.petXp || 0) / neededXp) * 100));

  // Focus timer task
  const activeTask = data.tasks.find((t) => t.id === activeTaskId);
  const nextTask = activeTask ?? data.tasks.find((t) => !t.completed && t.minutes > 0);
  const nextSecs =
    activeTaskId === nextTask?.id
      ? (timer?.remaining ?? nextTask?.remainingSeconds) || (nextTask ? nextTask.minutes * 60 : 0)
      : nextTask?.remainingSeconds || (nextTask ? nextTask.minutes * 60 : 0);

  const handleFeedPet = () => {
    if (game.catCoins < 10) {
      toast.error("Cần 10 😺 để cho pet ăn. Hãy làm thêm nhiệm vụ!");
      return;
    }
    let success = false;
    update((d) => {
      if (d.game.catCoins < 10) return d;
      success = true;
      const p = d.petState;
      const fed = {
        ...p,
        hunger: Math.min(100, p.hunger + 30),
        happiness: Math.min(100, p.happiness + 20),
      };
      const curToday = dateStr();
      const updated = {
        ...d,
        dailyStats: bumpStats(d.dailyStats, curToday, { treats: 1 }),
        game: { ...d.game, catCoins: Math.max(0, d.game.catCoins - 10) },
        petState: grantPetXp(fed, 25).pet,
      };
      return logPetEvent(
        updated,
        "feed",
        `🍖 ${petEmoji(fed)} được thưởng bữa ngon — bụng no tròn, vui vẻ hơn!`,
      );
    });
    if (success) {
      toast.success("Đã cho pet ăn no nê! 🍖 (-10 😺, +25 XP, +1 nhiệm vụ ngày)");
    } else {
      toast.error("Chưa đủ 10 😺 để cho pet ăn.");
    }
  };

  return (
    <aside className="flex h-full flex-col overflow-hidden bg-transparent">
      {/* Pinned Top Header - aligned with middle pane header */}
      <div className="flex min-h-[61px] items-center justify-between border-b border-border/60 bg-card/40 px-4 py-3.5 backdrop-blur-md">
        <span
          className="truncate text-xs font-semibold uppercase tracking-wider text-muted-foreground"
          title="Đồng hành & Góc tập trung"
        >
          Đồng hành & Tập trung
        </span>
        <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary">
          Lv.{pet.petLevel || 1} {tierBadge}
        </span>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {/* Pet Card */}
        <div className="rounded-2xl border border-border/80 bg-background/80 p-3.5 space-y-3">
          <div className="flex items-center gap-3">
            <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-muted/60 text-3xl shadow-inner">
              <span>{petEmoji(pet)}</span>
              <span className="absolute -bottom-1 -right-1 text-xs" title={moodMeta.label}>
                {moodMeta.face}
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold text-sm">{pet.petName || petTitle(pet)}</p>
              <p className="truncate text-[11px] text-muted-foreground">
                {pet.petName ? petTitle(pet) : SPECIES[pet.species].name}
              </p>
              {/* XP bar */}
              <div className="mt-1.5 space-y-0.5">
                <div className="flex justify-between text-[10px] text-muted-foreground">
                  <span>XP</span>
                  <span>
                    {pet.petXp || 0}/{neededXp}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full bg-gradient-to-r from-primary to-accent transition-all duration-300"
                    style={{ width: `${xpPercent}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Pet Stats & Quick Feed */}
          <div className="flex items-center justify-between border-t border-border/40 pt-2.5 text-xs">
            <div className="flex gap-2 text-[11px]">
              <span title="Độ no">🍖 {pet.hunger}%</span>
              <span title="Độ vui vẻ">💖 {pet.happiness}%</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-amber-500" title="Số xu mèo hiện có">
                😺 {game.catCoins}
              </span>
              <Button
                size="sm"
                variant={game.catCoins >= 10 ? "outline" : "ghost"}
                className="h-7 text-[11px] px-2 font-medium"
                onClick={handleFeedPet}
                disabled={game.catCoins < 10}
                title={game.catCoins >= 10 ? "Cho pet ăn (tốn 10 😺)" : "Cần ít nhất 10 😺"}
              >
                🍖 Cho ăn (-10)
              </Button>
            </div>
          </div>
        </div>

        {/* Mini Focus Controller */}
        <div className="rounded-2xl border border-border/80 bg-secondary/15 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold flex items-center gap-1.5">
              <span>⏱️ Phiên tập trung</span>
            </span>
            {activeTask && (
              <span className="inline-block h-2 w-2 rounded-full bg-success animate-pulse" />
            )}
          </div>

          {nextTask ? (
            (() => {
              const detectedSub = nextTask.subject || matchSubject(data, nextTask.title);
              const isRunning = activeTaskId === nextTask.id;
              const isPaused =
                !isRunning &&
                nextTask.remainingSeconds > 0 &&
                nextTask.remainingSeconds < nextTask.minutes * 60;

              return (
                <div className="space-y-2">
                  <div
                    className="rounded-xl border border-border/60 bg-background/80 p-2 text-xs cursor-pointer hover:border-primary transition"
                    onClick={() => onSelectTask?.(nextTask.id)}
                    title="Bấm để xem chi tiết hoặc chỉnh sửa nhiệm vụ này"
                  >
                    <p className="font-semibold truncate">{nextTask.title}</p>
                    <div className="flex justify-between text-[11px] text-muted-foreground mt-0.5">
                      <span>{detectedSub ? `📚 ${detectedSub}` : "📝 Việc chung"}</span>
                      <span className="font-mono font-bold text-foreground">
                        {Math.floor(nextSecs / 60)}:{String(nextSecs % 60).padStart(2, "0")}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {isRunning ? (
                      <>
                        <Button
                          size="sm"
                          variant="secondary"
                          className="flex-1 h-8 text-xs font-semibold"
                          onClick={pauseTimer}
                          title="Tạm dừng phiên"
                        >
                          ⏸ Dừng
                        </Button>
                        {!isChoreTask(nextTask) && (
                          <MidBreakButton
                            task={nextTask}
                            variant="secondary"
                            compact
                            className="gap-1"
                          />
                        )}
                        <Button
                          size="sm"
                          className="h-8 text-xs font-semibold px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                          onClick={() => setFinishOpen(true)}
                          title="Hoàn thành nhiệm vụ sớm & nhận thưởng"
                        >
                          ✓ Xong
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs px-2"
                          onClick={requestTimerFullscreen}
                          title="Toàn màn hình tập trung"
                        >
                          ⛶
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 text-xs px-2 text-muted-foreground hover:text-destructive"
                          onClick={() => resetTimer(nextTask.id)}
                          title="Hủy phiên tập trung này"
                        >
                          ✕
                        </Button>
                      </>
                    ) : isPaused ? (
                      <>
                        <Button
                          size="sm"
                          className="flex-1 h-8 text-xs font-semibold"
                          onClick={() => startTimer(nextTask.id)}
                        >
                          ▶ Tiếp tục ({Math.ceil(nextSecs / 60)}p)
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs px-2.5"
                          onClick={() => setFinishOpen(true)}
                          title="Đánh dấu hoàn thành"
                        >
                          ✓ Xong
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 text-xs px-2 text-muted-foreground hover:text-destructive"
                          onClick={() => resetTimer(nextTask.id)}
                          title="Đặt lại thời gian ban đầu"
                        >
                          ↺
                        </Button>
                      </>
                    ) : (
                      <Button
                        size="sm"
                        className="flex-1 h-8 text-xs font-semibold"
                        onClick={() => startTimer(nextTask.id)}
                      >
                        ▶ Bắt đầu ({nextTask.minutes}p)
                      </Button>
                    )}
                  </div>
                </div>
              );
            })()
          ) : (
            <p className="text-xs text-muted-foreground py-1 text-center">
              Chưa có nhiệm vụ hẹn giờ nào hôm nay.
            </p>
          )}
        </div>

        <p className="px-1 text-center text-[10px] text-muted-foreground">
          💧 Uống nước, 🎯 mục tiêu tuần và ⚔️ boss ở Tổng quan · 🧭 thám hiểm ở Vương quốc › Pet
        </p>
      </div>

      <CompleteTaskDialog
        open={finishOpen}
        onOpenChange={setFinishOpen}
        task={nextTask ?? null}
        timerElapsedSeconds={
          nextTask && nextSecs < nextTask.minutes * 60
            ? nextTask.minutes * 60 - nextSecs
            : undefined
        }
        onConfirm={(actualMin) => {
          if (nextTask) finish(nextTask.id, true, actualMin);
        }}
      />
    </aside>
  );
}
