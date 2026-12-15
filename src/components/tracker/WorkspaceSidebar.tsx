import { useRef, useState } from "react";
import { toast } from "sonner";
import { useTracker } from "@/lib/tracker/store";
import { dateStr, isChoreTask, isStudyTask, xpForLevel } from "@/lib/tracker/model";
import { compressImage } from "@/lib/tracker/image";
import { ChevronDown, ChevronRight } from "lucide-react";

export type WorkspaceTab =
  | "today"
  | "study_hub"
  | "fitness"
  | "meditation"
  | "chores"
  | "eisenhower"
  | "timeline"
  | "week"
  | "exams"
  | "grades"
  | "study"
  | "study_games"
  | "study_maps"
  | "pet"
  | "shop"
  | "market"
  | "forge"
  | "casino"
  | "observatory"
  | "stats"
  | "chronicle"
  | "hall"
  | "friend"
  | "settings"
  | "data";

interface Props {
  currentTab: WorkspaceTab;
  onTabChange: (tab: WorkspaceTab) => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onGoHome?: (() => void) | undefined;
}

interface NavItem {
  id: WorkspaceTab;
  label: string;
  icon: string;
  badge?: number | string | undefined;
  subItems?: { id: WorkspaceTab; label: string; icon: string }[];
}

export function WorkspaceSidebar({
  currentTab,
  onTabChange,
  collapsed,
  onToggleCollapsed,
  onGoHome,
}: Props) {
  const { data, update, status, fileName } = useTracker();
  const fileRef = useRef<HTMLInputElement>(null);
  const today = dateStr();
  const pendingToday = data.tasks.filter((t) => t.date === today && !t.completed);
  const pendingCount = pendingToday.length;
  const pendingStudy = pendingToday.filter(isStudyTask).length;
  const pendingChores = pendingToday.filter(isChoreTask).length;
  const level = data.game.level;
  const streak = data.streak.count;
  const coins = data.game.catCoins;
  const gems = data.game.lizardGems;
  const tickets = data.game.spinTickets;
  const neededXp = xpForLevel(level);
  const xpPercent = Math.min(100, Math.round((data.game.xp / neededXp) * 100));

  const [openMenus, setOpenMenus] = useState<Record<string, boolean>>({
    today: true,
    study_hub: true,
  });

  const GROUPS: { title: string; items: NavItem[] }[] = [
    {
      title: "Tổng quan & Đời sống",
      items: [
        {
          id: "today",
          label: "Hôm nay",
          icon: "☀️",
          badge: pendingCount > 0 ? pendingCount : undefined,
          subItems: [
            { id: "today", label: "Tổng quan", icon: "🏠" },
            { id: "timeline", label: "Timeline 24h", icon: "⏳" },
            { id: "eisenhower", label: "Ma trận Eisenhower", icon: "🧭" },
          ],
        },
        {
          id: "study_hub",
          label: "Học tập",
          icon: "📚",
          badge: pendingStudy > 0 ? pendingStudy : undefined,
          subItems: [
            { id: "study_hub", label: "Nhiệm vụ & Bấm giờ", icon: "📝" },
            { id: "grades", label: "Sổ điểm & Môn", icon: "📊" },
            { id: "week", label: "Thời khóa biểu & Thi", icon: "📅" },
            { id: "study", label: "Flashcard & Ôn tập", icon: "🃏" },
            { id: "study_games", label: "Trò chơi ôn bài", icon: "🎮" },
            { id: "study_maps", label: "Sơ đồ tư duy", icon: "🧠" },
          ],
        },
        { id: "fitness", label: "Tập thể dục", icon: "💪" },
        { id: "meditation", label: "Thiền & Tĩnh tâm", icon: "🧘" },
        {
          id: "chores",
          label: "Việc vặt",
          icon: "🧹",
          badge: pendingChores > 0 ? pendingChores : undefined,
        },
      ],
    },
    {
      title: "Vương quốc & Hệ thống",
      items: [
        {
          id: "pet",
          label: "Vương quốc",
          icon: "🏰",
          subItems: [
            { id: "pet", label: "Pet & Phòng", icon: "🐱" },
            { id: "shop", label: "Cửa hàng & Tủ đồ", icon: "🛒" },
            { id: "market", label: "Chợ Hư Không", icon: "🌌" },
            { id: "forge", label: "Lò Giả Kim", icon: "⚗️" },
            { id: "casino", label: "Sòng bạc", icon: "🎰" },
            { id: "observatory", label: "Đài Thiên Văn", icon: "🔭" },
          ],
        },
        { id: "stats", label: "Thống kê & Giờ vàng", icon: "📈" },
        {
          id: "chronicle",
          label: "Nhật ký",
          icon: "📖",
          subItems: [
            { id: "chronicle", label: "Báo cáo tuần & tháng", icon: "📰" },
            { id: "hall", label: "Kỷ yếu & Bản đồ sao", icon: "🏛️" },
            { id: "friend", label: "Tiến trình bạn bè", icon: "👥" },
          ],
        },
        {
          id: "settings",
          label: "Cài đặt",
          icon: "⚙️",
          subItems: [
            { id: "settings", label: "Chung & Tập trung", icon: "🎛️" },
            { id: "data", label: "Dữ liệu & Sao lưu", icon: "💾" },
          ],
        },
      ],
    },
  ];

  const isItemActive = (item: NavItem) =>
    currentTab === item.id ||
    (item.id === "study_hub" && currentTab === "exams") ||
    !!item.subItems?.some((s) => s.id === currentTab);

  return (
    <aside
      className={`flex h-full flex-col border-r border-border bg-card/60 backdrop-blur-md transition-all duration-200 ${
        collapsed ? "w-16" : "w-64"
      }`}
    >
      {/* Profile / Workspace Header */}
      <div
        className={`border-b border-border/60 ${collapsed ? "p-2 space-y-2 text-center" : "p-3.5 space-y-2.5"}`}
      >
        {collapsed ? (
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={onToggleCollapsed}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-primary/20 hover:text-primary transition text-xs"
              title="Mở rộng thanh bên (▶)"
              aria-label="Mở rộng thanh bên"
            >
              ▶
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              title="Đổi ảnh đại diện"
              className="group relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-primary/15 text-xs font-bold text-primary shadow-sm hover:ring-2 hover:ring-primary/40 transition"
            >
              {data.avatarBase64 ? (
                <img src={data.avatarBase64} alt="Avatar" className="size-full object-cover" />
              ) : (
                <span>Lv.{level}</span>
              )}
              <span className="absolute inset-0 grid place-items-center bg-foreground/50 text-[10px] text-background opacity-0 transition group-hover:opacity-100 font-medium">
                📷
              </span>
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                title="Đổi ảnh đại diện"
                className="group relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-primary/15 text-sm font-bold text-primary shadow-sm hover:ring-2 hover:ring-primary/40 transition"
              >
                {data.avatarBase64 ? (
                  <img src={data.avatarBase64} alt="Avatar" className="size-full object-cover" />
                ) : (
                  <span>Lv.{level}</span>
                )}
                <span className="absolute inset-0 grid place-items-center bg-foreground/50 text-[10px] text-background opacity-0 transition group-hover:opacity-100 font-medium">
                  📷
                </span>
              </button>
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold text-xs tracking-tight">
                  {data.ownerName || "Học sinh"}
                </p>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground mt-0.5">
                  <span title="Chuỗi ngày học liên tục">🔥 {streak}</span>
                  <span title="Xu mèo">😺 {coins}</span>
                  <span title="Đá thằn lằn">🦎 {gems}</span>
                  <span title="Lượt quay may mắn">🎟️ {tickets}</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onToggleCollapsed}
              className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition text-xs"
              title="Thu gọn thanh bên (◀)"
              aria-label="Thu gọn thanh bên"
            >
              ◀
            </button>
          </div>
        )}

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            try {
              const b64 = await compressImage(f, 256);
              update((d) => ({ ...d, avatarBase64: b64 }));
              toast.success("Đã cập nhật ảnh đại diện");
            } catch {
              toast.error("Không đọc được ảnh");
            }
          }}
        />

        {/* User XP bar when expanded */}
        {!collapsed && (
          <div className="space-y-1">
            <div className="flex justify-between text-[10px] text-muted-foreground">
              <span>Cấp {level} · XP</span>
              <span>
                {data.game.xp}/{neededXp}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full bg-gradient-to-r from-primary to-accent transition-all duration-300"
                style={{ width: `${xpPercent}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Navigation Groups */}
      <div className={`flex-1 space-y-4 overflow-y-auto ${collapsed ? "px-1.5 py-2.5" : "p-2.5"}`}>
        {onGoHome && (
          <button
            type="button"
            onClick={onGoHome}
            className={`flex w-full items-center rounded-xl border border-primary/25 bg-primary/8 text-xs font-semibold text-primary transition hover:bg-primary/15 ${
              collapsed ? "justify-center px-0 py-2.5" : "gap-2.5 px-2.5 py-2"
            }`}
            title="Về Home Hub"
            aria-label="Về Home Hub"
          >
            <span className="text-base">🏠</span>
            {!collapsed && <span>Về Home Hub</span>}
          </button>
        )}
        {GROUPS.map((group, gIdx) => (
          <div key={gIdx} className="space-y-1">
            {!collapsed && (
              <p className="px-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground/80">
                {group.title}
              </p>
            )}
            {group.items.map((item) => {
              const active = isItemActive(item);
              const menuOpen = openMenus[item.id] ?? active;

              return (
                <div key={item.id} className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (item.subItems) setOpenMenus((m) => ({ ...m, [item.id]: true }));
                      onTabChange(item.id);
                    }}
                    title={item.label}
                    className={`flex w-full items-center ${
                      collapsed ? "justify-center px-0 py-2.5" : "gap-2.5 px-2.5 py-2"
                    } rounded-xl text-xs font-medium transition ${
                      active
                        ? "bg-primary text-primary-foreground font-semibold shadow-sm"
                        : "text-foreground/80 hover:bg-muted/60 hover:text-foreground"
                    }`}
                  >
                    <div className="relative flex items-center justify-center">
                      <span className="text-base shrink-0">{item.icon}</span>
                      {collapsed && item.badge !== undefined && (
                        <span className="absolute -top-1.5 -right-2 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-primary px-1 text-[9px] font-bold text-primary-foreground ring-1 ring-card">
                          {item.badge}
                        </span>
                      )}
                    </div>
                    {!collapsed && (
                      <span className="truncate flex-1 text-left font-semibold">{item.label}</span>
                    )}

                    {!collapsed && item.subItems && (
                      <span
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenus((m) => ({ ...m, [item.id]: !menuOpen }));
                        }}
                        className="p-0.5 text-xs opacity-75 hover:opacity-100"
                      >
                        {menuOpen ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                      </span>
                    )}

                    {!collapsed && item.badge !== undefined && (
                      <span
                        className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                          active
                            ? "bg-primary-foreground/20 text-primary-foreground"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>

                  {/* Sub-items for Study Hub */}
                  {!collapsed && menuOpen && item.subItems && (
                    <div className="ml-4 pl-2 border-l border-border/60 space-y-0.5 pt-0.5 pb-1">
                      {item.subItems.map((sub) => {
                        const isSubActive =
                          sub.id === "week"
                            ? currentTab === "week" || currentTab === "exams"
                            : currentTab === sub.id;

                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => onTabChange(sub.id)}
                            className={`flex w-full items-center gap-2 px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition ${
                              isSubActive
                                ? "bg-primary/15 text-primary font-bold"
                                : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                            }`}
                          >
                            <span className="text-xs shrink-0">{sub.icon}</span>
                            <span className="truncate">{sub.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* Footer controls */}
      <div className={`border-t border-border/60 ${collapsed ? "p-1.5" : "p-2.5"} space-y-2`}>
        {!collapsed && (
          <div className="flex items-center justify-between px-1 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1.5 truncate">
              <span
                className={`size-2 shrink-0 rounded-full ${
                  status === "saved"
                    ? "bg-success"
                    : status === "error"
                      ? "bg-destructive"
                      : "bg-accent"
                }`}
              />
              <span className="truncate">{fileName ?? "Tự động lưu"}</span>
            </span>
            <span className="shrink-0 opacity-60">v2.0</span>
          </div>
        )}
        <button
          type="button"
          onClick={() => {
            const current = data.settings.themeMode ?? "auto";
            const next = current === "light" ? "dark" : current === "dark" ? "auto" : "light";
            update((d) => ({
              ...d,
              settings: { ...d.settings, themeMode: next },
            }));
          }}
          className={`flex w-full items-center justify-center gap-2 rounded-xl border border-border/80 bg-background/60 ${
            collapsed ? "py-2 px-0" : "py-1.5 px-2"
          } text-xs text-muted-foreground hover:bg-muted hover:text-foreground transition`}
          title="Đổi giao diện (Tự động / Sáng / Tối)"
        >
          <span>
            {collapsed
              ? (data.settings.themeMode ?? "auto") === "light"
                ? "☀️"
                : (data.settings.themeMode ?? "auto") === "dark"
                  ? "🌙"
                  : "🌓"
              : (data.settings.themeMode ?? "auto") === "light"
                ? "☀️ Sáng"
                : (data.settings.themeMode ?? "auto") === "dark"
                  ? "🌙 Tối"
                  : "🌓 Tự động"}
          </span>
        </button>
      </div>
    </aside>
  );
}
