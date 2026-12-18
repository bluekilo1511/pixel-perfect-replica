import { useTracker } from "@/lib/tracker/store";
import { dateStr, isChoreTask, isStudyTask } from "@/lib/tracker/model";
import { HubCard } from "./HubCard";

interface Props {
  onOpen: () => void;
}

/** Card 1: entry point into the existing study & life workspace. */
export function WorkspaceCard({ onOpen }: Props) {
  const { data } = useTracker();
  const today = dateStr();
  const todays = data.tasks.filter((t) => t.date === today);
  const pending = todays.filter((t) => !t.completed);
  const done = todays.length - pending.length;
  const studyLeft = pending.filter(isStudyTask).length;
  const choresLeft = pending.filter(isChoreTask).length;
  const focusMin = data.sessionLog
    .filter((s) => dateStr(new Date(s.at)) === today)
    .reduce((sum, s) => sum + (s.minutes || 0), 0);
  const progress = todays.length ? Math.round((done / todays.length) * 100) : 0;
  const nextUp = pending
    .filter((t) => t.timeRange)
    .sort((a, b) => (a.timeRange ?? "").localeCompare(b.timeRange ?? ""))[0];

  const stats = [
    { label: "Việc còn lại", value: pending.length, icon: "📝" },
    { label: "Phút tập trung", value: focusMin, icon: "⏱️" },
    { label: "Chuỗi ngày", value: data.streak.count, icon: "🔥" },
    { label: "Cấp độ", value: data.game.level, icon: "⭐" },
  ];

  return (
    <HubCard
      icon="📚"
      title="Không gian Học tập & Đời sống"
      subtitle="Nhiệm vụ, sổ điểm, tập luyện, thiền, việc vặt"
      className="lg:col-span-3 lg:row-span-2"
    >
      <button
        type="button"
        onClick={onOpen}
        className="group flex flex-1 flex-col justify-between gap-5 rounded-2xl border border-primary/25 bg-gradient-to-br from-primary/12 via-primary/5 to-accent/10 p-5 text-left transition hover:border-primary/50 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <div>
          <p className="text-sm text-muted-foreground">Hôm nay</p>
          <p className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            {todays.length === 0
              ? "Chưa có việc nào cho hôm nay"
              : pending.length === 0
                ? "Xong hết việc hôm nay 🎉"
                : `Còn ${pending.length} việc cần làm`}
          </p>
          {todays.length > 0 && (
            <div className="mt-4 space-y-1.5">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>
                  Đã xong {done}/{todays.length}
                </span>
                <span>{progress}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-primary to-accent transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}
          <div className="mt-4 flex flex-wrap gap-2 text-xs">
            <span className="rounded-full bg-background/70 px-3 py-1">📖 {studyLeft} việc học</span>
            <span className="rounded-full bg-background/70 px-3 py-1">
              🧹 {choresLeft} việc vặt
            </span>
            {nextUp && (
              <span className="rounded-full bg-background/70 px-3 py-1">
                ⏰ Tiếp theo: {nextUp.timeRange} · {nextUp.title}
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="rounded-2xl bg-background/70 p-3">
              <p className="text-xs text-muted-foreground">
                {s.icon} {s.label}
              </p>
              <p className="mt-1 text-xl font-bold tabular-nums">{s.value}</p>
            </div>
          ))}
        </div>

        <span className="inline-flex w-fit items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow transition group-hover:gap-3">
          Vào không gian làm việc →
        </span>
      </button>
    </HubCard>
  );
}
