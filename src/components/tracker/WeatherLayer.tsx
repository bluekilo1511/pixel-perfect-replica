import { useEffect, useState, type CSSProperties } from "react";
import { useTracker } from "@/lib/tracker/store";
import { dateStr } from "@/lib/tracker/model";
import { weatherOf, type Weather } from "@/lib/tracker/extras";

const toMin = (hm: string) => {
  const [h, m] = hm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

export const WEATHER_CHANGE_EVENT = "tt-weather-change";
export const WEATHER_FX_EVENT = "tt-weather-fx-change";
export const SHOOTING_STARS_EVENT = "tt-shooting-stars";
export const WEATHER_FX_KEY = "tt-weather-fx";

/** How strongly the weather is drawn on top of the app: off, soft (default) or strong. */
export type WeatherFx = "off" | "soft" | "strong";

function readFx(): WeatherFx {
  try {
    const v = localStorage.getItem(WEATHER_FX_KEY);
    return v === "off" || v === "strong" ? v : "soft";
  } catch {
    return "soft";
  }
}

export function setWeatherFx(fx: WeatherFx) {
  try {
    localStorage.setItem(WEATHER_FX_KEY, fx);
  } catch {
    /* storage unavailable */
  }
  window.dispatchEvent(new CustomEvent(WEATHER_FX_EVENT, { detail: { fx } }));
}

export function useWeatherFx(): WeatherFx {
  const [fx, setFx] = useState<WeatherFx>("soft");
  useEffect(() => {
    setFx(readFx());
    const on = () => setFx(readFx());
    window.addEventListener(WEATHER_FX_EVENT, on);
    return () => window.removeEventListener(WEATHER_FX_EVENT, on);
  }, []);
  return fx;
}

export function launchShootingStars(count = 6) {
  window.dispatchEvent(new CustomEvent(SHOOTING_STARS_EVENT, { detail: { count } }));
}

export function useWeather(): Weather {
  const { data } = useTracker();
  const [nowMin, setNowMin] = useState<number | null>(null);
  const [override, setOverride] = useState<string | null>(() => {
    try {
      return localStorage.getItem("tt-weather-override");
    } catch {
      return null;
    }
  });

  useEffect(() => {
    const onWeatherChange = (e: Event) => {
      const custom = e as CustomEvent<{ weather: string }>;
      setOverride(custom.detail?.weather ?? null);
    };
    window.addEventListener(WEATHER_CHANGE_EVENT, onWeatherChange);
    return () => window.removeEventListener(WEATHER_CHANGE_EVENT, onWeatherChange);
  }, []);

  useEffect(() => {
    const tick = () => {
      const n = new Date();
      setNowMin(n.getHours() * 60 + n.getMinutes());
    };
    tick();
    const iv = setInterval(tick, 60000);
    return () => clearInterval(iv);
  }, []);

  if (override && override !== "auto") {
    if (["sunny", "rainy", "snowy", "foggy"].includes(override)) {
      return override as Weather;
    }
  }

  const today = dateStr();
  const todayDone = data.tasks.filter((t) => t.date === today && t.completed).length;
  const overdue =
    nowMin === null
      ? 0
      : data.tasks.filter((t) => {
          if (t.completed) return false;
          if (t.date < today && !t.pinned) return true;
          const end = t.timeRange?.split(" - ")[1];
          return t.date === today && !!end && toMin(end) < nowMin;
        }).length;

  return weatherOf({
    todayDone,
    pomodorosToday: data.dailyStats[today]?.pomodoros ?? 0,
    overdue,
    pet: data.petState,
  });
}

export const WEATHER_LABEL: Record<Weather, string> = {
  sunny: "☀️ Nắng đẹp",
  rainy: "🌧️ Mưa buồn",
  snowy: "❄️ Tuyết rơi",
  foggy: "🌫️ Sương mờ",
};

export function WeatherLayer() {
  const w = useWeather();
  return (
    <div className={`weather weather-${w}`} aria-hidden>
      <div className="aurora" />
      {w === "sunny" && (
        <>
          <div className="sun-glow" />
          <div className="stars" />
        </>
      )}
      {w === "rainy" && (
        <>
          <div className="rain rain-a" />
          <div className="rain rain-b" />
        </>
      )}
      {w === "snowy" && (
        <>
          <div className="snow snow-a" />
          <div className="snow snow-b" />
        </>
      )}
      {w === "foggy" && (
        <>
          <div className="fog fog-a" />
          <div className="fog fog-b" />
        </>
      )}
    </div>
  );
}

type Star = { id: number; top: number; left: number; delay: number; len: number };

/** Weather drawn above the app (click-through), since the cards cover the sky behind them. */
export function WeatherOverlay() {
  const w = useWeather();
  const fx = useWeatherFx();
  const [stars, setStars] = useState<Star[]>([]);

  useEffect(() => {
    let seq = 0;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const onStars = (e: Event) => {
      const count = Math.min(
        12,
        Math.max(1, (e as CustomEvent<{ count?: number }>).detail?.count ?? 6),
      );
      const batch: Star[] = Array.from({ length: count }, () => ({
        id: ++seq,
        top: Math.random() * 45,
        left: 25 + Math.random() * 75,
        delay: Math.random() * 1.6,
        len: 90 + Math.random() * 110,
      }));
      setStars((prev) => [...prev, ...batch]);
      const ids = new Set(batch.map((b) => b.id));
      timers.push(setTimeout(() => setStars((prev) => prev.filter((x) => !ids.has(x.id))), 3600));
    };
    window.addEventListener(SHOOTING_STARS_EVENT, onStars);
    return () => {
      window.removeEventListener(SHOOTING_STARS_EVENT, onStars);
      timers.forEach(clearTimeout);
    };
  }, []);

  return (
    <div className={`weather-fx weather-fx-${fx}`} aria-hidden>
      {fx !== "off" && w === "sunny" && <div className="sun-glow" />}
      {fx !== "off" && w === "rainy" && (
        <>
          <div className="rain rain-a" />
          <div className="rain rain-b" />
        </>
      )}
      {fx !== "off" && w === "snowy" && (
        <>
          <div className="snow snow-a" />
          <div className="snow snow-b" />
        </>
      )}
      {fx !== "off" && w === "foggy" && (
        <>
          <div className="fog fog-a" />
          <div className="fog fog-b" />
        </>
      )}
      {stars.map((st) => (
        <span
          key={st.id}
          className="shooting-star"
          style={
            {
              top: `${st.top}%`,
              left: `${st.left}%`,
              animationDelay: `${st.delay}s`,
              "--len": `${st.len}px`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
