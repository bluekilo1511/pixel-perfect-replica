import { useEffect, useState } from "react";
import { useTracker } from "@/lib/tracker/store";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";

const TAB_ORDER = [
  "today",
  "timeline",
  "eisenhower",
  "study_hub",
  "grades",
  "week",
  "study",
  "study_games",
  "study_maps",
  "fitness",
  "meditation",
  "chores",
  "pet",
  "shop",
  "market",
  "forge",
  "casino",
  "observatory",
  "stats",
  "chronicle",
  "hall",
  "friend",
  "settings",
  "data",
] as const;

const TAB_LABEL: Record<(typeof TAB_ORDER)[number], { name: string; emoji: string }> = {
  today: { name: "Tổng quan hôm nay", emoji: "☀️" },
  timeline: { name: "Timeline 24h", emoji: "⏳" },
  eisenhower: { name: "Ma trận Eisenhower", emoji: "🧭" },
  study_hub: { name: "Học tập · Nhiệm vụ & Bấm giờ", emoji: "📝" },
  grades: { name: "Sổ điểm & Môn", emoji: "📊" },
  week: { name: "Thời khóa biểu & Thi", emoji: "📅" },
  study: { name: "Flashcard & Ôn tập", emoji: "🃏" },
  study_games: { name: "Trò chơi ôn bài", emoji: "🎮" },
  study_maps: { name: "Sơ đồ tư duy", emoji: "🧠" },
  fitness: { name: "Tập thể dục", emoji: "💪" },
  meditation: { name: "Thiền & Tĩnh tâm", emoji: "🧘" },
  chores: { name: "Việc vặt", emoji: "🧹" },
  pet: { name: "Pet & Phòng", emoji: "🐱" },
  shop: { name: "Cửa hàng & Tủ đồ", emoji: "🛒" },
  market: { name: "Chợ Hư Không", emoji: "🌌" },
  forge: { name: "Lò Giả Kim", emoji: "⚗️" },
  casino: { name: "Sòng bạc", emoji: "🎰" },
  observatory: { name: "Đài Thiên Văn", emoji: "🔭" },
  stats: { name: "Thống kê & Giờ vàng", emoji: "📈" },
  chronicle: { name: "Báo cáo tuần & tháng", emoji: "📰" },
  hall: { name: "Kỷ yếu & Bản đồ sao", emoji: "🏛️" },
  friend: { name: "Tiến trình bạn bè", emoji: "👥" },
  settings: { name: "Cài đặt chung", emoji: "⚙️" },
  data: { name: "Dữ liệu & Sao lưu", emoji: "💾" },
};

const gotoTab = (value: string) =>
  window.dispatchEvent(new CustomEvent("ppr:goto-tab", { detail: value }));

/** Ctrl+K / ⌘K command palette: jump to any tab or run quick actions. */
export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const { data, startTimer } = useTracker();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === "k" || e.key === "K")) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const run = (fn: () => void) => {
    setOpen(false);
    fn();
  };

  const addTask = () => {
    gotoTab("today");
    setTimeout(() => {
      const input = document.querySelector<HTMLInputElement>("input[data-task-input]");
      input?.scrollIntoView({ block: "center", behavior: "smooth" });
      input?.focus();
    }, 120);
  };

  const startSession = () => {
    const resume = data.tasks.find((t) => !t.completed && t.remainingSeconds > 0);
    const next =
      resume ?? data.tasks.find((t) => !t.completed && t.minutes > 0 && !t.rewardClaimed);
    if (next) startTimer(next.id);
  };

  return (
    <CommandDialog open={open} onOpenChange={setOpen}>
      <CommandInput placeholder="Gõ lệnh hoặc tìm trang… (Ctrl+K)" />
      <CommandList>
        <CommandEmpty>Không tìm thấy lệnh nào.</CommandEmpty>
        <CommandGroup heading="Đi tới">
          {TAB_ORDER.map((t) => (
            <CommandItem key={t} onSelect={() => run(() => gotoTab(t))}>
              <span aria-hidden>{TAB_LABEL[t].emoji}</span>
              {TAB_LABEL[t].name}
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandGroup heading="Hành động">
          <CommandItem
            onSelect={() => run(() => window.dispatchEvent(new CustomEvent("ppr:open-quick-add")))}
          >
            <span aria-hidden>⚡</span> Thêm nhanh nhiệm vụ (Cú pháp tự nhiên)
          </CommandItem>
          <CommandItem onSelect={() => run(addTask)}>
            <span aria-hidden>➕</span> Thêm nhiệm vụ vào danh sách Hôm nay
          </CommandItem>
          <CommandItem onSelect={() => run(startSession)}>
            <span aria-hidden>▶️</span> Bắt đầu phiên tập trung tiếp theo
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
