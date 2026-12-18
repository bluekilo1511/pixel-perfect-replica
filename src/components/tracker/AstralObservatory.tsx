import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  WEATHER_CHANGE_EVENT,
  WEATHER_LABEL,
  launchShootingStars,
  setWeatherFx,
  useWeatherFx,
  type WeatherFx,
} from "./WeatherLayer";
import { type Weather, weatherEffect, weatherFromData } from "@/lib/tracker/extras";
import { EVENT_META, fishingDayFor, WEATHER_META } from "@/lib/tracker/fishing";
import { dateStr } from "@/lib/tracker/model";
import { useTracker } from "@/lib/tracker/store";
import { pauseAmbient, playAmbient, type AmbientKind } from "@/lib/tracker/ambient";
import { Button } from "@/components/ui/button";
import {
  Eye,
  Sun,
  CloudRain,
  Snowflake,
  CloudFog,
  Sparkles,
  RefreshCw,
  Headphones,
} from "lucide-react";

type WeatherMode = "auto" | Weather;

const SOUND_FOR: Record<Weather, { kind: AmbientKind; label: string }> = {
  rainy: { kind: "rain", label: "tiếng mưa" },
  snowy: { kind: "campfire", label: "lửa trại ấm" },
  foggy: { kind: "night", label: "đêm tĩnh lặng" },
  sunny: { kind: "ocean", label: "sóng biển" },
};

const FX_OPTIONS: { id: WeatherFx; label: string }[] = [
  { id: "off", label: "Tắt" },
  { id: "soft", label: "Nhẹ" },
  { id: "strong", label: "Rõ" },
];

const MODES: { id: WeatherMode; label: string; desc: string; icon: typeof Sun; color: string }[] = [
  {
    id: "auto",
    label: "Tự động (Theo Task & Pet)",
    desc: "Thời tiết biến đổi theo tiến độ hoàn thành nhiệm vụ và tâm trạng của thú cưng.",
    icon: RefreshCw,
    color:
      "from-indigo-100/90 to-purple-100/90 dark:from-indigo-500/20 dark:to-purple-500/20 text-indigo-900 dark:text-indigo-300 border-indigo-400/50",
  },
  {
    id: "sunny",
    label: "Ánh Sao Rực Rỡ",
    desc: "Tia nắng ấm áp và bầu trời sao lấp lánh tiếp thêm năng lượng tích cực.",
    icon: Sun,
    color:
      "from-amber-100/90 to-yellow-100/90 dark:from-amber-500/20 dark:to-yellow-500/20 text-amber-900 dark:text-amber-300 border-amber-400/50",
  },
  {
    id: "rainy",
    label: "Mưa Tinh Vân Âm Trầm",
    desc: "Tiếng mưa rơi nhẹ nhàng trên bầu không khí tĩnh mịch giúp đi sâu vào dòng chảy tập trung.",
    icon: CloudRain,
    color:
      "from-blue-100/90 to-sky-100/90 dark:from-blue-500/20 dark:to-sky-500/20 text-sky-900 dark:text-sky-300 border-sky-400/50",
  },
  {
    id: "snowy",
    label: "Bão Tuyết Tinh Thể",
    desc: "Những bông tuyết băng giá trôi êm đềm, làm dịu đi mọi áp lực và lo âu.",
    icon: Snowflake,
    color:
      "from-cyan-100/90 to-teal-100/90 dark:from-cyan-500/20 dark:to-teal-500/20 text-teal-900 dark:text-cyan-200 border-cyan-400/50",
  },
  {
    id: "foggy",
    label: "Sương Mù Huyền Bí",
    desc: "Làn sương hư ảo che phủ mọi xao nhãng ngoài tầm mắt, chỉ còn lại bạn và mục tiêu.",
    icon: CloudFog,
    color:
      "from-slate-200/90 to-gray-200/90 dark:from-slate-500/20 dark:to-gray-500/20 text-slate-900 dark:text-slate-300 border-slate-400/50",
  },
];

export function AstralObservatory() {
  const { data } = useTracker();
  const fx = useWeatherFx();
  const [soundOn, setSoundOn] = useState(false);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const iv = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(iv);
  }, []);
  useEffect(
    () => () => {
      if (soundOn) void pauseAmbient();
    },
    [soundOn],
  );

  // The real weather comes from today's progress; manual modes only change the visuals.
  const real = weatherFromData(data, now);
  const effect = weatherEffect(real);
  const today = dateStr(now);
  const todayDone = data.tasks.filter((t) => t.date === today && t.completed).length;
  const pomodoros = data.dailyStats[today]?.pomodoros ?? 0;
  const pet = data.petState;
  const reason =
    real === "sunny"
      ? `Bạn đã xong ${todayDone} việc${pomodoros > 0 ? ` và ${pomodoros} phiên tập trung` : ""} hôm nay.`
      : real === "rainy"
        ? `Thú cưng đang ${pet.hunger < 40 ? `đói (${Math.round(pet.hunger)}%)` : `buồn (${Math.round(pet.happiness)}%)`}.`
        : real === "snowy"
          ? "Đang có việc trễ hạn."
          : "Hôm nay chưa có gì đặc biệt.";
  const tip =
    real === "sunny"
      ? "Giữ phong độ nhé!"
      : "Xong hơn 3 việc hoặc 1 phiên tập trung để trời nắng (+5% XP).";

  const [currentMode, setCurrentMode] = useState<WeatherMode>(() => {
    try {
      const saved = localStorage.getItem("tt-weather-override");
      return (saved as WeatherMode) || "auto";
    } catch {
      return "auto";
    }
  });

  const handleSelectMode = (mode: WeatherMode) => {
    setCurrentMode(mode);
    try {
      if (mode === "auto") {
        localStorage.removeItem("tt-weather-override");
      } else {
        localStorage.setItem("tt-weather-override", mode);
      }
      window.dispatchEvent(new CustomEvent(WEATHER_CHANGE_EVENT, { detail: { weather: mode } }));
    } catch {
      /* ignore */
    }

    if (mode === "auto") {
      toast.success("🌀 Đã đưa thời tiết về chế độ nhịp sinh học tự động");
    } else {
      toast.success(`🌌 Đài Thiên Văn chuyển thời tiết: ${WEATHER_LABEL[mode]}`);
    }
  };

  const shown: Weather = currentMode === "auto" ? real : currentMode;

  // Dự báo thời tiết câu cá ngày mai — đặc quyền của Đài Thiên Văn.
  const tomorrow = fishingDayFor(dateStr(new Date(now.getTime() + 86_400_000)));

  const handleSpawnStars = () => {
    launchShootingStars(7);
    toast("✨ Một đàn sao băng vừa lướt qua — ước một điều đi!", { id: "shooting-stars" });
  };

  const toggleSound = () => {
    if (soundOn) {
      void pauseAmbient();
      setSoundOn(false);
      return;
    }
    void playAmbient(SOUND_FOR[shown].kind, data.settings.ambient.volume || 0.4);
    setSoundOn(true);
  };

  return (
    <section className="relative overflow-hidden astral-observatory-shell rounded-3xl border border-indigo-500/30 bg-gradient-to-b from-indigo-50/90 via-sky-50/50 to-indigo-100/30 dark:from-[#0b0c22] dark:via-[#070817] dark:to-[#04040d] p-6 text-foreground dark:text-white shadow-2xl transition-colors">
      {/* Glow Effects */}
      <div
        aria-hidden
        className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-indigo-500/10 dark:bg-indigo-600/15 blur-3xl"
      />

      <div className="relative z-10">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-indigo-500/20 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-indigo-400/40 bg-indigo-100/80 dark:bg-indigo-950/60 shadow-[0_0_20px_rgba(99,102,241,0.25)]">
              <Eye className="h-6 w-6 text-indigo-700 dark:text-indigo-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold tracking-tight text-foreground dark:text-white">
                  Đài Thiên Văn Tinh Tú (Astral Observatory)
                </h2>
                <span className="rounded-full border border-indigo-400/30 bg-indigo-500/15 dark:bg-indigo-500/20 px-2 py-0.5 text-[11px] font-semibold text-indigo-900 dark:text-indigo-200">
                  Dynamic Weather
                </span>
              </div>
              <p className="text-xs text-indigo-950/75 dark:text-indigo-200/60">
                Điều chỉnh khí hậu và hiệu ứng môi trường vũ trụ để tối ưu hoá sự tập trung của bạn.
              </p>
            </div>
          </div>

          <Button
            size="sm"
            onClick={handleSpawnStars}
            className="rounded-full border border-indigo-300/80 dark:border-indigo-400/40 bg-indigo-100 dark:bg-indigo-600/40 px-4 text-xs font-semibold text-indigo-950 dark:text-indigo-200 hover:bg-indigo-600 hover:text-white shadow-sm"
          >
            <Sparkles className="mr-1.5 h-3.5 w-3.5" />
            Thả sao băng
          </Button>
        </div>

        {/* Real weather + buff */}
        <div className="mt-5 grid gap-3 md:grid-cols-[1.4fr_1fr]">
          <div className="rounded-2xl border border-indigo-900/10 dark:border-white/10 bg-white/85 dark:bg-white/5 p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-indigo-900/70 dark:text-indigo-200/70">
              Thời tiết thật hôm nay
            </div>
            <div className="mt-1 text-lg font-bold">{WEATHER_LABEL[real]}</div>
            <p className="mt-1 text-sm">{effect.label}</p>
            <p className="mt-2 text-xs text-muted-foreground dark:text-white/70">
              {reason} {tip}
            </p>
            {currentMode !== "auto" && currentMode !== real && (
              <p className="mt-2 rounded-lg bg-amber-100 px-2 py-1 text-xs text-amber-900 dark:bg-amber-500/15 dark:text-amber-200">
                Đang xem thử {WEATHER_LABEL[currentMode]} — chỉ đổi hình ảnh, buff vẫn theo thời
                tiết thật.
              </p>
            )}
          </div>
          <div className="flex flex-col gap-3 rounded-2xl border border-indigo-900/10 dark:border-white/10 bg-white/85 dark:bg-white/5 p-4">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-indigo-900/70 dark:text-indigo-200/70">
                Hiệu ứng trên màn hình
              </div>
              <div
                className="mt-2 inline-flex rounded-full border border-indigo-900/10 dark:border-white/10 p-0.5"
                role="radiogroup"
                aria-label="Độ rõ hiệu ứng thời tiết"
              >
                {FX_OPTIONS.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    role="radio"
                    aria-checked={fx === o.id}
                    onClick={() => setWeatherFx(o.id)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                      fx === o.id
                        ? "bg-indigo-600 text-white"
                        : "text-foreground/80 hover:bg-indigo-100 dark:hover:bg-white/10"
                    }`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={toggleSound}
              className="justify-start rounded-full text-xs"
            >
              <Headphones className="mr-1.5 h-3.5 w-3.5" />
              {soundOn ? "Tắt âm thanh" : `Nghe ${SOUND_FOR[shown].label}`}
            </Button>
          </div>
        </div>

        {/* Dự báo câu cá ngày mai */}
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl border border-indigo-400/25 bg-indigo-500/10 px-4 py-2.5 text-xs">
          <span className="font-bold text-indigo-900 dark:text-indigo-200">
            🔭 Dự báo Bến Cá ngày mai:
          </span>
          <span className="font-semibold">
            {WEATHER_META[tomorrow.weather].emoji} {WEATHER_META[tomorrow.weather].name}
          </span>
          <span className="text-muted-foreground dark:text-white/60">
            {WEATHER_META[tomorrow.weather].desc}
          </span>
          {tomorrow.event && (
            <span className="animate-pulse rounded-full border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 font-bold text-amber-700 dark:text-amber-300">
              {EVENT_META[tomorrow.event].emoji} {EVENT_META[tomorrow.event].name} ngày mai!
            </span>
          )}
        </div>

        {/* Weather Modes Grid */}
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {MODES.map((m) => {
            const Icon = m.icon;
            const active = currentMode === m.id;

            return (
              <button
                key={m.id}
                type="button"
                onClick={() => handleSelectMode(m.id)}
                className={`group relative flex flex-col justify-between rounded-2xl border p-4 text-left transition-all ${
                  active
                    ? `bg-gradient-to-br ${m.color} border-indigo-500 shadow-md`
                    : "border-indigo-900/10 dark:border-white/10 bg-white/80 dark:bg-white/5 hover:border-indigo-300 dark:hover:border-white/20 hover:bg-white dark:hover:bg-white/10 shadow-sm"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-indigo-900/10 dark:border-white/10 bg-indigo-50/80 dark:bg-black/30">
                      <Icon className="h-5 w-5 text-indigo-700 dark:text-white" />
                    </span>
                    {active && (
                      <span className="rounded-full bg-indigo-600 text-white dark:bg-indigo-500/30 dark:border dark:border-indigo-400/40 px-2 py-0.5 text-[10px] font-bold dark:text-indigo-200">
                        Đang kích hoạt
                      </span>
                    )}
                  </div>
                  <h4 className="mt-3 font-bold text-sm text-foreground dark:text-white">
                    {m.label}
                  </h4>
                  <p className="mt-1 text-xs text-muted-foreground dark:text-white/70 leading-relaxed font-normal">
                    {m.desc}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
