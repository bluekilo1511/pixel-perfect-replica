import { useEffect, useState } from "react";
import { useTracker } from "@/lib/tracker/store";
import { useStickyState } from "@/lib/useStickyState";
import { dateStr } from "@/lib/tracker/model";
import { formatDateVN } from "@/lib/tracker/exams";
import { WorkspaceSidebar, type WorkspaceTab } from "./WorkspaceSidebar";
import { TaskDetailInspector } from "./TaskDetailInspector";
import { CompanionZenHud } from "./CompanionZenHud";
import { EisenhowerMatrixView } from "./EisenhowerMatrixView";
import { TimelineView } from "./TimelineView";
import { TodayPanel, ExamCard, WeekGoalsCard, WeekReviewCard } from "./TodayPanel";
import { SpecialDaysCard } from "./SpecialDaysCard";
import { WeeklyGoalCard } from "./WeeklyGoalCard";
import { NextSlotCard } from "./NextSlotCard";
import { TomorrowPrepCard } from "./TomorrowPrepCard";
import { ExtraScheduleCard } from "./ExtraScheduleCard";
import { Timetable } from "./Timetable";
import { PersonalScheduleCard } from "./PersonalScheduleCard";
import { GradeBookCard } from "./GradeBookCard";
import { SubjectChartCard } from "./SubjectChartCard";
import { StudyTab } from "./StudyTab";
import { PetWidget } from "./PetWidget";
import { Casino } from "./Casino";
import { PetShop } from "./PetShop";
import { WeeklyReportCard } from "./WeeklyReport";
import {
  Chronicle,
  AdventureNewspaperCard,
  HallOfFameCard,
  PetAdventureLogCard,
} from "./Chronicle";
import { ConstellationMap } from "./ConstellationMap";
import { SettingsPanel } from "./SettingsPanel";
import { HeatmapCard } from "./HeatmapCard";
import { InterruptionChartCard } from "./InterruptionChartCard";
import { MonthlyReportCard } from "./MonthlyReport";
import { FocusJournalCard } from "./FocusJournal";
import { FriendViewCard } from "./FriendView";
import { Button } from "@/components/ui/button";
import { FitnessTab } from "./FitnessTab";
import { MeditationTab } from "./MeditationTab";
import { ChoresTab } from "./ChoresTab";
import { KingdomMap, type KingdomBuilding } from "./KingdomMap";
import { AlchemyForge } from "./AlchemyForge";
import { AstralObservatory } from "./AstralObservatory";
import { StudyHub } from "./StudyHub";

const VIEW_TITLES: Record<WorkspaceTab, { title: string; icon: string; desc?: string }> = {
  today: { title: "Tổng quan hôm nay", icon: "☀️" },
  eisenhower: {
    title: "Ma trận Eisenhower",
    icon: "🧭",
    desc: "Phân loại việc hôm nay theo mức độ Khẩn cấp & Quan trọng",
  },
  timeline: {
    title: "Timeline 24h",
    icon: "⏳",
    desc: "Kéo thả việc vào khung giờ, tự xếp lịch, né giờ học và khung cố định",
  },
  study_hub: { title: "Học tập · Nhiệm vụ & Bấm giờ", icon: "📝" },
  grades: { title: "Học tập · Sổ điểm & Môn", icon: "📊" },
  week: { title: "Học tập · Thời khóa biểu & Thi", icon: "📅" },
  exams: { title: "Học tập · Thời khóa biểu & Thi", icon: "📅" },
  study: { title: "Học tập · Flashcard & Ôn tập", icon: "🃏" },
  study_games: { title: "Học tập · Trò chơi ôn bài", icon: "🎮" },
  study_maps: { title: "Học tập · Sơ đồ tư duy", icon: "🧠" },
  fitness: { title: "Tập thể dục & Rèn luyện", icon: "💪" },
  meditation: { title: "Thiền & Tĩnh tâm", icon: "🧘" },
  chores: { title: "Việc vặt & Đời sống", icon: "🧹" },
  kingdom: {
    title: "Vương quốc · Bản đồ",
    icon: "🏰",
    desc: "Kéo bản đồ khám phá lâu đài, cảng cá, lò giả kim, cửa hàng, sòng bạc & đài thiên văn",
  },
  pet: { title: "Vương quốc · Pet & Phòng", icon: "🐱" },
  shop: { title: "Vương quốc · Cửa hàng & Tủ đồ", icon: "🛒" },
  fish: { title: "Vương quốc · Đầm Câu Cá", icon: "🎣" },
  forge: { title: "Vương quốc · Lò Giả Kim", icon: "⚗️" },
  casino: { title: "Vương quốc · Sòng Bạc Hư Không", icon: "🎰" },
  observatory: { title: "Vương quốc · Đài Thiên Văn", icon: "🔭" },
  stats: { title: "Thống kê & Giờ vàng", icon: "📈" },
  chronicle: { title: "Nhật ký · Báo cáo tuần & tháng", icon: "📰" },
  hall: { title: "Nhật ký · Kỷ yếu & Bản đồ sao", icon: "🏛️" },
  friend: { title: "Nhật ký · Tiến trình bạn bè", icon: "👥" },
  settings: { title: "Cài đặt · Chung & Tập trung", icon: "⚙️" },
  data: { title: "Cài đặt · Dữ liệu & Sao lưu", icon: "💾" },
};

const ALL_TABS = Object.keys(VIEW_TITLES) as WorkspaceTab[];

export function WorkspaceLayout({ onGoHome }: { onGoHome?: () => void } = {}) {
  const { data } = useTracker();
  const [currentTab, setCurrentTab] = useState<WorkspaceTab>("today");
  const [kingdomBuilding, setKingdomBuilding] = useStickyState<KingdomBuilding | null>(
    "ppr:kingdom-building",
    null,
  );
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    () => typeof window !== "undefined" && window.innerWidth < 1024,
  );
  const [rightPaneOpen, setRightPaneOpen] = useState(true);

  // Listen to ppr:goto-tab events (from Ctrl+K and keyboard shortcuts 1–7)
  useEffect(() => {
    const onGoto = (e: CustomEvent<string>) => {
      const target = e.detail as WorkspaceTab;
      if (ALL_TABS.includes(target)) {
        setCurrentTab(target);
        if (target !== "kingdom") setKingdomBuilding(null);
      }
    };
    window.addEventListener("ppr:goto-tab", onGoto as EventListener);
    return () => window.removeEventListener("ppr:goto-tab", onGoto as EventListener);
  }, [setKingdomBuilding]);

  // Listen to ppr:select-task events (e.g. clicking task title in Today list)
  useEffect(() => {
    const onSelect = (e: CustomEvent<string>) => {
      if (typeof e.detail === "string") {
        setSelectedTaskId(e.detail);
        setRightPaneOpen(true);
      }
    };
    window.addEventListener("ppr:select-task", onSelect as EventListener);
    return () => window.removeEventListener("ppr:select-task", onSelect as EventListener);
  }, []);

  const todayStr = dateStr();
  const formattedToday = formatDateVN(todayStr);

  return (
    <div className="flex h-full w-full overflow-hidden bg-background">
      {/* 1. Left Sidebar Pane */}
      <WorkspaceSidebar
        currentTab={currentTab}
        onTabChange={(t) => {
          setCurrentTab(t);
          if (t !== "kingdom") setKingdomBuilding(null);
        }}
        collapsed={sidebarCollapsed}
        onToggleCollapsed={() => setSidebarCollapsed(!sidebarCollapsed)}
        onGoHome={onGoHome}
      />

      {/* 2. Middle Work Area Pane */}
      <section className="flex flex-1 min-w-0 flex-col overflow-hidden bg-background/40">
        {/* Top Header Bar */}
        <header className="flex min-h-[61px] flex-wrap items-center justify-between gap-3 border-b border-border/60 bg-card/40 px-5 py-3.5 backdrop-blur-md">
          {(() => {
            const icon = VIEW_TITLES[currentTab]?.icon ?? "☀️";
            const title = VIEW_TITLES[currentTab]?.title ?? "Hôm nay";
            const desc =
              VIEW_TITLES[currentTab]?.desc ??
              (currentTab === "today"
                ? `Học, việc vặt, tập & thiền trong ngày · ${formattedToday}`
                : formattedToday);

            return (
              <div className="flex items-center gap-3">
                {sidebarCollapsed && (
                  <button
                    type="button"
                    onClick={() => setSidebarCollapsed(false)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/80 bg-card/60 text-muted-foreground hover:bg-muted hover:text-foreground transition text-xs shadow-sm"
                    title="Mở rộng thanh bên (▶)"
                    aria-label="Mở rộng thanh bên"
                  >
                    ▶
                  </button>
                )}
                <span className="text-xl">{icon}</span>
                <div>
                  <h1 className="text-base font-bold tracking-tight text-foreground">{title}</h1>
                  <p className="text-xs text-muted-foreground">{desc}</p>
                </div>
              </div>
            );
          })()}

          <div className="flex items-center gap-2">
            {/* Real-time Synced Currency HUD */}
            <div
              className="flex items-center gap-2 rounded-xl border border-border/70 bg-card/60 px-2.5 py-1 text-xs font-semibold backdrop-blur-sm shadow-xs"
              title="Tài sản & Chuỗi học tập"
            >
              <span title="Chuỗi ngày học liên tục" className="flex items-center gap-1">
                🔥 {data.streak.count}
              </span>
              <span className="text-border/80">·</span>
              <span title="Xu mèo" className="flex items-center gap-1 text-amber-500 font-bold">
                😺 {data.game.catCoins}
              </span>
              <span className="text-border/80">·</span>
              <span
                title="Đá thằn lằn"
                className="flex items-center gap-1 text-emerald-500 font-bold"
              >
                🦎 {data.game.lizardGems}
              </span>
              <span className="text-border/80">·</span>
              <span
                title="Lượt quay may mắn"
                className="flex items-center gap-1 text-purple-400 font-bold"
              >
                🎟️ {data.game.spinTickets}
              </span>
            </div>

            {/* Quick Add trigger button */}
            <Button
              size="sm"
              variant="outline"
              className="h-8 gap-1.5 text-xs font-semibold"
              onClick={() => {
                window.dispatchEvent(new CustomEvent("ppr:open-quick-add"));
              }}
            >
              <span>⚡ Thêm nhanh</span>
              <kbd className="rounded border bg-muted px-1 py-0.2 text-[10px] text-muted-foreground">
                Ctrl+Q
              </kbd>
            </Button>

            {/* Toggle Right Inspector Pane */}
            <Button
              size="sm"
              variant="ghost"
              className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
              title={rightPaneOpen ? "Ẩn cột phụ" : "Hiện cột phụ (Pet & Chi tiết)"}
              onClick={() => setRightPaneOpen(!rightPaneOpen)}
            >
              {rightPaneOpen ? "◨" : "◧"}
            </Button>
          </div>
        </header>

        {/* Scrollable Main View Content */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-5">
          {currentTab === "today" && <TodayPanel />}

          {currentTab === "eisenhower" && (
            <EisenhowerMatrixView
              onSelectTask={setSelectedTaskId}
              selectedTaskId={selectedTaskId}
            />
          )}

          {currentTab === "timeline" && (
            <TimelineView onSelectTask={setSelectedTaskId} selectedTaskId={selectedTaskId} />
          )}

          {currentTab === "study_hub" && <StudyHub initialSubTab="tasks" />}
          {currentTab === "grades" && <StudyHub initialSubTab="grades" />}
          {(currentTab === "week" || currentTab === "exams") && (
            <StudyHub initialSubTab="schedule" />
          )}
          {currentTab === "study" && <StudyHub initialSubTab="library" />}
          {currentTab === "study_games" && <StudyHub initialSubTab="games" />}
          {currentTab === "study_maps" && <StudyHub initialSubTab="maps" />}

          {currentTab === "fitness" && <FitnessTab />}
          {currentTab === "meditation" && <MeditationTab />}
          {currentTab === "chores" && <ChoresTab />}

          {currentTab === "kingdom" && kingdomBuilding !== "castle" && (
            <KingdomMap
              open={kingdomBuilding}
              onOpen={setKingdomBuilding}
              onClose={() => setKingdomBuilding(null)}
            />
          )}
          {currentTab === "kingdom" && kingdomBuilding === "castle" && (
            <Button
              size="sm"
              variant="outline"
              className="mb-3 gap-1.5 text-xs font-semibold"
              onClick={() => setKingdomBuilding(null)}
            >
              <span>←</span> Bản đồ Vương quốc
            </Button>
          )}

          {/* Always mounted (hidden off-tab / when the castle isn't open on the
              map) so its Pomodoro keeps running, finishes and answers
              "start Pomodoro" requests from other tabs. */}
          <PetWidget
            hidden={
              !(currentTab === "pet" || (currentTab === "kingdom" && kingdomBuilding === "castle"))
            }
          />
          {currentTab === "shop" && <PetShop />}
          {currentTab === "forge" && <AlchemyForge />}
          {currentTab === "casino" && <Casino />}
          {currentTab === "observatory" && <AstralObservatory />}

          {currentTab === "stats" && (
            <div className="space-y-5">
              <HeatmapCard />
              <div className="grid gap-4 sm:gap-5 grid-cols-1 xl:grid-cols-2">
                <SubjectChartCard />
                <InterruptionChartCard />
              </div>
            </div>
          )}

          {currentTab === "chronicle" && (
            <div className="space-y-5">
              <div className="grid gap-5 grid-cols-1 xl:grid-cols-2">
                <WeeklyReportCard />
                <WeekReviewCard />
              </div>
              <MonthlyReportCard />
              <FocusJournalCard />
              <AdventureNewspaperCard />
            </div>
          )}

          {currentTab === "hall" && (
            <div className="grid gap-5 grid-cols-1 xl:grid-cols-2">
              <HallOfFameCard />
              <div className="space-y-5">
                <ConstellationMap />
                <PetAdventureLogCard />
              </div>
            </div>
          )}

          {currentTab === "friend" && (
            <div className="max-w-3xl">
              <FriendViewCard />
            </div>
          )}

          {currentTab === "settings" && <SettingsPanel section="general" />}
          {currentTab === "data" && <SettingsPanel section="data" />}
        </div>
      </section>

      {/* 3. Right Pane: Task Detail Inspector OR Companion Zen HUD */}
      {rightPaneOpen && (
        <div className="w-80 shrink-0 hidden lg:flex flex-col border-l border-border bg-card/60 backdrop-blur-md overflow-hidden">
          {selectedTaskId ? (
            <TaskDetailInspector taskId={selectedTaskId} onClose={() => setSelectedTaskId(null)} />
          ) : (
            <CompanionZenHud onSelectTask={(id) => setSelectedTaskId(id)} />
          )}
        </div>
      )}
    </div>
  );
}
