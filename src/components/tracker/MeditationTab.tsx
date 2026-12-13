import React, { useState, useEffect, useRef } from "react";
import { useTracker } from "@/lib/tracker/store";
import {
  MEDITATION_PRESETS,
  calculateMeditationStats,
  type MeditationTechnique,
} from "@/lib/tracker/meditation";
import { logMeditation, deleteMeditation, dateStr } from "@/lib/tracker/model";
import {
  Heart,
  Sparkles,
  Volume2,
  VolumeX,
  Play,
  Square,
  Clock,
  Trash2,
  Smile,
  Compass,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";

const SESSION_KEY = "ppr:meditation-session";
interface SavedSession {
  technique: MeditationTechnique;
  minutes: number;
  endsAt: number | null;
  remaining: number;
  reflect?: boolean;
  finishedMin?: number;
}
function loadSession(): SavedSession | null {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(SESSION_KEY) : null;
    if (!raw) return null;
    const v = JSON.parse(raw) as SavedSession;
    if (typeof v?.minutes !== "number" || v.minutes <= 0) return null;
    // Phiên quá cũ (hơn 12 tiếng) thì bỏ.
    if (v.endsAt && Date.now() - v.endsAt > 12 * 3600_000) return null;
    return v;
  } catch {
    return null;
  }
}
function saveSession(v: SavedSession) {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(v));
  } catch {
    /* ignore */
  }
}
function clearSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore */
  }
}

export const MeditationTab: React.FC = () => {
  const { data, update } = useTracker();
  const meditations = data.meditations ?? [];
  const stats = calculateMeditationStats(meditations);

  // Phiên thiền được lưu vào localStorage theo mốc thời gian kết thúc, nên
  // chuyển tab / bấm nhầm chỗ khác / reload đều không làm mất phiên.
  const saved = useRef(loadSession()).current;
  const [technique, setTechnique] = useState<MeditationTechnique>(
    saved?.technique ?? "box_breathing",
  );
  const [selectedMinutes, setSelectedMinutes] = useState(saved?.minutes ?? 5);
  const [endsAt, setEndsAt] = useState<number | null>(
    saved?.endsAt && saved.endsAt > Date.now() ? saved.endsAt : null,
  );
  const isActive = endsAt !== null;
  const [secondsRemaining, setSecondsRemaining] = useState(() => {
    if (!saved) return 5 * 60;
    if (saved.endsAt) return Math.max(0, Math.ceil((saved.endsAt - Date.now()) / 1000));
    return saved.remaining;
  });
  const [breathPhase, setBreathPhase] = useState<"inhale" | "hold1" | "exhale" | "hold2">("inhale");
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Reflection form modal/card
  const finishedWhileAway = !!saved?.endsAt && saved.endsAt <= Date.now();
  const [showReflection, setShowReflection] = useState(!!saved?.reflect || finishedWhileAway);
  const [reflectionText, setReflectionText] = useState("");
  const [selectedMood, setSelectedMood] = useState<number>(3);
  const [lastFinishedMin, setLastFinishedMin] = useState(
    saved?.finishedMin ?? (finishedWhileAway ? saved!.minutes : 5),
  );

  // Paused = có thời gian còn lại nhưng chưa chạy và chưa xong.
  const isPaused =
    !isActive && !showReflection && secondsRemaining > 0 && secondsRemaining < selectedMinutes * 60;

  useEffect(() => {
    if (showReflection) {
      saveSession({
        technique,
        minutes: selectedMinutes,
        endsAt: null,
        remaining: 0,
        reflect: true,
        finishedMin: lastFinishedMin,
      });
    } else if (isActive || isPaused) {
      saveSession({ technique, minutes: selectedMinutes, endsAt, remaining: secondsRemaining });
    } else {
      clearSession();
    }
    // secondsRemaining is only needed for the paused snapshot
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [technique, selectedMinutes, endsAt, showReflection, lastFinishedMin, isPaused]);

  const audioCtxRef = useRef<AudioContext | null>(null);

  // Play peaceful meditation bowl chime via Web Audio API
  const playBowlChime = () => {
    if (!soundEnabled) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") {
        ctx.resume();
      }

      const now = ctx.currentTime;
      // Fundamental frequencies for a Tibetan singing bowl chime (rich harmonics)
      const freqs = [396, 528, 852];
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now);

        const volume = 0.2 / (idx + 1);
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(volume, now + 0.1);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.5);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now);
        osc.stop(now + 3.6);
      });
    } catch {
      // Audio not supported or blocked, graceful fallback
    }
  };

  // Breath pacing interval
  useEffect(() => {
    if (!isActive) return;

    // Breathing rhythm
    let step = 0;
    const interval = setInterval(() => {
      step++;
      if (technique === "box_breathing") {
        // 4s Inhale -> 4s Hold -> 4s Exhale -> 4s Hold
        const phaseSec = step % 16;
        if (phaseSec < 4) setBreathPhase("inhale");
        else if (phaseSec < 8) setBreathPhase("hold1");
        else if (phaseSec < 12) setBreathPhase("exhale");
        else setBreathPhase("hold2");
      } else if (technique === "breathing_478") {
        // 4s Inhale -> 7s Hold -> 8s Exhale
        const phaseSec = step % 19;
        if (phaseSec < 4) setBreathPhase("inhale");
        else if (phaseSec < 11) setBreathPhase("hold1");
        else setBreathPhase("exhale");
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [isActive, technique]);

  // Session timer countdown (dựa trên endsAt nên vẫn đúng khi tab bị ẩn / quay lại)
  useEffect(() => {
    if (endsAt === null) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setSecondsRemaining(left);
      if (left <= 0) finishSession(selectedMinutes);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endsAt]);

  const handleStartSession = () => {
    if (isPaused) {
      setEndsAt(Date.now() + secondsRemaining * 1000);
      playBowlChime();
      toast.info("Tiếp tục phiên thiền...");
      return;
    }
    setSecondsRemaining(selectedMinutes * 60);
    setEndsAt(Date.now() + selectedMinutes * 60 * 1000);
    playBowlChime();
    toast.info(`Bắt đầu phiên thiền ${selectedMinutes} phút. Hãy thả lỏng cơ thể...`);
  };

  const handlePauseSession = () => {
    if (endsAt === null) return;
    const left = Math.max(1, Math.ceil((endsAt - Date.now()) / 1000));
    setSecondsRemaining(left);
    setEndsAt(null);
    saveSession({ technique, minutes: selectedMinutes, endsAt: null, remaining: left });
  };

  const finishSession = (minutes: number) => {
    setEndsAt(null);
    setSecondsRemaining(0);
    playBowlChime();
    setLastFinishedMin(minutes);
    setShowReflection(true);
  };

  // Hoàn thành sớm: chỉ tính số phút đã thật sự ngồi thiền.
  const handleCompleteSession = () => {
    const left =
      endsAt !== null ? Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)) : secondsRemaining;
    const elapsedMin = Math.max(1, Math.round((selectedMinutes * 60 - left) / 60));
    finishSession(Math.min(selectedMinutes, elapsedMin));
  };

  const handleCancelSession = () => {
    if (!window.confirm("Hủy phiên thiền này? Thời gian sẽ không được ghi lại.")) return;
    setEndsAt(null);
    setSecondsRemaining(selectedMinutes * 60);
    clearSession();
  };

  const handleSaveReflection = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    let earnedXp = 0;

    update((prev) => {
      const res = logMeditation(prev, {
        minutes: lastFinishedMin,
        technique,
        date: dateStr(),
        reflection: reflectionText.trim() || undefined,
        mood: selectedMood,
      });
      earnedXp = res.xpEarned;
      return res.data;
    });

    toast.success("Phiên thiền hoàn tất! Tâm trí bạn đã được tái tạo ✨", {
      description: `+${earnedXp} XP & bé pet được hồi phục niềm vui!`,
    });

    setShowReflection(false);
    setReflectionText("");
    setSecondsRemaining(selectedMinutes * 60);
    clearSession();
  };

  const handleDeleteMeditation = (id: string) => {
    if (window.confirm("Bạn có chắc muốn xóa lịch sử phiên thiền này?")) {
      update((prev) => deleteMeditation(prev, id));
      toast.success("Đã xóa bản ghi thiền");
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  const breathGuide = {
    inhale: {
      label: "Hít vào thật sâu...",
      scale: "scale-125 bg-blue-500/20 text-blue-600 dark:text-blue-400",
    },
    hold1: {
      label: "Giữ hơi tĩnh lặng...",
      scale: "scale-125 bg-indigo-500/20 text-indigo-600 dark:text-indigo-400",
    },
    exhale: {
      label: "Thở ra từ từ xả hết căng thẳng...",
      scale: "scale-90 bg-emerald-500/20 text-emerald-600 dark:text-emerald-400",
    },
    hold2: { label: "Tĩnh lặng nghỉ ngơi...", scale: "scale-90 bg-muted/60 text-muted-foreground" },
  }[breathPhase];

  const [pane, setPane] = useState<"do" | "log">("do");
  return (
    <div className="flex h-full w-full flex-col overflow-y-auto p-4 sm:p-6 space-y-6">
      {/* Top Banner & Stats Overview */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-border/60 pb-5">
        <div>
          <h1 className="text-2xl font-black tracking-tight flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-indigo-500/10 text-indigo-500">
              <Compass className="w-6 h-6" />
            </span>
            Không Gian Thiền & Tĩnh Tâm
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Gác lại âu lo, điều hòa nhịp thở và nạp lại năng lượng cho tâm trí trước khi tiếp tục
            hành trình!
          </p>
        </div>

        {/* Quick Highlights */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setSoundEnabled(!soundEnabled);
              if (!soundEnabled) playBowlChime();
            }}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-border bg-card hover:bg-accent text-xs font-semibold text-foreground transition-all"
            title="Bật/Tắt chuông thiền"
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4 text-primary" />
            ) : (
              <VolumeX className="w-4 h-4 text-muted-foreground" />
            )}
            <span>Chuông tĩnh tâm</span>
          </button>
          <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl border border-indigo-500/20 bg-indigo-500/5 text-indigo-600 dark:text-indigo-400 text-xs font-semibold">
            <Sparkles className="w-4 h-4" />
            <span>Hôm nay: {stats.todayMinutes} phút</span>
          </div>
        </div>
      </div>

      <div className="flex gap-2" role="tablist" aria-label="Chế độ xem">
        {(
          [
            ["do", "🧘 Thiền ngay"],
            ["log", "📜 Lịch sử & thống kê"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={pane === k}
            onClick={() => setPane(k)}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
              pane === k
                ? "bg-primary text-primary-foreground shadow"
                : "bg-secondary/60 text-foreground/75 hover:bg-secondary"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {pane === "do" && (
        <>
          {/* Main Breathing & Meditation Space */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Interactive Zen Circle & Timer (7 cols) */}
            <div className="lg:col-span-7 rounded-2xl border border-border/60 bg-card p-6 sm:p-8 flex flex-col items-center justify-center text-center shadow-sm relative overflow-hidden min-h-[460px]">
              {/* Technique Picker */}
              <div className="flex flex-wrap items-center justify-center gap-2 mb-6 z-10">
                <button
                  type="button"
                  disabled={isActive || isPaused}
                  onClick={() => setTechnique("box_breathing")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border ${
                    technique === "box_breathing"
                      ? "border-primary bg-primary text-primary-foreground shadow-sm"
                      : "border-border bg-background hover:bg-accent text-foreground"
                  }`}
                >
                  Hộp nhịp thở (Box 4-4-4-4)
                </button>
                <button
                  type="button"
                  disabled={isActive || isPaused}
                  onClick={() => setTechnique("breathing_478")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border ${
                    technique === "breathing_478"
                      ? "border-primary bg-primary text-primary-foreground shadow-sm"
                      : "border-border bg-background hover:bg-accent text-foreground"
                  }`}
                >
                  Nhịp 4-7-8 Thư giãn sâu
                </button>
                <button
                  type="button"
                  disabled={isActive || isPaused}
                  onClick={() => setTechnique("silent")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border ${
                    technique === "silent"
                      ? "border-primary bg-primary text-primary-foreground shadow-sm"
                      : "border-border bg-background hover:bg-accent text-foreground"
                  }`}
                >
                  Thiền tự do tĩnh lặng
                </button>
              </div>

              {/* Animated Breathing Circle */}
              <div className="my-8 relative flex items-center justify-center">
                {/* Outer Soft Pulse Glow */}
                <div
                  className={`w-64 h-64 rounded-full border-2 border-primary/30 flex items-center justify-center transition-all duration-1000 ease-in-out ${
                    isActive ? breathGuide.scale : "scale-100 bg-primary/5"
                  }`}
                >
                  <div className="w-48 h-48 rounded-full border border-primary/40 bg-background/90 backdrop-blur-md flex flex-col items-center justify-center p-4 shadow-inner">
                    <span className="text-4xl font-black font-mono tracking-wider text-foreground">
                      {formatTimer(secondsRemaining)}
                    </span>
                    <span className="text-xs font-semibold mt-2 px-2.5 py-0.5 rounded-full bg-secondary text-secondary-foreground">
                      {isActive
                        ? technique === "silent"
                          ? "Tĩnh lặng an trú"
                          : breathGuide.label
                        : `${selectedMinutes} phút`}
                    </span>
                  </div>
                </div>
              </div>

              {/* Controls */}
              <div className="flex items-center gap-3 z-10 mt-2">
                {!isActive ? (
                  <>
                    <button
                      type="button"
                      onClick={handleStartSession}
                      disabled={showReflection}
                      className="px-6 py-2.5 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 shadow-md transition-all flex items-center gap-2 disabled:opacity-50"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      {isPaused ? "Tiếp tục" : "Bắt đầu thiền"}
                    </button>
                    {isPaused && (
                      <>
                        <button
                          type="button"
                          onClick={handleCompleteSession}
                          className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white font-semibold text-sm hover:bg-emerald-700 transition-all"
                        >
                          Hoàn thành
                        </button>
                        <button
                          type="button"
                          onClick={handleCancelSession}
                          className="px-3 py-2.5 rounded-xl text-xs font-semibold text-muted-foreground hover:text-destructive transition-all"
                        >
                          Hủy phiên
                        </button>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handlePauseSession}
                      className="px-4 py-2.5 rounded-xl bg-secondary text-secondary-foreground font-semibold text-sm hover:bg-secondary/80 transition-all"
                    >
                      Tạm dừng
                    </button>
                    <button
                      type="button"
                      onClick={handleCompleteSession}
                      className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white font-semibold text-sm hover:bg-emerald-700 shadow-md transition-all flex items-center gap-2"
                    >
                      <Square className="w-4 h-4 fill-current" />
                      Hoàn thành sớm
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Right Column: Duration Preset & Mindful Reflection Form (5 cols) */}
            <div className="lg:col-span-5 space-y-5">
              {/* Presets Card */}
              <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-sm space-y-3">
                <h3 className="text-sm font-semibold flex items-center gap-2 text-foreground">
                  <Clock className="w-4 h-4 text-primary" />
                  Chọn thời lượng thiền
                </h3>
                <div className="space-y-2">
                  {MEDITATION_PRESETS.map((p) => (
                    <button
                      key={p.minutes}
                      type="button"
                      disabled={isActive || isPaused}
                      onClick={() => {
                        setSelectedMinutes(p.minutes);
                        setSecondsRemaining(p.minutes * 60);
                      }}
                      className={`w-full text-left px-4 py-2.5 rounded-xl text-xs font-semibold transition-all border flex items-center justify-between ${
                        selectedMinutes === p.minutes
                          ? "border-primary bg-primary/10 text-primary shadow-xs"
                          : "border-border/60 bg-background hover:bg-accent text-foreground"
                      }`}
                    >
                      <span>{p.label}</span>
                      {selectedMinutes === p.minutes && (
                        <CheckCircle2 className="w-4 h-4 text-primary" />
                      )}
                    </button>
                  ))}
                </div>
              </div>

              {/* Prompt/Reflection Card */}
              {showReflection ? (
                <form
                  onSubmit={handleSaveReflection}
                  className="rounded-2xl border-2 border-primary/40 bg-card p-5 shadow-lg space-y-4 animate-in fade-in zoom-in-95 duration-200"
                >
                  <div className="flex items-center gap-2 text-primary font-bold text-sm">
                    <Sparkles className="w-4 h-4" />
                    Ghi nhận cảm nhận sau thiền ({lastFinishedMin} phút)
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-muted-foreground">
                      Tâm trạng hiện tại của bạn:
                    </label>
                    <div className="grid grid-cols-4 gap-1.5 text-center">
                      {[
                        { id: 1, label: "Thảnh thơi", emoji: "🍃" },
                        { id: 2, label: "Nhẹ nhõm", emoji: "☁️" },
                        { id: 3, label: "Bình yên", emoji: "✨" },
                        { id: 4, label: "Tập trung", emoji: "🎯" },
                      ].map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setSelectedMood(m.id)}
                          className={`p-2 rounded-xl border text-xs font-medium transition-all ${
                            selectedMood === m.id
                              ? "border-primary bg-primary/10 text-primary font-bold"
                              : "border-border bg-background hover:bg-accent text-foreground"
                          }`}
                        >
                          <div className="text-lg">{m.emoji}</div>
                          <div className="text-[10px] mt-1">{m.label}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-muted-foreground">
                      Nhật ký tĩnh tâm (tùy chọn):
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Một suy nghĩ tích cực, cảm giác cơ thể hoặc bài học nhẹ nhàng vừa nhận ra..."
                      value={reflectionText}
                      onChange={(e) => setReflectionText(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-input bg-background text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                    />
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="flex-1 py-2 rounded-xl bg-primary text-primary-foreground font-semibold text-xs hover:opacity-90 shadow transition-all"
                    >
                      Lưu & Nhận Thưởng XP
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowReflection(false)}
                      className="px-3 py-2 rounded-xl border border-border bg-background hover:bg-accent text-xs font-medium text-foreground transition-all"
                    >
                      Bỏ qua
                    </button>
                  </div>
                </form>
              ) : (
                <div className="rounded-2xl border border-indigo-500/20 bg-indigo-500/5 p-4 flex items-center gap-3.5">
                  <div className="text-3xl p-2 rounded-xl bg-background shadow-xs">🧘</div>
                  <div className="text-xs leading-relaxed text-foreground">
                    <span className="font-bold text-indigo-600 dark:text-indigo-400 block text-sm">
                      Chánh Niệm Mỗi Ngày
                    </span>
                    "Chỉ cần 5 phút tĩnh lặng cũng đủ giúp nhịp tim ổn định và nâng cao khả năng tập
                    trung cho phiên học tiếp theo!"
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {pane === "log" && (
        <>
          {/* 3 Quick Stats Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl border border-border/60 bg-card/60 p-4 shadow-sm backdrop-blur-sm">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground mb-1.5">
                <Clock className="w-4 h-4 text-indigo-500" />
                Tổng thời gian tĩnh tâm
              </div>
              <div className="text-2xl font-bold tracking-tight text-foreground">
                {stats.totalMinutes}{" "}
                <span className="text-sm font-normal text-muted-foreground">phút</span>
              </div>
            </div>

            <div className="rounded-xl border border-border/60 bg-card/60 p-4 shadow-sm backdrop-blur-sm">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground mb-1.5">
                <Heart className="w-4 h-4 text-pink-500" />
                Tổng số phiên thiền
              </div>
              <div className="text-2xl font-bold tracking-tight text-foreground">
                {stats.totalSessions}{" "}
                <span className="text-sm font-normal text-muted-foreground">phiên</span>
              </div>
            </div>

            <div className="rounded-xl border border-border/60 bg-card/60 p-4 shadow-sm backdrop-blur-sm">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground mb-1.5">
                <Sparkles className="w-4 h-4 text-amber-500" />
                Ngày rèn luyện tâm trí
              </div>
              <div className="text-2xl font-bold tracking-tight text-foreground">
                {stats.activeDays}{" "}
                <span className="text-sm font-normal text-muted-foreground">ngày</span>
              </div>
            </div>
          </div>

          {/* Meditation History */}
          <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold flex items-center gap-2 text-foreground">
                <Heart className="w-5 h-5 text-pink-500" />
                Nhật ký các phiên tĩnh tâm
              </h3>
              <span className="text-xs text-muted-foreground">
                {meditations.length} phiên đã lưu
              </span>
            </div>

            {meditations.length === 0 ? (
              <div className="text-center py-10 border border-dashed border-border rounded-xl">
                <Smile className="w-10 h-10 text-muted-foreground/40 mx-auto mb-2" />
                <p className="text-sm text-muted-foreground font-medium">
                  Chưa có phiên thiền nào được lưu.
                </p>
                <p className="text-xs text-muted-foreground/80 mt-1">
                  Hãy chọn 3 hoặc 5 phút và bắt đầu phiên thiền đầu tiên của bạn nhé!
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border/60">
                {meditations.slice(0, 30).map((m) => (
                  <div
                    key={m.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-accent/30 px-2 rounded-lg transition-colors"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-foreground">
                          {m.minutes} phút tĩnh tâm
                        </span>
                        <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-md bg-secondary text-secondary-foreground">
                          {m.technique}
                        </span>
                        <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                          +{m.xpEarned} XP
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-3">
                        <span>{m.date}</span>
                        {m.mood && (
                          <span>
                            • Tâm trạng:{" "}
                            {["Thảnh thơi", "Nhẹ nhõm", "Bình yên", "Tập trung"][m.mood - 1] ??
                              "Tích cực"}
                          </span>
                        )}
                        {m.reflection && (
                          <span className="italic text-foreground/80">"{m.reflection}"</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => handleDeleteMeditation(m.id)}
                        className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                        title="Xóa phiên thiền này"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
