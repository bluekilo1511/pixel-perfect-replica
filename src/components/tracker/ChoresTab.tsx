import React, { useState } from "react";
import { useTracker } from "@/lib/tracker/store";
import { makeTask, dateStr, type PriorityLevel } from "@/lib/tracker/model";
import {
  Sparkles,
  CheckCircle2,
  Circle,
  Plus,
  Trash2,
  Pin,
  Clock,
  Layers,
  Home,
  Coffee,
  CheckCheck,
} from "lucide-react";
import { toast } from "sonner";

export const ChoresTab: React.FC = () => {
  const { data, update, finish } = useTracker();
  const today = dateStr();

  // New chore form state
  const [title, setTitle] = useState("");
  const [minutes, setMinutes] = useState(10);
  const [pinned, setPinned] = useState(false);
  const [priority, setPriority] = useState<PriorityLevel>("p2");
  const [filterMode, setFilterMode] = useState<"all" | "active" | "completed">("all");

  // Filter chores: tasks explicitly marked as chore, or custom/routine tasks without study subject
  const chores = data.tasks.filter(
    (t) => (Boolean(t.chore) || (!t.subject && (t.kind === "custom" || t.kind === "water" || t.emoji === "🧹" || t.emoji === "💧"))) && t.date === today
  );

  const activeChores = chores.filter((t) => !t.completed);
  const completedChores = chores.filter((t) => t.completed);

  const displayedChores =
    filterMode === "active"
      ? activeChores
      : filterMode === "completed"
      ? completedChores
      : chores;

  const handleAddChore = (e: React.FormEvent) => {
    e.preventDefault();
    const choreName = title.trim();
    if (!choreName) {
      toast.error("Vui lòng nhập tên việc vặt cần làm!");
      return;
    }

    const newTask = makeTask(choreName, "custom", Math.max(1, minutes), today, {
      pinned,
      priority,
      chore: true,
      emoji: "🧹",
    });

    update((prev) => ({
      ...prev,
      tasks: [newTask, ...prev.tasks],
    }));

    toast.success(`Đã thêm: ${choreName}`);
    setTitle("");
    setMinutes(10);
  };

  const handleComplete = (taskId: string, taskTitle: string) => {
    finish(taskId);
    toast.success(`Hoàn thành: ${taskTitle}!`, {
      description: "+XP và Xu đã được cộng vào tài khoản!",
    });
  };

  const handleDelete = (taskId: string) => {
    update((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== taskId),
    }));
  };

  const handleTogglePin = (taskId: string) => {
    update((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, pinned: !t.pinned } : t)),
    }));
  };

  const CHORE_PRESETS = [
    { title: "Dọn dẹp bàn học", minutes: 5 },
    { title: "Uống 1 cốc nước ấm", minutes: 2 },
    { title: "Gấp chăn màn & Quét phòng", minutes: 10 },
    { title: "Đổ rác & Rửa chén", minutes: 15 },
    { title: "Chuẩn bị sách vở cho ngày mai", minutes: 5 },
    { title: "Tắm & Vệ sinh cá nhân", minutes: 20 },
  ];

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto p-4 sm:p-6 space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-border/60 pb-5">
        <div>
          <h1 className="text-2xl font-black tracking-tight flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-amber-500/10 text-amber-500">
              <Home className="w-6 h-6" />
            </span>
            Khu Việc Vặt & Đời Sống
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Quản lý việc nhà, sinh hoạt, thói quen hàng ngày gọn gàng, không bị lẫn với việc học!
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl border border-border bg-card text-xs font-semibold text-foreground">
            <CheckCheck className="w-4 h-4 text-emerald-500" />
            <span>Đã xong: {completedChores.length} / {chores.length} việc</span>
          </div>
        </div>
      </div>

      {/* Main Grid: Form & List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Input Form & Presets (5 cols) */}
        <div className="lg:col-span-5 space-y-5">
          {/* Quick Presets */}
          <div className="rounded-2xl border border-border/60 bg-card p-4 sm:p-5 shadow-sm space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-2 text-foreground">
              <Sparkles className="w-4 h-4 text-amber-500" />
              Thêm nhanh thói quen thường ngày
            </h3>
            <div className="flex flex-wrap gap-2">
              {CHORE_PRESETS.map((p) => (
                <button
                  key={p.title}
                  type="button"
                  onClick={() => {
                    setTitle(p.title);
                    setMinutes(p.minutes);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-border/60 bg-background hover:bg-accent text-xs font-medium text-foreground transition-all"
                >
                  {p.title} ({p.minutes}p)
                </button>
              ))}
            </div>
          </div>

          {/* Add Chore Form */}
          <form
            onSubmit={handleAddChore}
            className="rounded-2xl border border-border/60 bg-card p-5 space-y-4 shadow-sm"
          >
            <h3 className="text-base font-bold flex items-center gap-2 text-foreground">
              <Plus className="w-4 h-4 text-primary" />
              Tạo việc vặt mới
            </h3>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">Tên việc cần làm *</label>
              <input
                type="text"
                placeholder="Ví dụ: Rửa bát, tưới cây, mua đồ dùng..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-input bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">Thời gian (phút)</label>
                <input
                  type="number"
                  min="1"
                  max="180"
                  value={minutes}
                  onChange={(e) => setMinutes(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-3 py-2 rounded-xl border border-input bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">Mức ưu tiên</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                  className="w-full px-3 py-2 rounded-xl border border-input bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                >
                  <option value="p1">Ưu tiên 1 (Gấp & Quan trọng) 🔴</option>
                  <option value="p2">Ưu tiên 2 (Quan trọng dài hạn) 🟡</option>
                  <option value="p3">Ưu tiên 3 (Cần làm sớm) 🔵</option>
                  <option value="p4">Ưu tiên 4 (Thảnh thơi) 🟢</option>
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                id="pinChore"
                checked={pinned}
                onChange={(e) => setPinned(e.target.checked)}
                className="rounded border-input text-primary focus:ring-primary"
              />
              <label htmlFor="pinChore" className="text-xs font-medium text-foreground cursor-pointer flex items-center gap-1.5">
                <Pin className="w-3.5 h-3.5 text-primary" />
                Ghim việc này lặp lại mỗi ngày
              </label>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 shadow transition-all flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4" />
              Thêm việc vặt
            </button>
          </form>
        </div>

        {/* Right Column: Chores List (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          {/* Filter Bar */}
          <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFilterMode("all")}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                  filterMode === "all"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-accent"
                }`}
              >
                Tất cả ({chores.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode("active")}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                  filterMode === "active"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-accent"
                }`}
              >
                Chưa xong ({activeChores.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode("completed")}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                  filterMode === "completed"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-accent"
                }`}
              >
                Đã xong ({completedChores.length})
              </button>
            </div>
          </div>

          {/* List */}
          {displayedChores.length === 0 ? (
            <div className="text-center py-12 border border-dashed border-border rounded-2xl bg-card/40">
              <Coffee className="w-10 h-10 text-muted-foreground/40 mx-auto mb-2" />
              <p className="text-sm font-semibold text-muted-foreground">Không có việc vặt nào trong danh sách!</p>
              <p className="text-xs text-muted-foreground/80 mt-1">
                Tất cả việc nhà đã được giải quyết hoặc chưa được thêm vào.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {displayedChores.map((c) => (
                <div
                  key={c.id}
                  className={`p-3.5 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                    c.completed
                      ? "border-border/50 bg-card/40 opacity-70"
                      : "border-border bg-card shadow-xs hover:border-primary/40"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => handleComplete(c.id, c.title)}
                      className="text-muted-foreground hover:text-primary transition-colors flex-shrink-0"
                      title={c.completed ? "Đã xong" : "Đánh dấu hoàn thành"}
                    >
                      {c.completed ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-500 fill-emerald-500/20" />
                      ) : (
                        <Circle className="w-5 h-5" />
                      )}
                    </button>

                    <div className="min-w-0 space-y-0.5">
                      <div className={`text-sm font-semibold truncate ${c.completed ? "line-through text-muted-foreground" : "text-foreground"}`}>
                        {c.title}
                      </div>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {c.minutes}p
                        </span>
                        {c.priority && (
                          <span className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                            c.priority === "p1" ? "text-red-500 bg-red-500/10" : c.priority === "p4" ? "text-emerald-500 bg-emerald-500/10" : "text-amber-500 bg-amber-500/10"
                          }`}>
                            {c.priority === "p1" ? "P1" : c.priority === "p2" ? "P2" : c.priority === "p3" ? "P3" : "P4"}
                          </span>
                        )}
                        {c.pinned && (
                          <span className="flex items-center gap-0.5 text-primary text-[10px] font-semibold">
                            <Pin className="w-3 h-3" /> Ghim mỗi ngày
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => handleTogglePin(c.id)}
                      className={`p-1.5 rounded-lg transition-colors ${
                        c.pinned
                          ? "text-primary bg-primary/10"
                          : "text-muted-foreground hover:text-foreground hover:bg-accent"
                      }`}
                      title={c.pinned ? "Bỏ ghim hàng ngày" : "Ghim lặp lại hàng ngày"}
                    >
                      <Pin className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(c.id)}
                      className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                      title="Xóa việc này"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
