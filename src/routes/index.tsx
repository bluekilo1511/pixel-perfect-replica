import { BreakBanner } from "@/components/tracker/BreakBanner";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { TrackerProvider, useTracker } from "@/lib/tracker/store";
import { TodayPanel } from "@/components/tracker/TodayPanel";
import { WeeklyReportCard } from "@/components/tracker/WeeklyReport";
import { HeatmapCard } from "@/components/tracker/HeatmapCard";
import { SubjectChartCard } from "@/components/tracker/SubjectChartCard";
import { InterruptionChartCard } from "@/components/tracker/InterruptionChartCard";
import { GradeBookCard } from "@/components/tracker/GradeBookCard";
import { FocusJournalCard } from "@/components/tracker/FocusJournal";
import { MonthlyReportCard } from "@/components/tracker/MonthlyReport";
import { FriendViewCard } from "@/components/tracker/FriendView";
import { Timetable } from "@/components/tracker/Timetable";
import { PersonalScheduleCard } from "@/components/tracker/PersonalScheduleCard";
import { PetShop } from "@/components/tracker/PetShop";
import { Chronicle } from "@/components/tracker/Chronicle";
import { WeatherLayer, WeatherOverlay } from "@/components/tracker/WeatherLayer";
import { LevelUpOverlay, Welcome } from "@/components/tracker/Overlays";
import { EvolutionFx } from "@/components/tracker/EvolutionFx";
import { KeyboardShortcuts } from "@/components/tracker/KeyboardShortcuts";
import { CommandPalette } from "@/components/tracker/CommandPalette";
import { TabsContent } from "@/components/ui/tabs";
import { HomeHub } from "@/components/home-hub/HomeHub";
import { WorkspaceLayout } from "@/components/tracker/WorkspaceLayout";
import { ConstellationTabs } from "@/components/tracker/ConstellationTabs";
import { BackupReminder } from "@/components/tracker/BackupReminder";
import { QuickAdd } from "@/components/tracker/QuickAdd";
import { TaskReminders } from "@/components/tracker/TaskReminders";
import { SkyExperience } from "@/components/tracker/SkyExperience";
import { Toaster } from "@/components/ui/sonner";
import { OnboardingTour } from "@/components/tracker/OnboardingTour";
import { ScrollTop } from "@/components/tracker/ScrollTop";
import { TabTitleHud } from "@/components/tracker/TabTitleHud";
import { Flashbang } from "@/components/tracker/Flashbang";
import { OriginOverlay } from "@/components/tracker/OriginOverlay";
import { TimerFullscreen } from "@/components/tracker/TimerFullscreen";
import { SettingsPanel } from "@/components/tracker/SettingsPanel";
import { StudyTab } from "@/components/tracker/StudyTab";
import { skyBand } from "@/lib/tracker/skyTime";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Task Tracker Pro — Thời khóa biểu & nhiệm vụ offline" },
      {
        name: "description",
        content:
          "Quản lý nhiệm vụ, thời khóa biểu tuần từ Chủ Nhật, phiên học, uống nước và level XP — chạy offline, lưu vào file của bạn.",
      },
      { property: "og:title", content: "Task Tracker Pro" },
      {
        property: "og:description",
        content: "Thời khóa biểu tuần, phiên học, XP và vòng quay — 100% offline.",
      },
      { property: "og:type", content: "website" },
      { property: "og:image", content: "/og.png" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      {
        property: "og:image:alt",
        content: "Task Tracker Pro — pixel-art study room with black cat and whale",
      },
      { name: "twitter:image", content: "/og.png" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function App() {
  return (
    <SkyExperience>
      <WeatherLayer />
      <AppInner />
    </SkyExperience>
  );
}

function AppInner() {
  const { ready, data } = useTracker();
  const [band, setBand] = useState(() => skyBand(new Date().getHours()));
  useEffect(() => {
    const t = setInterval(() => setBand(skyBand(new Date().getHours())), 60_000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    const mode = data.settings.themeMode;
    const light = mode === "light" || (mode === "auto" && band === "day");
    document.documentElement.dataset["theme"] = light ? "light" : "dark";
    document.documentElement.classList.toggle("dark", !light);

    document.documentElement.classList.remove("theme-dragon");
    document.documentElement.classList.toggle("fx-lite", data.settings.batterySaver === true);
  }, [data.settings.themeMode, data.settings.batterySaver, band]);
  if (!ready) return <Welcome />;
  return <AppShell />;
}

/**
 * Opens on the Home Hub. The workspace stays mounted underneath (hidden) so timers,
 * the pet Pomodoro and shortcut listeners keep running while the hub is shown.
 */
function AppShell() {
  // Opens straight into the workspace (Today tab = daily tasks). The Home Hub
  // stays reachable via the workspace's back/home button — no landing screen.
  const [view, setView] = useState<"hub" | "workspace">("workspace");
  useEffect(() => {
    // Shortcuts (Ctrl+K, 1–7) and "open task" events jump into the workspace.
    const toWorkspace = () => setView("workspace");
    window.addEventListener("ppr:goto-tab", toWorkspace);
    window.addEventListener("ppr:select-task", toWorkspace);
    return () => {
      window.removeEventListener("ppr:goto-tab", toWorkspace);
      window.removeEventListener("ppr:select-task", toWorkspace);
    };
  }, []);
  return (
    <main className="flex h-screen w-screen flex-col overflow-hidden p-0 m-0 bg-background text-foreground">
      <BackupReminder />
      <QuickAdd />
      <TaskReminders />
      <div className={view === "hub" ? "min-h-0 w-full flex-1" : "hidden"}>
        <HomeHub onOpenWorkspace={() => setView("workspace")} />
      </div>
      <div className={view === "workspace" ? "contents" : "hidden"}>
        <WorkspaceLayout onGoHome={() => setView("hub")} />
      </div>
      <LevelUpOverlay />
      <TimerFullscreen />
      <BreakBanner />
      <EvolutionFx />
      <KeyboardShortcuts />
      <CommandPalette />
      <Flashbang />
      <TabTitleHud />
      <OriginOverlay />
      <WeatherOverlay />
    </main>
  );
}

const STATS_SECTIONS = [
  { key: "overview", label: "📊 Tổng quan" },
  { key: "study", label: "📚 Học tập" },
  { key: "journal", label: "🕘 Nhật ký" },
] as const;
type StatsSectionKey = (typeof STATS_SECTIONS)[number]["key"];
function readStatsSection(): StatsSectionKey {
  try {
    const v = localStorage.getItem("ppr.statsSection");
    if (v && STATS_SECTIONS.some((s) => s.key === v)) return v as StatsSectionKey;
  } catch {
    /* storage unavailable */
  }
  return "overview";
}
function StatsPanel() {
  const [section, setSection] = useState<StatsSectionKey>(readStatsSection);
  const pick = (key: StatsSectionKey) => {
    setSection(key);
    try {
      localStorage.setItem("ppr.statsSection", key);
    } catch {
      /* storage unavailable */
    }
  };
  return (
    <div className="space-y-4">
      <div
        className="flex gap-2 overflow-x-auto pb-1"
        role="tablist"
        aria-label="Thống kê các nhóm"
      >
        {STATS_SECTIONS.map((s) => (
          <button
            key={s.key}
            type="button"
            role="tab"
            aria-selected={section === s.key}
            onClick={() => pick(s.key)}
            className={
              section === s.key
                ? "shrink-0 rounded-full px-4 py-2 text-sm font-semibold bg-primary text-primary-foreground shadow"
                : "shrink-0 rounded-full px-4 py-2 text-sm font-medium bg-secondary/60 text-foreground/75 hover:bg-secondary hover:text-foreground"
            }
          >
            {s.label}
          </button>
        ))}
      </div>
      {section === "overview" && (
        <div className="grid gap-4 sm:gap-5 lg:grid-cols-2">
          <HeatmapCard />
          <InterruptionChartCard />
          <MonthlyReportCard />
        </div>
      )}
      {section === "study" && (
        <div className="grid gap-4 sm:gap-5 lg:grid-cols-2">
          <GradeBookCard />
          <SubjectChartCard />
        </div>
      )}
      {section === "journal" && (
        <div className="grid gap-4 sm:gap-5 lg:grid-cols-2">
          <FocusJournalCard />
          <FriendViewCard />
        </div>
      )}
    </div>
  );
}

function Index() {
  return (
    <TrackerProvider>
      <App />
      <Toaster position="top-center" expand visibleToasts={5} gap={10} />
    </TrackerProvider>
  );
}
