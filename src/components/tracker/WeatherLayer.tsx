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

const rand = (a: number, b: number) => a + Math.random() * (b - a);

type Drop = { left: number; len: number; dur: number; delay: number; op: number };

/** Sparse, thin falling drops instead of full-screen streaks, so the app stays readable. */
function RainDrops({ strong }: { strong: boolean }) {
  const [drops, setDrops] = useState<Drop[]>([]);
  useEffect(() => {
    const n = strong ? 70 : 38;
    setDrops(
      Array.from({ length: n }, () => ({
        left: rand(-5, 105),
        len: rand(10, 22),
        dur: rand(0.55, 0.95),
        delay: -rand(0, 2),
        op: rand(0.25, 0.6),
      })),
    );
  }, [strong]);
  return (
    <div className="raindrops">
      {drops.map((d, i) => (
        <span
          key={i}
          className="raindrop"
          style={
            {
              left: `${d.left}%`,
              height: `${d.len}px`,
              opacity: d.op,
              animationDuration: `${d.dur}s`,
              animationDelay: `${d.delay}s`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

type Flake = {
  left: number;
  size: number;
  dur: number;
  delay: number;
  sway: number;
  swayDur: number;
  swayDelay: number;
  spin: number;
  op: number;
  blur: number;
  glyph: string | null;
};

const FLAKE_GLYPHS = ["❄", "❅", "❆"];

/** Layered snow: tiny blurred far flakes, soft dots, and a few crystal flakes that spin and sway. */
function SnowFlakes({ strong }: { strong: boolean }) {
  const [flakes, setFlakes] = useState<Flake[]>([]);
  useEffect(() => {
    const n = strong ? 90 : 55;
    setFlakes(
      Array.from({ length: n }, () => {
        const depth = Math.random(); // 0 = far, 1 = near
        const crystal = depth > 0.72;
        const size = crystal ? rand(11, 20) : 2 + depth * 5;
        return {
          left: rand(-5, 105),
          size,
          dur: crystal ? rand(9, 14) : 16 - depth * 7 + rand(-1.5, 1.5),
          delay: -rand(0, 16),
          sway: rand(10, 40) * (crystal ? 1.4 : 1),
          swayDur: rand(2.5, 5.5),
          swayDelay: -rand(0, 5),
          spin: rand(120, 360) * (Math.random() < 0.5 ? -1 : 1),
          op: crystal ? rand(0.7, 0.95) : 0.35 + depth * 0.55,
          blur: depth < 0.3 ? 1.2 : depth < 0.55 ? 0.5 : 0,
          glyph: crystal
            ? (FLAKE_GLYPHS[Math.floor(Math.random() * FLAKE_GLYPHS.length)] ?? "❄")
            : null,
        };
      }),
    );
  }, [strong]);
  return (
    <div className="snowflakes">
      {flakes.map((f, i) => (
        <span
          key={i}
          className="snowflake-fall"
          style={
            {
              left: `${f.left}%`,
              animationDuration: `${f.dur}s`,
              animationDelay: `${f.delay}s`,
            } as CSSProperties
          }
        >
          <span
            className="snowflake-sway"
            style={
              {
                "--sway": `${f.sway}px`,
                animationDuration: `${f.swayDur}s`,
                animationDelay: `${f.swayDelay}s`,
              } as CSSProperties
            }
          >
            {f.glyph ? (
              <span
                className="snowflake-crystal"
                style={
                  {
                    fontSize: `${f.size}px`,
                    opacity: f.op,
                    "--spin": `${f.spin}deg`,
                    animationDuration: `${f.dur * 0.8}s`,
                  } as CSSProperties
                }
              >
                {f.glyph}
              </span>
            ) : (
              <span
                className="snowflake-dot"
                style={{
                  width: `${f.size}px`,
                  height: `${f.size}px`,
                  opacity: f.op,
                  filter: f.blur ? `blur(${f.blur}px)` : undefined,
                }}
              />
            )}
          </span>
        </span>
      ))}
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
      {fx !== "off" && w === "rainy" && <RainDrops strong={fx === "strong"} />}
      {fx !== "off" && w === "snowy" && <SnowFlakes strong={fx === "strong"} />}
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
