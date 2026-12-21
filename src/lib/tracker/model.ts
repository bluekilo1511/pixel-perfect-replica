import {
  defaultCasino,
  normalizeCasino,
  recordRound,
  CASINO_TICKET_COST,
  type CasinoRound,
  type CasinoStats,
} from "./casino";
import {
  defaultChallenge,
  challengeFor,
  challengeProgress,
  type ChallengeState,
} from "./challenges";
import {
  checkStreak,
  defaultInventory,
  defaultPet,
  defaultStreak,
  normalizePet,
  recordCompletion,
  streakMultiplier,
  bumpPet,
  POMODORO_MINUTES,
  type Inventory,
  type PetState,
  type StreakState,
} from "./gamify";
import { defaultMarket, type MarketState } from "./market";
import { defaultKingdom, normalizeKingdom, type KingdomState } from "./kingdom";
import {
  defaultFishDay,
  defaultRodEnchant,
  normalizeFishDay,
  normalizeFishDex,
  normalizeFishInv,
  normalizeRodEnchant,
  type CaughtFish,
  type FishDayState,
  type RodEnchantState,
} from "./fishing";
import {
  normalizeSubjectCombos,
  removeSubjectFromCombos,
  resolveBoundSubject,
  studySubjectOptionGroups,
} from "./combos";
import { DEFAULT_ZODIAC_ID, isValidZodiacId } from "./zodiac";
import { DEFAULT_SPECIAL_DAYS, normalizeSpecialDays, type SpecialDay } from "./specialDays";
import { defaultShootingStar, normalizeShootingStar, type ShootingStarState } from "./shootingStar";
import {
  addPetXp,
  bumpLifetime,
  grantPetXp,
  bumpStats,
  checkAchievements,
  claimReward,
  isNightOwlHour,
  normalizeExtras,
  pickMaterial,
  recordWaterGoal,
  rollDrop,
  writeDiary,
  type AchievementId,
  type AchievementState,
  type DayStats,
  type DiaryEntry,
  type ExpeditionState,
  type MaterialId,
} from "./extras";
import { shiftDate, SPECIES } from "./gamify";
import {
  dailyQuests,
  defaultQuests,
  defaultRaid,
  questProgress,
  RAID_LOOT,
  RAID_REWARD,
  raidStatus,
  type QuestsState,
  type RaidState,
} from "./quests";
import {
  BOSS_MAX_HP,
  DAILY_BOSS_TASK_DAMAGE,
  defaultDailyBoss,
  defeatBoss,
  type DailyBossState,
} from "./boss";
import {
  defaultExams,
  newExamId,
  normalizeExamScores,
  normalizeExams,
  type ExamEvent,
  type ExamScore,
} from "./exams";
import { normalizeJournal } from "./journal";
import { appendPetLog, normalizePetLog, type PetLogEntry } from "./petLog";
import {
  normalizeGradeEntries,
  normalizeGradeExtras,
  normalizeGradeTargets,
  type GradeEntry,
  type GradeExtra,
} from "./grades";
import { normalizeWeekGoals } from "./goals";
import { normalizeSubjectNotes, removeSubjectNote, type SubjectNoteMap } from "./subjectNotes";
import type { JournalEntry } from "./journal";
import type { WeekGoal } from "./goals";
import {
  defaultTemplates,
  newTemplateId,
  normalizeTemplateEmoji,
  normalizeTemplates,
  type TaskTemplate,
} from "./templates";
import { normalizeFlashcards, type Flashcard } from "./flashcards";
import { normalizeMindmaps, type Mindmap } from "./mindmap";
import {
  normalizeWorkouts,
  normalizeRoutines,
  workoutXp,
  type WorkoutEntry,
  type WorkoutRoutine,
  type RoutineExercise,
} from "./workout";
import { normalizeMeditations, type MeditationEntry } from "./meditation";
import { normalizeFixedBlocks, type FixedBlock } from "./fixedBlocks";
import {
  defaultStudyRewards,
  normalizeStudyHistory,
  normalizeStudyRewards,
  type StudyResult,
  type StudyRewardState,
} from "./study";
import { normalizeStudyMode, type StudyMode } from "./studyModes";

// Pure data model + logic for Task Tracker Pro (no browser APIs here, so it is testable).

export type TaskKind = "pomodoro" | "exercise" | "water" | "custom";

/** A routine to-do the user tracks without a timer — "Dậy sớm", "Đọc 10 trang". Persists every day; the check resets each morning. */
export interface NoteItem {
  id: string;
  title: string;
  lastDoneDate: string | null; // YYYY-MM-DD; shown done when it equals today
  createdAt: string;
}

export type PriorityLevel = "p1" | "p2" | "p3" | "p4";

export const PRIORITY_META: Record<
  PriorityLevel,
  { label: string; short: string; flagColor: string; badgeClass: string }
> = {
  p1: {
    label: "P1 — Khẩn cấp",
    short: "P1",
    flagColor: "text-red-500",
    badgeClass: "bg-red-500/15 text-red-500 border-red-500/30",
  },
  p2: {
    label: "P2 — Ưu tiên cao",
    short: "P2",
    flagColor: "text-amber-500",
    badgeClass: "bg-amber-500/15 text-amber-500 border-amber-500/30",
  },
  p3: {
    label: "P3 — Bình thường",
    short: "P3",
    flagColor: "text-blue-500",
    badgeClass: "bg-blue-500/15 text-blue-500 border-blue-500/30",
  },
  p4: {
    label: "P4 — Thấp / Linh hoạt",
    short: "P4",
    flagColor: "text-muted-foreground",
    badgeClass: "bg-muted text-muted-foreground border-border",
  },
};

export type EisenhowerQuadrant = "do_first" | "schedule" | "delegate" | "dont_do";

export const EISENHOWER_META: Record<
  EisenhowerQuadrant,
  { label: string; sub: string; badge: string; colorClass: string; borderClass: string }
> = {
  do_first: {
    label: "Khẩn cấp & Quan trọng",
    sub: "Làm ngay",
    badge: "🔴 Q1",
    colorClass: "bg-red-500/10 text-red-500",
    borderClass: "border-red-500/40",
  },
  schedule: {
    label: "Không khẩn cấp nhưng Quan trọng",
    sub: "Lên lịch sâu",
    badge: "🔵 Q2",
    colorClass: "bg-blue-500/10 text-blue-500",
    borderClass: "border-blue-500/40",
  },
  delegate: {
    label: "Khẩn cấp, Không quan trọng",
    sub: "Làm nhanh",
    badge: "🟡 Q3",
    colorClass: "bg-amber-500/10 text-amber-500",
    borderClass: "border-amber-500/40",
  },
  dont_do: {
    label: "Không khẩn cấp & Không quan trọng",
    sub: "Cân nhắc bỏ",
    badge: "⚪ Q4",
    colorClass: "bg-muted/40 text-muted-foreground",
    borderClass: "border-border",
  },
};

/** Priority and Eisenhower quadrant are one choice: P1↔Q1, P2↔Q2, P3↔Q3, P4↔Q4. */
export const PRIORITY_QUADRANT: Record<PriorityLevel, EisenhowerQuadrant> = {
  p1: "do_first",
  p2: "schedule",
  p3: "delegate",
  p4: "dont_do",
};
export const QUADRANT_PRIORITY: Record<EisenhowerQuadrant, PriorityLevel> = {
  do_first: "p1",
  schedule: "p2",
  delegate: "p3",
  dont_do: "p4",
};

export interface Subtask {
  id: string;
  title: string;
  completed: boolean;
}

export interface Task {
  id: string;
  title: string;
  kind: TaskKind;
  minutes: number; // 0 = no timer
  plannedMinutes?: number | undefined; // original planned minutes if finished early
  remainingSeconds: number;
  date: string; // YYYY-MM-DD
  completed: boolean;
  completedAt: string | null;
  rewardClaimed: boolean; // anti-spam lock
  pinned?: boolean;
  /** Bitmask theo thứ trong tuần (bit = getDay(): CN=1, T2=2, …, T7=64). Chỉ có nghĩa khi pinned — ghim lặp đúng các ngày này thay vì mỗi ngày. */
  repeatMask?: number;
  timeRange?: string; // "07:30 - 08:15" badge from timetable
  fromSlotId?: string;
  examId?: string | undefined; // linked exam countdown
  chore?: boolean; // mark chores distinctly from academic study tasks
  mood?: number; // 1..4 feeling after finishing a timed task (1 = tuyệt vời)
  subject?: string; // study subject tag (from data.subjects) used by the per-subject chart
  remindAt?: string; // "HH:MM" — same-day reminder time; the app pings when it passes
  interruptions?: number; // pauses / tab-escapes during this task's running timer
  midBreaks?: number; // short mid-session breaks already taken (see studySessions.ts)
  emoji?: string; // custom icon (e.g. 🧘) shown instead of the kind emoji
  reviewPlan?: boolean; // ca ôn xếp từ "Dòng thời gian ôn tập" 7 ngày (xem reviewPlan.ts)
  priority?: PriorityLevel;
  eisenhower?: EisenhowerQuadrant;
  subtasks?: Subtask[];
  notes?: string;
  createdAt: string;
  [extra: string]: unknown; // keep unknown fields from old files
}

/** A mid-focus "mảnh giấy" note jotted from the fullscreen timer (see scratch.ts). */
export interface ScratchNote {
  id: string;
  text: string;
  at: string; // ISO time the note was written
  date: string; // YYYY-MM-DD, for grouping and cleanup
}

export const SCRATCH_MAX = 20;
export const SCRATCH_LEN_MAX = 200;

export function normalizeScratch(raw: unknown): ScratchNote[] {
  if (!Array.isArray(raw)) return [];
  const clean = raw.flatMap((x): ScratchNote[] => {
    const r = x && typeof x === "object" ? (x as Record<string, unknown>) : {};
    const text = typeof r.text === "string" ? r.text.trim().slice(0, SCRATCH_LEN_MAX) : "";
    if (!text) return [];
    return [
      {
        id:
          typeof r.id === "string" && r.id ? r.id : `s_${Math.random().toString(36).slice(2, 10)}`,
        text,
        at: typeof r.at === "string" ? r.at : new Date().toISOString(),
        date:
          typeof r.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.date)
            ? r.date
            : dateStr(new Date(r.at as string)),
      },
    ];
  });
  return clean.slice(-SCRATCH_MAX);
}

export type SessionKind = "pomodoro" | "warmup" | "exercise" | "meditation" | "custom";

export interface SessionEntry {
  at: string; // ISO time the session finished
  minutes: number;
  kind: SessionKind;
  interruptions?: number; // pause/tab-escape count for this session (unbroken challenge)
  mood?: number; // mirrored from the related task when the user picks a mood
  subject?: string; // study subject tag for the per-subject chart
  taskId?: string;
}

export type ChimeKind = "soft" | "bowl" | "retro" | "birds";

export interface WeeklyGoalState {
  minutes: number; // focus-minute target for the week (0 = goal off)
  celebratedWeek: string | null; // Monday date of the week whose reward was claimed
}

export interface Slot {
  id: string;
  start: string; // "HH:MM"
  end: string;
  title: string;
  kind: TaskKind;
  minutes: number;
  teacher?: string; // "Ngăn" — teacher shown under the subject
  mon?: string; // optional study subject bound to this slot (from data.subjects)
  session?: "morning" | "afternoon"; // buổi in the school grid
  tracked?: boolean; // false = display-only on the school grid: shown, but never auto-tasked
}

export interface TimetableDay {
  dayIndex: number; // 0 = Sunday ... 6 = Saturday (same as Date.getDay())
  label: string;
  slots: Slot[];
}

export interface Timetable {
  weekStartsOn: 0;
  days: TimetableDay[]; // always 7 items, days[0] = Sunday
  morningStart: string; // "HH:MM" — first morning period (quick import)
  afternoonStart: string; // "HH:MM" — first afternoon period (quick import)
  slotMinutes: number; // length of one period when importing without times
}

/** A one-off reminder outside the weekly grid: "Họp nhóm 20h", "Nộp bài tuần sau". */
export interface ExtraScheduleItem {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  time: string | null; // "HH:MM" or null for all-day
  minutes: number; // 0 = no timer
  plannedMinutes?: number | undefined; // original planned minutes if finished early
  createdAt: string;
}

export interface GameState {
  level: number;
  xp: number;
  catCoins: number;
  lizardGems: number;
  spinTickets: number;
  spinHistory: { at: string; prize: string; mode?: SpinMode }[];
  freeSpinDate: string | null;
  wheelPity: number;
  totalSpins: number;
  jackpotsWon: number;
  casino: CasinoStats;
  water: {
    date: string;
    cups: number;
    rewarded: boolean;
    lastNudgePomodoros?: number;
  };
  lastDailyPinDate: string | null;
  lastSalaryDate: string | null;
  [extra: string]: unknown;
}

export type AmbientSettingKind = "rain" | "ocean" | "campfire" | "cafe" | "night" | null;
export type ThemeMode = "auto" | "dark" | "light";

export interface AppSettings {
  themeMode: ThemeMode; // "auto" = light during the day sky band, dark otherwise
  pomodoroMinutes: number;
  customPresets: number[]; // user-saved durations (outside the built-in 15/25/50)
  ambient: { kind: AmbientSettingKind; volume: number };
  breakMinutes: number; // auto-break length after a Pomodoro (0 disables)
  autoBreak: boolean; // start the break automatically when a Pomodoro finishes
  fxSound: boolean; // play little effect sounds (tings, fanfares)
  chime: ChimeKind; // style of the Pomodoro-finished chime
  fxVolume: number; // effect-sound volume 0–100 (50 = the original loudness)
  customChime: boolean; // a user-uploaded chime lives in IndexedDB and replaces ting()
  batterySaver: boolean; // lower 3D room resolution/effects to save battery
  navZodiac: string; // constellation id shown by the tab navigation sky
  navZodiacAuto: boolean; // pick the constellation automatically from the birthday
  birthday: string | null; // "YYYY-MM-DD", used by navZodiacAuto and nothing else
  admin: boolean; // admin test mode: trial data in memory, backup download locked
  autoSpin: boolean; // auto-spin the free spin + tickets when the app opens (keeps 2 tickets for weekend MEGA)
  studyMode: StudyMode; // "exam" hides quests/boss, "rest" adds the breathing widget — see studyModes.ts
}

export interface AppData {
  app: "local-task-tracker-pro";
  version: 3;
  updatedAt: string;
  tasks: Task[];
  game: GameState;
  timetable: Timetable;
  timetableLog: string[]; // "YYYY-MM-DD:slotId" already pushed to today's list
  personal: Timetable; // lịch riêng ngoài giờ học — cùng cấu trúc TKB trường
  avatarBase64: string | null;
  petState: PetState;
  streak: StreakState;
  inventory: Inventory;
  settings: AppSettings;
  achievements: AchievementState;
  claimedAchievements: Partial<Record<AchievementId, string>>;
  adventureLog: DiaryEntry[]; // newest first
  dailyStats: Record<string, DayStats>;
  expedition: ExpeditionState;
  lastDiaryDate: string | null;
  backup: { lastBackupAt: string | null; lastReminderAt: string | null };
  quests: QuestsState;
  raid: RaidState;
  dailyBoss: DailyBossState;
  exams: ExamEvent[];
  examScores: ExamScore[]; // per-subject test scores (see exams.ts)
  templates: TaskTemplate[];
  sessionLog: SessionEntry[];
  notes: NoteItem[];
  scratch: ScratchNote[]; // mid-focus jotted notes (max 20), promoted into tasks or deleted
  flashcards: Flashcard[]; // study flashcards with SM-2-lite spaced repetition (see flashcards.ts)
  studyRewards: StudyRewardState; // rewarded game rounds today (+5 xu, max 3/day, see study.ts)
  studyHistory: StudyResult[]; // recent study-game results (see study.ts)
  mindmaps: Mindmap[]; // hand-drawn concept maps in the study tab (see mindmap.ts)
  market: MarketState;
  subjects: string[]; // user-managed study subjects (max 12)
  subjectCombos: Record<string, string[]>; // combo subjects -> 2-3 member subjects (see combos.ts)
  subjectNotes: SubjectNoteMap; // per-subject note + weak/strong topic marks
  weekGoals: WeekGoal[]; // goals pinned for the whole week
  gradeBook: GradeEntry[]; // teacher-style grade columns per subject/semester (see grades.ts)
  gradeExtras: GradeExtra[]; // "điểm dư" side notes until promoted into a column
  gradeTargets: Record<string, number>; // per-subject target grade (see grades.ts)
  journal: JournalEntry[]; // hidden personal diary, opened from the wall bookshelf
  petLog: PetLogEntry[]; // pet journal: level-ups, evolutions, bosses, expeditions…
  lastPetReview?: string | null; // YYYY-MM-DD of the last automatic Sunday review
  weeklyGoal: WeeklyGoalState;
  extraSchedule: ExtraScheduleItem[]; // quick one-off reminders (see tkb.ts)
  extraLog: string[]; // "YYYY-MM-DD:extraId" already pushed to the task list
  specialDays: SpecialDay[]; // holidays & birthdays, reminder only (see specialDays.ts)
  shootingStar: ShootingStarState; // nav-sky shooting star catches today (see shootingStar.ts)
  kingdom?: KingdomState; // purchased building upgrade bonuses (see kingdom.ts)
  fishCaught?: number; // lifetime fish caught — feeds the Fishing Spot building level
  fishDay?: FishDayState; // today's fishing counters + claimed quests (see fishing.ts)
  fishDex?: Record<string, number>; // fish name -> times caught (collection log)
  fishInv?: CaughtFish[]; // persistent fish inventory (kho cá, max 60)
  fishRod?: number; // equipped rod tier index (see ROD_TIERS in fishing.ts)
  rodEnchant?: RodEnchantState; // affixes phù phép trên cần câu (làm ở Lò Rèn)
  fishReleased?: number; // lifetime fish released — conservation milestones
  conservationClaimed?: number; // số mốc bảo tồn đã nhận thưởng (0..3)
  ownerName?: string; // display name in the header, editable
  challenge: ChallengeState; // daily random challenge claim state (see challenges.ts)
  interruptionLog: string[]; // ISO timestamps of pauses & break-ins, for the distraction chart
  workouts?: WorkoutEntry[];
  workoutRoutines?: WorkoutRoutine[];
  meditations?: MeditationEntry[];
  fixedBlocks?: FixedBlock[]; // khung giờ cố định hằng ngày (ăn, tắm…) để xếp lịch né ra
  [extra: string]: unknown;
}

export const DAY_LABELS = [
  "Chủ Nhật",
  "Thứ Hai",
  "Thứ Ba",
  "Thứ Tư",
  "Thứ Năm",
  "Thứ Sáu",
  "Thứ Bảy",
];
export const WATER_GOAL = 8;
export const EXERCISE_SESSIONS = 3;
export const POMODORO_PRESETS = [15, 25, 50] as const;

/** Loại task cho người dùng chọn. "water"/"exercise" chỉ còn để đọc dữ liệu cũ —
 * thể dục đã có tab riêng. */
export const PICKABLE_KINDS: TaskKind[] = ["pomodoro", "custom"];

export const KIND_META: Record<TaskKind, { emoji: string; label: string; minutes: number }> = {
  water: { emoji: "💧", label: "Uống nước", minutes: 0 },
  exercise: { emoji: "🤸", label: "Tập thể dục 5p", minutes: 5 },
  pomodoro: { emoji: "📚", label: "Học bài 25p", minutes: 25 },
  custom: { emoji: "✍️", label: "Việc tự nhập", minutes: 0 },
};

export const HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export const uid = (p = "id") =>
  `${p}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

export function dateStr(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export const xpForLevel = (level: number) => level * 100;

export function emptyTimetable(): Timetable {
  return {
    weekStartsOn: 0,
    days: DAY_LABELS.map((label, dayIndex) => ({ dayIndex, label, slots: [] })),
    morningStart: "07:30",
    afternoonStart: "13:00",
    slotMinutes: 45,
  };
}

export function defaultGame(today = dateStr()): GameState {
  return {
    level: 1,
    xp: 0,
    catCoins: 0,
    lizardGems: 0,
    spinTickets: 0,
    spinHistory: [],
    freeSpinDate: null,
    wheelPity: 0,
    totalSpins: 0,
    jackpotsWon: 0,
    casino: defaultCasino(),
    water: { date: today, cups: 0, rewarded: false },
    lastDailyPinDate: null,
    lastSalaryDate: null,
  };
}

const clamp01 = (v: number, d: number) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : d);

export function defaultSettings(): AppSettings {
  return {
    themeMode: "auto",
    pomodoroMinutes: POMODORO_MINUTES,
    customPresets: [],
    ambient: { kind: null, volume: 0.4 },
    batterySaver: false,
    breakMinutes: 5,
    autoBreak: true,
    fxSound: true,
    chime: "soft",
    fxVolume: 80,
    customChime: false,
    navZodiac: DEFAULT_ZODIAC_ID,
    navZodiacAuto: false,
    birthday: null,
    admin: false,
    autoSpin: false,
    studyMode: "normal",
  };
}

export function defaultData(): AppData {
  return {
    app: "local-task-tracker-pro",
    version: 3,
    updatedAt: new Date().toISOString(),
    tasks: [],
    game: defaultGame(),
    timetable: emptyTimetable(),
    personal: emptyTimetable(),
    timetableLog: [],
    avatarBase64: null,
    petState: defaultPet(),
    streak: defaultStreak(dateStr()),
    inventory: defaultInventory(),
    settings: defaultSettings(),
    ...normalizeExtras(null),
    lastDiaryDate: dateStr(),
    backup: { lastBackupAt: null, lastReminderAt: null },
    quests: defaultQuests(),
    raid: defaultRaid(),
    dailyBoss: defaultDailyBoss(),
    challenge: defaultChallenge(),
    interruptionLog: [],
    exams: defaultExams(),
    examScores: [],
    gradeBook: [],
    gradeExtras: [],
    gradeTargets: {},
    templates: defaultTemplates(),
    sessionLog: [],
    notes: [],
    scratch: [],
    flashcards: [],
    studyRewards: defaultStudyRewards(),
    studyHistory: [],
    mindmaps: [],
    market: defaultMarket(),
    subjects: [],
    subjectCombos: {},
    subjectNotes: {},
    weekGoals: [],
    journal: [],
    petLog: [],
    lastPetReview: null,
    weeklyGoal: { minutes: 300, celebratedWeek: null },
    extraSchedule: [],
    extraLog: [],
    specialDays: [...DEFAULT_SPECIAL_DAYS],
    shootingStar: defaultShootingStar(),
    kingdom: defaultKingdom(),
    fishCaught: 0,
    fishDay: defaultFishDay(),
    fishDex: {},
    fishInv: [],
    fishRod: 0,
    rodEnchant: defaultRodEnchant(),
    fishReleased: 0,
    conservationClaimed: 0,
    workouts: [],
    workoutRoutines: [],
    meditations: [],
    fixedBlocks: [],
  };
}

export function makeTask(
  title: string,
  kind: TaskKind,
  minutes: number,
  date: string,
  extra: Partial<Task> = {},
): Task {
  return {
    id: uid("task"),
    title,
    kind,
    minutes,
    remainingSeconds: minutes * 60,
    date,
    completed: false,
    completedAt: null,
    rewardClaimed: false,
    createdAt: new Date().toISOString(),
    ...extra,
  };
}

const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);

/** Loose record view over unknown legacy-JSON values during migration. */
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" ? (v as Record<string, unknown>) : {};
const KINDS: TaskKind[] = ["pomodoro", "exercise", "water", "custom"];
const clampPomodoroMinutes = (v: unknown) => {
  const minutes = Math.round(num(v, POMODORO_MINUTES));
  return minutes >= 1 && minutes <= 180 ? minutes : POMODORO_MINUTES;
};
const normalizeCustomPresets = (v: unknown): number[] => {
  const toMin = (x: unknown) => {
    const n = Math.round(Number(x));
    return Number.isFinite(n) && n >= 1 && n <= 180 ? n : null;
  };
  return [...new Set((Array.isArray(v) ? v : []).map(toMin).filter((n): n is number => n !== null))]
    .filter((m) => !POMODORO_PRESETS.includes(m as (typeof POMODORO_PRESETS)[number]))
    .sort((a, b) => a - b)
    .slice(0, 4);
};

function normalizeSlot(input: unknown): Slot {
  const s = obj(input);
  const kind: TaskKind = (KINDS as readonly unknown[]).includes(s.kind)
    ? (s.kind as TaskKind)
    : "custom";
  return {
    id: typeof s.id === "string" ? s.id : uid("slot"),
    start: typeof s.start === "string" ? s.start : "08:00",
    end: typeof s.end === "string" ? s.end : "08:30",
    title: typeof s.title === "string" && s.title ? s.title : KIND_META[kind].label,
    kind,
    minutes: num(s.minutes, KIND_META[kind].minutes),
    ...(typeof s.teacher === "string" && s.teacher.trim() ? { teacher: s.teacher.trim() } : {}),
    ...(typeof s.mon === "string" && s.mon.trim() ? { mon: s.mon.trim().slice(0, 24) } : {}),
    ...(s.session === "morning" || s.session === "afternoon" ? { session: s.session } : {}),
    ...(s.tracked === false ? { tracked: false } : {}),
  };
}

export const EXTRA_SCHEDULE_MAX = 200;
export const EXTRA_TITLE_MAX = 80;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const HM_RE = /^([01]?\d|2[0-3]):[0-5]\d$/;

function hmTime(v: unknown, fallback: string): string {
  return typeof v === "string" && HM_RE.test(v.trim()) ? v.trim().padStart(5, "0") : fallback;
}

export function normalizeExtraSchedule(input: unknown): ExtraScheduleItem[] {
  if (!Array.isArray(input)) return [];
  return input.slice(0, EXTRA_SCHEDULE_MAX).flatMap((it) => {
    const s = obj(it);
    if (typeof s.title !== "string" || !s.title.trim()) return [];
    return [
      {
        id: typeof s.id === "string" ? s.id : uid("extra"),
        date: typeof s.date === "string" && DATE_RE.test(s.date) ? s.date : dateStr(),
        title: s.title.trim().slice(0, EXTRA_TITLE_MAX),
        time:
          typeof s.time === "string" && HM_RE.test(s.time.trim())
            ? s.time.trim().padStart(5, "0")
            : null,
        minutes: Math.min(600, Math.max(0, num(s.minutes, 0))),
        createdAt: typeof s.createdAt === "string" ? s.createdAt : new Date().toISOString(),
      },
    ];
  });
}

/** Accepts any old/new JSON and fills missing fields without losing old tasks. */
export type AdminBoostKind = "xp" | "catCoins" | "lizardGems" | "spinTickets" | "streak" | "petXp";
const ADMIN_KINDS: AdminBoostKind[] = [
  "xp",
  "catCoins",
  "lizardGems",
  "spinTickets",
  "streak",
  "petXp",
];
export function isAdminBoostKind(v: unknown): v is AdminBoostKind {
  return (ADMIN_KINDS as readonly unknown[]).includes(v);
}

/** Admin test mode: directly grant resources. No rewards, no history entries. */
export function applyAdminBoost(data: AppData, kind: AdminBoostKind, amount: number): AppData {
  const n = Math.round(amount);
  if (n === 0) return data;
  switch (kind) {
    case "xp":
      return {
        ...data,
        game: { ...data.game, xp: Math.max(0, data.game.xp + n) },
      };
    case "catCoins":
      return {
        ...data,
        game: { ...data.game, catCoins: Math.max(0, data.game.catCoins + n) },
      };
    case "lizardGems":
      return {
        ...data,
        game: {
          ...data.game,
          lizardGems: Math.max(0, data.game.lizardGems + n),
        },
      };
    case "spinTickets":
      return {
        ...data,
        game: {
          ...data.game,
          spinTickets: Math.max(0, data.game.spinTickets + n),
        },
      };
    case "streak":
      return {
        ...data,
        streak: {
          ...data.streak,
          count: Math.max(0, data.streak.count + n),
          best: Math.max(data.streak.best, data.streak.count + n),
        },
      };
    case "petXp": {
      // Run the real XP pipeline so the pet levels up (and evolves) — a raw
      // petXp bump left petXp above the level threshold without ever leveling.
      const r = grantPetXp(data.petState, n);
      return { ...data, petState: r.pet };
    }
  }
}

export function migrate(raw: unknown): AppData {
  const base = defaultData();
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Record<string, unknown>;
  const oldGame = obj(r.game ?? r.gameState);

  const tasks: Task[] = (Array.isArray(r.tasks) ? r.tasks : []).map((t) => {
    const rawMinutes = num(t.minutes ?? t.customMinutes, 25);
    const plannedMinutes =
      typeof t.plannedMinutes === "number" && t.plannedMinutes > 0 ? t.plannedMinutes : undefined;
    const isCompleted = !!t.completed;
    // For uncompleted tasks, their operational duration must be their planned duration
    const minutes = !isCompleted && plannedMinutes ? plannedMinutes : rawMinutes;
    const { plannedMinutes: _rawPm, ...restT } = t;
    return {
      ...restT,
      id: typeof t.id === "string" ? t.id : uid("task"),
      title: String(t.title ?? "Nhiệm vụ"),
      kind: KINDS.includes(t.kind) ? t.kind : "custom",
      minutes,
      remainingSeconds: num(t.remainingSeconds, minutes * 60),
      date: typeof t.date === "string" ? t.date : dateStr(),
      completed: isCompleted,
      completedAt: t.completedAt ?? null,
      rewardClaimed: t.rewardClaimed ?? isCompleted,
      ...(isCompleted && plannedMinutes ? { plannedMinutes } : {}),
      emoji: normalizeTemplateEmoji(t.emoji),
      ...syncedPriority(t.priority, t.eisenhower),
      subtasks: Array.isArray(t.subtasks)
        ? (t.subtasks as unknown[])
            .filter((s): s is Record<string, unknown> => !!s && typeof s === "object")
            .map((s) => ({
              id: typeof s.id === "string" && s.id ? s.id : uid("sub"),
              title: String(s.title ?? "")
                .trim()
                .slice(0, 200),
              completed: !!s.completed,
            }))
        : undefined,
      notes: typeof t.notes === "string" ? t.notes.slice(0, 2000) : undefined,
      repeatMask:
        typeof t.repeatMask === "number" && t.repeatMask > 0 && t.repeatMask <= 127
          ? t.repeatMask
          : undefined,
      reviewPlan: t.reviewPlan === true ? true : undefined,
      midBreaks:
        !isCompleted && typeof t.midBreaks === "number" && t.midBreaks > 0
          ? Math.min(5, Math.floor(t.midBreaks))
          : undefined,
      createdAt: t.createdAt ?? new Date().toISOString(),
    };
  });

  // Timetable: new format {days:[7]}, or old flat array of slots with a `day` field.
  const tt = emptyTimetable();
  const srcRaw = r.timetable ?? oldGame.timetable;
  const srcObj = obj(srcRaw);
  if (Array.isArray(srcObj.days)) {
    srcObj.days.forEach((d, i) => {
      const dd = obj(d);
      const idx = typeof dd.dayIndex === "number" ? dd.dayIndex : i;
      if (idx >= 0 && idx < 7)
        tt.days[idx]!.slots = (Array.isArray(dd.slots) ? dd.slots : []).map(normalizeSlot);
    });
  } else if (Array.isArray(srcRaw)) {
    srcRaw.forEach((s) => {
      const ss = obj(s);
      const idx = num(ss.day ?? ss.dayIndex, -1);
      if (idx >= 0 && idx < 7) tt.days[idx]!.slots.push(normalizeSlot(ss));
    });
  }
  tt.days.forEach((d) => d.slots.sort((a, b) => a.start.localeCompare(b.start)));
  tt.morningStart = hmTime(srcObj.morningStart, tt.morningStart);
  tt.afternoonStart = hmTime(srcObj.afternoonStart, tt.afternoonStart);
  tt.slotMinutes = Array.isArray(srcRaw)
    ? tt.slotMinutes
    : Math.min(120, Math.max(15, num(srcObj.slotMinutes, tt.slotMinutes)));

  // Personal schedule (missing in older files → empty week).
  const pRaw = obj(r.personal);
  const ptt = emptyTimetable();
  if (Array.isArray(pRaw.days)) {
    pRaw.days.forEach((d, i) => {
      const dd = obj(d);
      const idx = typeof dd.dayIndex === "number" ? dd.dayIndex : i;
      if (idx >= 0 && idx < 7)
        ptt.days[idx]!.slots = (Array.isArray(dd.slots) ? dd.slots : []).map(normalizeSlot);
    });
  }
  ptt.days.forEach((d) => d.slots.sort((a, b) => a.start.localeCompare(b.start)));

  const { timetable: _old, ...gameRest } = oldGame;
  const game: GameState = {
    ...base.game,
    ...(gameRest as Partial<GameState>),
    level: Math.max(1, num(oldGame.level, 1)),
    xp: Math.max(0, num(oldGame.xp, 0)),
    catCoins: num(oldGame.catCoins, 0),
    lizardGems: num(oldGame.lizardGems, 0),
    spinTickets: num(oldGame.spinTickets, 0),
    spinHistory: Array.isArray(oldGame.spinHistory) ? oldGame.spinHistory : [],
    freeSpinDate: typeof oldGame.freeSpinDate === "string" ? oldGame.freeSpinDate : null,
    wheelPity: num(oldGame.wheelPity, 0),
    totalSpins: num(oldGame.totalSpins, 0),
    jackpotsWon: num(oldGame.jackpotsWon, 0),
    casino: normalizeCasino(oldGame.casino),
    water: { ...base.game.water, ...obj(oldGame.water) },
    lastSalaryDate: typeof oldGame.lastSalaryDate === "string" ? oldGame.lastSalaryDate : null,
  };

  const { gameState: _g, ...rest } = r;
  const rawSettings = obj(r.settings);
  const ambientRaw = obj(rawSettings.ambient);
  const settings: AppSettings = {
    themeMode:
      rawSettings.themeMode === "light" || rawSettings.themeMode === "dark"
        ? rawSettings.themeMode
        : "auto",
    pomodoroMinutes: clampPomodoroMinutes(rawSettings.pomodoroMinutes),
    customPresets: normalizeCustomPresets(rawSettings.customPresets),
    ambient: {
      kind: (["rain", "ocean", "campfire", "cafe", "night"] as AmbientSettingKind[]).includes(
        ambientRaw.kind as AmbientSettingKind,
      )
        ? (ambientRaw.kind as AmbientSettingKind)
        : null,
      volume: clamp01(num(ambientRaw.volume, 0.4), 0.4),
    },
    breakMinutes: Math.min(30, Math.max(0, num(rawSettings.breakMinutes, 5))),
    autoBreak: rawSettings.autoBreak !== false,
    fxSound: rawSettings.fxSound !== false,
    chime: (["soft", "bowl", "retro", "birds"] as const).includes(rawSettings.chime as ChimeKind)
      ? (rawSettings.chime as ChimeKind)
      : "soft",
    fxVolume: Math.min(100, Math.max(0, num(rawSettings.fxVolume, 80))),
    customChime: rawSettings.customChime === true,
    batterySaver: rawSettings.batterySaver === true,
    autoSpin: rawSettings.autoSpin === true,
    navZodiac:
      typeof rawSettings.navZodiac === "string" && isValidZodiacId(rawSettings.navZodiac)
        ? rawSettings.navZodiac
        : DEFAULT_ZODIAC_ID,
    navZodiacAuto: rawSettings.navZodiacAuto === true,
    birthday:
      typeof rawSettings.birthday === "string" && /^\d{4}-\d{2}-\d{2}$/.test(rawSettings.birthday)
        ? rawSettings.birthday
        : null,
    admin: rawSettings.admin === true,
    studyMode: normalizeStudyMode(rawSettings.studyMode),
  };
  const backupRaw = obj(r.backup);
  const questsRaw = obj(r.quests);
  const raidRaw = obj(r.raid);
  const dailyBossRaw = obj(r.dailyBoss);
  const out: AppData = {
    ...(rest as Partial<AppData>),
    app: "local-task-tracker-pro",
    version: 3,
    updatedAt: typeof r.updatedAt === "string" ? r.updatedAt : base.updatedAt,
    tasks,
    game,
    timetable: tt,
    personal: ptt,
    timetableLog: Array.isArray(r.timetableLog) ? r.timetableLog : [],
    extraSchedule: normalizeExtraSchedule(r.extraSchedule),
    extraLog: Array.isArray(r.extraLog)
      ? r.extraLog.filter((k): k is string => typeof k === "string")
      : [],
    specialDays: normalizeSpecialDays(r.specialDays),
    shootingStar: normalizeShootingStar(r.shootingStar),
    avatarBase64: typeof r.avatarBase64 === "string" ? r.avatarBase64 : null,
    petState: normalizePet(r.petState),
    streak:
      r.streak && typeof r.streak === "object"
        ? {
            ...base.streak,
            ...(r.streak as Partial<StreakState>),
            freezeActive: (r.streak as Record<string, unknown>).freezeActive === true,
            today: {
              ...base.streak.today,
              ...obj((r.streak as Record<string, unknown>).today),
            },
            restDates: Array.isArray((r.streak as Record<string, unknown>).restDates)
              ? ((r.streak as Record<string, unknown>).restDates as unknown[]).filter(
                  (x) => typeof x === "string",
                )
              : [],
          }
        : { ...base.streak, freezeActive: false, restDates: [] },
    settings,
    ...extrasFrom(r),
    inventory: {
      items: { ...(obj(obj(r.inventory).items) as Record<string, number>) },
      freezes: num(obj(r.inventory).freezes, 0),
      materials: normalizeExtras(r).materials,
    },
    backup: {
      lastBackupAt: typeof backupRaw.lastBackupAt === "string" ? backupRaw.lastBackupAt : null,
      lastReminderAt:
        typeof backupRaw.lastReminderAt === "string" ? backupRaw.lastReminderAt : null,
    },
    quests: {
      date: typeof questsRaw.date === "string" ? questsRaw.date : null,
      claimed: Array.isArray(questsRaw.claimed)
        ? questsRaw.claimed.filter((x: unknown) => typeof x === "string")
        : [],
    },
    raid: {
      weekStart: typeof raidRaw.weekStart === "string" ? raidRaw.weekStart : null,
      claimed: raidRaw.claimed === true,
    },
    dailyBoss: {
      date: typeof dailyBossRaw.date === "string" ? dailyBossRaw.date : null,
      defeated: dailyBossRaw.defeated === true,
    },
    challenge: {
      date: typeof obj(r.challenge).date === "string" ? (obj(r.challenge).date as string) : null,
      claimed: obj(r.challenge).claimed === true,
    },
    interruptionLog: Array.isArray(r.interruptionLog)
      ? r.interruptionLog
          .filter(
            (x: unknown) => typeof x === "string" && !Number.isNaN(new Date(x as string).getTime()),
          )
          .slice(-1000)
      : [],
    exams: normalizeExams(r.exams),
    examScores: normalizeExamScores(r.examScores),
    templates: normalizeTemplates(r.templates),
    sessionLog: normalizeSessionLog(r.sessionLog),
    notes: normalizeNotes(r.notes),
    scratch: normalizeScratch(r.scratch),
    flashcards: normalizeFlashcards(r.flashcards),
    studyRewards: normalizeStudyRewards(r.studyRewards),
    studyHistory: normalizeStudyHistory(r.studyHistory),
    mindmaps: normalizeMindmaps(r.mindmaps),
    market: normalizeMarket(r.market),
    kingdom: normalizeKingdom(r.kingdom),
    fishCaught: Math.max(0, Math.round(num(r.fishCaught, 0))),
    fishDay: normalizeFishDay(r.fishDay),
    fishDex: normalizeFishDex(r.fishDex),
    fishInv: normalizeFishInv(r.fishInv),
    fishRod: Math.max(0, Math.min(3, Math.round(num(r.fishRod, 0)))),
    rodEnchant: normalizeRodEnchant(r.rodEnchant),
    fishReleased: Math.max(0, Math.round(num(r.fishReleased, 0))),
    conservationClaimed: Math.max(0, Math.min(3, Math.round(num(r.conservationClaimed, 0)))),
    subjects: Array.isArray(r.subjects)
      ? [
          ...new Set(
            r.subjects
              .filter((x: unknown): x is string => typeof x === "string")
              .map((x: string) => x.trim().slice(0, 24))
              .filter(Boolean),
          ),
        ].slice(0, SUBJECTS_MAX)
      : [],
    subjectCombos: normalizeSubjectCombos(obj(r.subjectCombos), r.subjects as string[]),
    weeklyGoal: {
      minutes: Math.min(10080, Math.max(0, Math.round(num(obj(r.weeklyGoal).minutes, 300)))),
      celebratedWeek:
        typeof obj(r.weeklyGoal).celebratedWeek === "string"
          ? (obj(r.weeklyGoal).celebratedWeek as string)
          : null,
    },
    subjectNotes: normalizeSubjectNotes(r.subjectNotes),
    gradeBook: normalizeGradeEntries(r.gradeBook),
    gradeExtras: normalizeGradeExtras(r.gradeExtras),
    gradeTargets: normalizeGradeTargets(r.gradeTargets),
    weekGoals: normalizeWeekGoals(r.weekGoals),
    journal: normalizeJournal(r.journal),
    petLog: normalizePetLog(r.petLog),
    workouts: normalizeWorkouts(r.workouts),
    workoutRoutines: normalizeRoutines(r.workoutRoutines),
    meditations: normalizeMeditations(r.meditations),
    fixedBlocks: normalizeFixedBlocks(r.fixedBlocks),
    ...(typeof r.lastPetReview === "string" ? { lastPetReview: r.lastPetReview } : {}),
    ...(typeof r.ownerName === "string" && r.ownerName.trim()
      ? { ownerName: r.ownerName.trim().slice(0, 30) }
      : {}),
  };
  return healPrepTaskSubjects(out);
}

/**
 * Self-heal: "Ôn: …" tasks not yet done re-read their subject from the timetable
 * slot they came from, so a bound môn lẻ (Vật lí, Lịch sử…) or a short title
 * ("N.Văn") is tagged correctly instead of missing / showing the combo.
 */
export function healPrepTaskSubjects(data: AppData): AppData {
  const slots = new Map<string, Slot>();
  for (const day of data.timetable?.days ?? []) {
    for (const s of day?.slots ?? []) slots.set(s.id, s);
  }
  if (!slots.size) return data;
  let changed = false;
  const tasks = data.tasks.map((t) => {
    if (!t.prepSlotId || t.completed || t.rewardClaimed) return t;
    const slot = slots.get(String(t.prepSlotId));
    if (!slot) return t;
    const subject = resolveBoundSubject(data.subjects, slot.mon, slot.title);
    if (!subject || subject === t.subject) return t;
    changed = true;
    return { ...t, subject };
  });
  return changed ? { ...data, tasks } : data;
}

export const NOTES_MAX = 20;

const noteDoneToday = (n: NoteItem, today: string) => n.lastDoneDate === today;

/** Counts how many routine notes are checked off for the given day. */
export function notesDoneCount(notes: NoteItem[], today = dateStr()): number {
  return notes.filter((n) => noteDoneToday(n, today)).length;
}

export function addNote(data: AppData, title: string, now = new Date()): AppData {
  const clean = title.trim().slice(0, 120);
  if (!clean || data.notes.length >= NOTES_MAX) return data;
  const note: NoteItem = {
    id: uid("note"),
    title: clean,
    lastDoneDate: null,
    createdAt: now.toISOString(),
  };
  return { ...data, notes: [...data.notes, note] };
}

/** Checks a note off for today (or unchecks it); the check itself does not touch XP, streak or coins. */
export function toggleNote(data: AppData, noteId: string, today = dateStr()): AppData {
  const notes = data.notes.map((n) =>
    n.id === noteId ? { ...n, lastDoneDate: noteDoneToday(n, today) ? null : today } : n,
  );
  return { ...data, notes };
}

export function renameNote(data: AppData, noteId: string, title: string): AppData {
  const clean = title.trim().slice(0, 120);
  if (!clean) return data;
  return {
    ...data,
    notes: data.notes.map((n) => (n.id === noteId ? { ...n, title: clean } : n)),
  };
}

export function removeNote(data: AppData, noteId: string): AppData {
  return { ...data, notes: data.notes.filter((n) => n.id !== noteId) };
}

/** Accepts any old/new JSON for the routine notes and keeps the newest 20 well-formed rows. */
export function normalizeMarket(raw: unknown): MarketState {
  if (!raw || typeof raw !== "object") return defaultMarket();
  const r = raw as Record<string, unknown>;
  const bought: MarketState["bought"] = {};
  if (r.bought && typeof r.bought === "object") {
    for (const [k, v] of Object.entries(r.bought as Record<string, unknown>)) {
      if (typeof v === "string") bought[k as keyof MarketState["bought"]] = v;
    }
  }
  const haggle: MarketState["haggle"] = {};
  if (r.haggle && typeof r.haggle === "object") {
    for (const [k, v] of Object.entries(r.haggle as Record<string, unknown>)) {
      if (!v || typeof v !== "object") continue;
      const h = v as Record<string, unknown>;
      if (typeof h.week !== "string") continue;
      const win = typeof h.win === "number" && h.win >= 0 && h.win <= 2 ? Math.floor(h.win) : 0;
      const picked =
        typeof h.picked === "number" && h.picked >= 0 && h.picked <= 2
          ? Math.floor(h.picked)
          : null;
      haggle[k] = { week: h.week, win, picked };
    }
  }
  return {
    lastWeek: typeof r.lastWeek === "string" ? r.lastWeek : null,
    bought,
    haggle,
  };
}

export function normalizeNotes(raw: unknown): NoteItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((n): n is Record<string, unknown> => !!n && typeof n === "object")
    .filter((n) => typeof n["title"] === "string" && (n["title"] as string).trim())
    .map((n) => ({
      id: typeof n["id"] === "string" ? n["id"] : uid("note"),
      title: (n["title"] as string).trim().slice(0, 120),
      lastDoneDate: typeof n["lastDoneDate"] === "string" ? n["lastDoneDate"] : null,
      createdAt: typeof n["createdAt"] === "string" ? n["createdAt"] : new Date().toISOString(),
    }))
    .slice(0, NOTES_MAX);
}

/** Keeps the last 400 focus-session entries and drops malformed rows from old files. */
const SESSION_KINDS: SessionKind[] = ["pomodoro", "warmup", "exercise", "meditation", "custom"];

function normalizeSessionLog(raw: unknown): SessionEntry[] {
  if (!Array.isArray(raw)) return [];
  const rows = raw.filter((s): s is Record<string, unknown> => !!s && typeof s === "object");
  return rows
    .filter((s) => typeof s["at"] === "string")
    .map((s) => {
      const mood = Math.min(4, Math.max(1, Math.round(num(s["mood"], 0))));
      const subject =
        typeof s["subject"] === "string" && s["subject"].trim()
          ? s["subject"].trim().slice(0, 24)
          : undefined;
      const interruptions = Math.max(0, Math.round(num(s["interruptions"], 0)));
      const rawKind = s["kind"];
      let kind: SessionKind = SESSION_KINDS.includes(rawKind as SessionKind)
        ? (rawKind as SessionKind)
        : "pomodoro";
      // Bản cũ từng ép mọi phiên thành "pomodoro" khi tải lại → khôi phục phiên tập/thiền.
      if (kind === "pomodoro" && subject === "Thể dục") kind = "exercise";
      if (kind === "pomodoro" && subject === "Thiền định") kind = "meditation";
      const taskId =
        typeof s["taskId"] === "string" && s["taskId"] ? (s["taskId"] as string) : undefined;
      return {
        at: s["at"] as string,
        minutes: num(s["minutes"], 0),
        kind,
        ...(mood >= 1 ? { mood } : {}),
        ...(subject ? { subject } : {}),
        ...(interruptions > 0 ? { interruptions } : {}),
        ...(taskId ? { taskId } : {}),
      };
    })
    .slice(-400);
}

function extrasFrom(r: unknown) {
  const { materials: _m, ...e } = normalizeExtras(r);
  return e;
}

/** Saves the 1..4 mood the user felt right after finishing a timed task; mirrors it into the session log. */
export function setTaskMood(data: AppData, taskId: string, mood: number): AppData {
  const m = Math.min(4, Math.max(1, Math.round(mood)));
  const tasks = data.tasks.map((t) => (t.id === taskId ? { ...t, mood: m } : t));
  const done = tasks.find((t) => t.id === taskId);
  const sessionLog =
    done?.completedAt && done.minutes > 0
      ? data.sessionLog.map((s) => (s.at === done.completedAt ? { ...s, mood: m } : s))
      : data.sessionLog;
  return { ...data, tasks, sessionLog };
}

/** Adds XP and handles multiple level-ups. Returns number of levels gained. */
export function addXp(game: GameState, amount: number): { game: GameState; levelsGained: number } {
  let { level, xp } = game;
  xp += amount;
  let levelsGained = 0;
  while (xp >= xpForLevel(level)) {
    xp -= xpForLevel(level);
    level += 1;
    levelsGained++;
  }
  return { game: { ...game, level, xp }, levelsGained };
}

/** Việc vặt chỉ thưởng 1–2 xu: không XP, không vé quay, không đá, không rớt nguyên liệu. */
export function choreRewardFor(minutes: number) {
  return { xp: 0, cat: minutes >= 15 ? 2 : 1, lizard: 0, spins: 0 };
}

export function rewardFor(kind: TaskKind) {
  return {
    xp: kind === "pomodoro" ? 30 : kind === "exercise" ? 15 : 10,
    cat: 1,
    lizard: kind === "pomodoro" ? 1 : 0,
    spins: 1,
  };
}

/** Completes a task once. Second call is a no-op (anti-spam). */
export interface CompleteResult {
  data: AppData;
  rewarded: boolean;
  levelsGained: number;
  drop: MaterialId | null;
  petEvolved: boolean;
  petLevels: number;
  fresh: AchievementId[];
  bossDefeated: boolean;
}

export function addMaterial(data: AppData, id: MaterialId | null, n = 1): AppData {
  if (!id) return data;
  const m = data.inventory.materials;
  return {
    ...data,
    inventory: {
      ...data.inventory,
      materials: { ...m, [id]: (m[id] ?? 0) + n },
    },
  };
}

/** Unlocks hidden achievements; rewards are claimed manually from the map. */
export function applyAchievements(
  data: AppData,
  ctx: { nightOwl?: boolean },
  now = new Date(),
): { data: AppData; fresh: AchievementId[] } {
  const r = checkAchievements(
    data.achievements,
    {
      pet: data.petState,
      nightOwl: !!ctx.nightOwl,
      streakBest: data.streak?.best ?? 0,
    },
    now,
  );
  if (!r.fresh.length) return { data, fresh: [] };
  return {
    fresh: r.fresh,
    data: {
      ...data,
      achievements: r.achievements,
      claimedAchievements: { ...r.achievements.claimed },
    },
  };
}

export function claimAchievementReward(
  data: AppData,
  id: AchievementId,
  now = new Date(),
): AppData | null {
  const achievements = claimReward(data.achievements, id, now);
  if (!achievements) return null;
  return {
    ...data,
    achievements,
    claimedAchievements: { ...achievements.claimed },
    game: { ...data.game, lizardGems: data.game.lizardGems + 10 },
  };
}

/** Completes a task once. Second call is a no-op (anti-spam). */
export function completeTask(
  data: AppData,
  taskId: string,
  now = new Date(),
  rng: () => number = Math.random,
  xpMult = 1,
  actualMinutes?: number,
): CompleteResult {
  const task = data.tasks.find((t) => t.id === taskId);
  if (!task || task.completed || task.rewardClaimed)
    return {
      data,
      rewarded: false,
      levelsGained: 0,
      drop: null,
      petEvolved: false,
      petLevels: 0,
      fresh: [],
      bossDefeated: false,
    };

  // Determine actual focus minutes spent:
  // 1. If explicitly passed (e.g. from early finish or custom override), use it.
  // 2. If task was paused early (task.remainingSeconds < task.minutes * 60 and remainingSeconds > 0),
  //    compute the elapsed minutes = (task.minutes * 60 - task.remainingSeconds) / 60.
  // 3. Otherwise default to task.minutes (e.g. natural finish at 0s or offline completion).
  let effectiveMinutes = task.minutes;
  if (typeof actualMinutes === "number" && actualMinutes >= 0) {
    effectiveMinutes = Math.round(actualMinutes);
  } else if (
    task.minutes > 0 &&
    typeof task.remainingSeconds === "number" &&
    task.remainingSeconds > 0 &&
    task.remainingSeconds < task.minutes * 60
  ) {
    const elapsedSec = task.minutes * 60 - task.remainingSeconds;
    effectiveMinutes = Math.max(1, Math.round(elapsedSec / 60));
  }

  const isChore = isChoreTask(task);
  const r = isChore ? choreRewardFor(effectiveMinutes) : rewardFor(task.kind);
  const today = dateStr(now);
  const mult = streakMultiplier(data.streak.count);
  const earned = Math.round(r.xp * mult * xpMult);
  const { game, levelsGained } = addXp(data.game, earned);
  // Daily boss: every completed (non-chore) task deals damage (5 tasks defeat it, reward once/day).
  // Chores never hit the boss, so only completed non-chore tasks of today count.
  const tasksToday =
    data.tasks.filter(
      (t) =>
        t.completed &&
        !isChoreTask(t) &&
        !!t.completedAt &&
        dateStr(new Date(t.completedAt)) === today,
    ).length + 1;
  const prevBoss: DailyBossState =
    data.dailyBoss.date === today ? data.dailyBoss : defaultDailyBoss();
  const bossDefeated =
    !isChore && !prevBoss.defeated && tasksToday * DAILY_BOSS_TASK_DAMAGE >= BOSS_MAX_HP;
  const dailyBoss: DailyBossState = {
    date: today,
    defeated: prevBoss.defeated || bossDefeated,
  };
  const gameBoss = bossDefeated ? defeatBoss(game) : game;
  const pet = addPetXp(bumpPet(data.petState, 0, 5), earned);
  const drop = isChore ? null : rollDrop(rng);
  const pomodoroPatch =
    task.kind === "pomodoro"
      ? { focusMin: effectiveMinutes, ...(effectiveMinutes > 0 ? { pomodoros: 1 } : {}) }
      : {};
  const achievements = bumpLifetime(data.achievements, {
    tasks: 1,
    ...pomodoroPatch,
  });
  // The pet journals the daily boss when it falls (level-ups/evolutions are
  // derived from the petState diff in the store, so they are not logged here).
  const petLog = bossDefeated
    ? appendPetLog(data.petLog, "boss", "⚔️ Bạn đã hạ Boss ngày! Thú cưng rất tự hào ⭐", now)
    : data.petLog;
  const base: AppData = {
    ...data,
    petLog,
    streak: recordCompletion(data.streak, today),
    petState: pet.pet,
    achievements,
    claimedAchievements: { ...achievements.claimed },
    dailyStats: bumpStats(data.dailyStats, today, {
      tasks: 1,
      ...(effectiveMinutes > 0 ? { focusMin: effectiveMinutes } : {}),
      ...(task.kind === "pomodoro" && effectiveMinutes > 0 ? { pomodoros: 1 } : {}),
    }),
    dailyBoss,
    game: {
      ...gameBoss,
      catCoins: gameBoss.catCoins + r.cat,
      lizardGems: gameBoss.lizardGems + r.lizard,
      spinTickets: gameBoss.spinTickets + r.spins,
    },
    tasks: data.tasks.map((t) =>
      t.id === taskId
        ? {
            ...t,
            completed: true,
            rewardClaimed: true,
            remainingSeconds: 0,
            completedAt: now.toISOString(),
            minutes: effectiveMinutes,
            plannedMinutes: t.plannedMinutes ?? t.minutes,
          }
        : t,
    ),
    sessionLog:
      effectiveMinutes > 0
        ? [
            ...data.sessionLog,
            {
              at: now.toISOString(),
              minutes: effectiveMinutes,
              kind: (task.kind === "pomodoro" ? "pomodoro" : "custom") as SessionKind,
              taskId: task.id,
              ...(task.subject ? { subject: task.subject } : {}),
            },
          ].slice(-400)
        : data.sessionLog,
  };
  const ach = applyAchievements(
    drop ? addMaterial(base, drop) : base,
    { nightOwl: isNightOwlHour(now) },
    now,
  );
  return {
    rewarded: true,
    levelsGained,
    drop,
    petEvolved: pet.evolved,
    petLevels: pet.levelsGained,
    fresh: ach.fresh,
    bossDefeated,
    data: ach.data,
  };
}

/**
 * Adjusts the recorded focus minutes of an already-completed task.
 * Updates task.minutes, dailyStats[date].focusMin, sessionLog, and achievements.
 */
export function adjustCompletedTaskMinutes(
  data: AppData,
  taskId: string,
  newMinutes: number,
): AppData {
  const task = data.tasks.find((t) => t.id === taskId);
  if (!task || !task.completed) return data;

  const safeNewMinutes = Math.max(1, Math.min(600, Math.round(newMinutes)));
  const oldMinutes = task.minutes;
  const diff = safeNewMinutes - oldMinutes;
  if (diff === 0) return data;

  // Stats were booked on the day the task was completed, not the day it was planned for.
  const today = task.completedAt ? dateStr(new Date(task.completedAt)) : task.date;
  const currentDayStats = data.dailyStats[today];
  const nextDailyStats = currentDayStats
    ? {
        ...data.dailyStats,
        [today]: {
          ...currentDayStats,
          focusMin: Math.max(0, (currentDayStats.focusMin ?? 0) + diff),
        },
      }
    : diff > 0
      ? bumpStats(data.dailyStats, today, { focusMin: diff })
      : data.dailyStats;

  // Update sessionLog entry matching this task
  const hasSession = data.sessionLog.some(
    (s) => s.taskId === taskId || (!!task.completedAt && s.at === task.completedAt),
  );
  const nextSessionLog = hasSession
    ? data.sessionLog.map((s) => {
        if (s.taskId === taskId || (task.completedAt && s.at === task.completedAt)) {
          return { ...s, minutes: safeNewMinutes };
        }
        return s;
      })
    : [
        ...data.sessionLog,
        {
          at: task.completedAt ?? new Date().toISOString(),
          minutes: safeNewMinutes,
          kind: (task.kind === "pomodoro" ? "pomodoro" : "custom") as SessionKind,
          taskId: task.id,
          ...(task.subject ? { subject: task.subject } : {}),
        },
      ].slice(-400);

  // Lifetime focus minutes only ever counted pomodoro tasks (see completeTask).
  const lifetime = data.achievements.lifetime;
  const nextAchievements =
    task.kind === "pomodoro"
      ? {
          ...data.achievements,
          lifetime: {
            ...lifetime,
            focusMin: Math.max(0, (lifetime.focusMin ?? 0) + diff),
          },
        }
      : data.achievements;

  const nextTasks = data.tasks.map((t) => {
    if (t.id === taskId) {
      return {
        ...t,
        minutes: safeNewMinutes,
        plannedMinutes: t.plannedMinutes ?? oldMinutes,
      };
    }
    return t;
  });

  return {
    ...data,
    tasks: nextTasks,
    dailyStats: nextDailyStats,
    sessionLog: nextSessionLog,
    achievements: nextAchievements,
  };
}

/**
 * Undo of a completion: puts the task back to unfinished and takes back what
 * completing it booked (day stats, focus session, coins, gems, tickets), so
 * completing it again does not count the minutes or pay out twice.
 * XP, pet growth and dropped materials stay (they cannot be cleanly rolled back).
 */
export function uncompleteTask(data: AppData, taskId: string, restore?: Task): AppData {
  const task = data.tasks.find((t) => t.id === taskId);
  if (!task || !task.completed) return data;
  const day = task.completedAt ? dateStr(new Date(task.completedAt)) : task.date;
  const r = isChoreTask(task) ? choreRewardFor(task.minutes) : rewardFor(task.kind);
  const cur = data.dailyStats[day];
  const dailyStats = cur
    ? {
        ...data.dailyStats,
        [day]: {
          ...cur,
          tasks: Math.max(0, cur.tasks - 1),
          focusMin: Math.max(0, cur.focusMin - Math.max(0, task.minutes)),
          pomodoros:
            task.kind === "pomodoro" && task.minutes > 0
              ? Math.max(0, cur.pomodoros - 1)
              : cur.pomodoros,
        },
      }
    : data.dailyStats;
  const planned = task.plannedMinutes ?? task.minutes;
  const back: Task = restore
    ? { ...restore, completed: false, rewardClaimed: false, completedAt: null }
    : (() => {
        const { plannedMinutes: _pm, ...rest } = task;
        return {
          ...rest,
          completed: false,
          rewardClaimed: false,
          completedAt: null,
          minutes: planned,
          remainingSeconds: planned * 60,
        };
      })();
  const g = data.game;
  return {
    ...data,
    dailyStats,
    sessionLog: data.sessionLog.filter(
      (s) => !(s.taskId === taskId || (!!task.completedAt && s.at === task.completedAt)),
    ),
    game: {
      ...g,
      catCoins: Math.max(0, g.catCoins - r.cat),
      lizardGems: Math.max(0, g.lizardGems - r.lizard),
      spinTickets: Math.max(0, g.spinTickets - r.spins),
    },
    tasks: data.tasks.map((t) => (t.id === taskId ? back : t)),
  };
}

// ---- Edit task ----
export interface TaskEdit {
  title?: string;
  kind?: TaskKind;
  minutes?: number;
  date?: string;
  remindAt?: string | null; // "HH:MM" or null to clear
  priority?: PriorityLevel | null;
  eisenhower?: EisenhowerQuadrant | null;
  notes?: string;
  subject?: string | null;
  timeRange?: string | null;
}

/** Edits an unfinished task. Completed or already-rewarded tasks are locked. Returns null when not editable. */
export function editTask(
  data: AppData,
  taskId: string,
  patch: TaskEdit,
  now = new Date(),
): AppData | null {
  const task = data.tasks.find((t) => t.id === taskId);
  if (!task || task.completed || task.rewardClaimed) return null;
  const minutes =
    patch.minutes !== undefined
      ? Math.max(0, Math.round(num(patch.minutes, task.minutes)))
      : task.minutes;
  const kind = patch.kind && KINDS.includes(patch.kind) ? patch.kind : task.kind;
  const title =
    patch.title !== undefined ? patch.title.trim() || KIND_META[kind].label : task.title;
  const date =
    typeof patch.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(patch.date)
      ? patch.date
      : task.date;
  const remindAt =
    patch.remindAt === undefined
      ? task.remindAt
      : patch.remindAt && HHMM_RE.test(patch.remindAt)
        ? patch.remindAt
        : undefined;
  const moved = date !== task.date;
  const retimed = minutes !== task.minutes || kind !== task.kind;
  return {
    ...data,
    updatedAt: now.toISOString(),
    tasks: data.tasks.map((t) => {
      if (t.id !== taskId) return t;
      const next = { ...t, title, kind, minutes, date };
      if (patch.remindAt !== undefined) {
        if (remindAt) next.remindAt = remindAt;
        else delete next.remindAt;
      }
      if (patch.priority !== undefined || patch.eisenhower !== undefined) {
        const synced =
          patch.eisenhower !== undefined
            ? syncedPriority(undefined, patch.eisenhower)
            : syncedPriority(patch.priority, undefined);
        if (synced.priority) next.priority = synced.priority;
        else delete next.priority;
        if (synced.eisenhower) next.eisenhower = synced.eisenhower;
        else delete next.eisenhower;
      }
      if (patch.notes !== undefined) {
        if (patch.notes) next.notes = patch.notes.slice(0, 2000);
        else delete next.notes;
      }
      if (patch.subject !== undefined) {
        if (patch.subject) next.subject = patch.subject;
        else delete next.subject;
      }
      if (patch.timeRange !== undefined) {
        if (patch.timeRange) next.timeRange = patch.timeRange;
        else delete next.timeRange;
      }
      // New duration or kind → restart the countdown; moving days drops the old timetable badge.
      if (retimed) {
        next.remainingSeconds = minutes * 60;
        delete next.plannedMinutes;
      }
      if (moved) {
        delete next.timeRange;
        delete next.fromSlotId;
      }
      return next;
    }),
  };
}

// ---- Water nudge (every 2 Pomodoro sessions) ----
/** True right after every 2nd finished Pomodoro of the day while the water goal is not reached (once per count). */
export function shouldNudgeWater(data: AppData, now = new Date()): boolean {
  const today = dateStr(now);
  const pomodoros = data.dailyStats[today]?.pomodoros ?? 0;
  if (pomodoros < 2 || pomodoros % 2 !== 0) return false;
  const w = data.game.water;
  const cups = w.date === today ? w.cups : 0;
  if (cups >= WATER_GOAL) return false;
  return w.lastNudgePomodoros !== pomodoros;
}

/** Marks the current Pomodoro count as already nudged so the reminder does not repeat this session. */
export function markWaterNudged(data: AppData, now = new Date()): AppData {
  const today = dateStr(now);
  const pomodoros = data.dailyStats[today]?.pomodoros ?? 0;
  const water =
    data.game.water.date === today
      ? { ...data.game.water, lastNudgePomodoros: pomodoros }
      : {
          date: today,
          cups: 0,
          rewarded: false,
          lastNudgePomodoros: pomodoros,
        };
  return { ...data, game: { ...data.game, water } };
}

/** Pet-widget Pomodoro finished: logs focus time, records a completed "Pomodoro focus" entry (no extra reward), checks Night Owl. */
export function completePomodoroSession(
  data: AppData,
  minutes: number,
  now = new Date(),
  kind: SessionKind = "pomodoro",
  interruptions = 0,
): { data: AppData; fresh: AchievementId[] } {
  const today = dateStr(now);
  const achievements = bumpLifetime(data.achievements, {
    focusMin: minutes,
    pomodoros: 1,
  });
  const record = makeTask(
    kind === "warmup" ? `Khởi động (${minutes} phút)` : `Phiên tập trung (${minutes} phút)`,
    "pomodoro",
    minutes,
    today,
    {
      completed: true,
      rewardClaimed: true,
      remainingSeconds: 0,
      completedAt: now.toISOString(),
      ...(interruptions > 0 ? { interruptions } : {}),
    },
  );
  const sessionLog = [
    ...data.sessionLog,
    ...(interruptions > 0
      ? [{ at: now.toISOString(), minutes, kind, interruptions }]
      : [{ at: now.toISOString(), minutes, kind }]),
  ].slice(-400);
  const d = {
    ...data,
    achievements,
    claimedAchievements: { ...achievements.claimed },
    dailyStats: bumpStats(data.dailyStats, dateStr(now), {
      focusMin: minutes,
      pomodoros: 1,
    }),
    tasks: [...data.tasks, record],
    sessionLog,
  };
  return applyAchievements(d, { nightOwl: isNightOwlHour(now) }, now);
}

// ---- Daily salary ----
/** Wages for simply showing up: 1 + level, capped at 15 😺/day. */
export const dailySalary = (level: number) => Math.min(15, 1 + level);

/** Pays the daily salary once per calendar day. Pure: returns the updated data. */
export function claimDailySalary(
  data: AppData,
  today = dateStr(),
): { data: AppData; coins: number } {
  if (data.game.lastSalaryDate === today) return { data, coins: 0 };
  const coins = dailySalary(data.game.level);
  return {
    data: {
      ...data,
      game: {
        ...data.game,
        catCoins: data.game.catCoins + coins,
        lastSalaryDate: today,
      },
    },
    coins,
  };
}

// ---- Daily quests & weekly raid ----
/** Claims a daily quest reward when its target is met. Resets automatically on a new day. */
export function claimQuest(
  data: AppData,
  questId: string,
  now = new Date(),
): { data: AppData; ok: boolean } {
  const today = dateStr(now);
  const quest = dailyQuests(today).find((q) => q.id === questId);
  if (!quest) return { data, ok: false };
  const claimed = data.quests.date === today ? data.quests.claimed : [];
  if (claimed.includes(questId)) return { data, ok: false };
  if (questProgress(data.dailyStats[today], quest) < quest.target) return { data, ok: false };
  return {
    ok: true,
    data: {
      ...data,
      quests: { date: today, claimed: [...claimed, questId] },
      game: {
        ...data.game,
        catCoins: data.game.catCoins + quest.reward.catCoins,
        lizardGems: data.game.lizardGems + quest.reward.lizardGems,
      },
    },
  };
}

/** Claims the weekly raid reward once the boss is defeated (coins, gems and loot materials). */
export function claimRaid(
  data: AppData,
  now = new Date(),
  rng: () => number = Math.random,
): { data: AppData; ok: boolean; drops: MaterialId[] } {
  const st = raidStatus(data.dailyStats, dateStr(now), data.raid);
  if (!st.claimable) return { data, ok: false, drops: [] };
  let next: AppData = {
    ...data,
    raid: { weekStart: st.weekStart, claimed: true },
    game: {
      ...data.game,
      catCoins: data.game.catCoins + RAID_REWARD.catCoins,
      lizardGems: data.game.lizardGems + RAID_REWARD.lizardGems,
    },
  };
  const drops: MaterialId[] = Array.from({ length: RAID_LOOT }, () => pickMaterial(rng));
  drops.forEach((d) => {
    next = addMaterial(next, d);
  });
  return { data: next, ok: true, drops };
}

// ---- Backup reminder ----
// ---- Exam countdown ----
/** Adds an exam event. No-op when the name or date is invalid. */
export function addExam(
  data: AppData,
  name: string,
  date: string,
  extra: Partial<Pick<ExamEvent, "buoi" | "gioBatDau" | "thoiGian" | "khoi" | "mon">> = {},
  now = new Date(),
): AppData {
  const clean = name.trim();
  if (!clean || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return data;
  const exam: ExamEvent = {
    id: newExamId(),
    name: clean,
    date,
    ...normalizeExamExtras(extra),
  };
  return {
    ...data,
    exams: [...data.exams, exam],
    updatedAt: now.toISOString(),
  };
}

/** Edits an exam event (name, date, session details). No-op for unknown ids or a bad date. */
export function updateExam(
  data: AppData,
  examId: string,
  patch: Partial<
    Pick<ExamEvent, "name" | "date" | "buoi" | "gioBatDau" | "thoiGian" | "khoi" | "mon">
  >,
  now = new Date(),
): AppData {
  if (!data.exams.some((e) => e.id === examId)) return data;
  if (patch.date !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(patch.date)) return data;
  if (patch.name !== undefined && !patch.name.trim()) return data;
  const extras = normalizeExamExtras(patch);
  return {
    ...data,
    exams: data.exams.map((e) => {
      if (e.id !== examId) return e;
      const out: ExamEvent = { ...e };
      if (patch.name !== undefined) out.name = patch.name.trim();
      if (patch.date !== undefined) out.date = patch.date;
      // a present-but-invalid/empty optional field clears it instead of keeping the old value
      if (patch.buoi !== undefined) {
        if (extras.buoi) out.buoi = extras.buoi;
        else delete out.buoi;
      }
      if (patch.gioBatDau !== undefined) {
        if (extras.gioBatDau) out.gioBatDau = extras.gioBatDau;
        else delete out.gioBatDau;
      }
      if (patch.thoiGian !== undefined) {
        if (extras.thoiGian) out.thoiGian = extras.thoiGian;
        else delete out.thoiGian;
      }
      if (patch.khoi !== undefined) {
        if (extras.khoi) out.khoi = extras.khoi;
        else delete out.khoi;
      }
      if (patch.mon !== undefined) {
        if (extras.mon) out.mon = extras.mon;
        else delete out.mon;
      }
      return out;
    }),
    updatedAt: now.toISOString(),
  };
}

/** Trims/validates the optional exam session fields; unknown fields are dropped. */
function normalizeExamExtras(
  extra: Partial<Pick<ExamEvent, "buoi" | "gioBatDau" | "thoiGian" | "khoi" | "mon">>,
): Partial<ExamEvent> {
  const out: Partial<ExamEvent> = {};
  const mon = typeof extra.mon === "string" ? extra.mon.trim().slice(0, 24) : undefined;
  const buoi = typeof extra.buoi === "string" ? extra.buoi.trim().slice(0, 8) : undefined;
  const thoiGian =
    typeof extra.thoiGian === "string" ? extra.thoiGian.trim().slice(0, 20) : undefined;
  const khoi = typeof extra.khoi === "string" ? extra.khoi.trim().slice(0, 20) : undefined;
  if (mon) out.mon = mon;
  if (buoi) out.buoi = buoi;
  if (typeof extra.gioBatDau === "string" && /^\d{1,2}:\d{2}$/.test(extra.gioBatDau.trim())) {
    out.gioBatDau = extra.gioBatDau.trim();
  }
  if (thoiGian) out.thoiGian = thoiGian;
  if (khoi) out.khoi = khoi;
  return out;
}

/** Removes an exam event and untags its tasks. No-op for unknown ids. */
export function removeExam(data: AppData, examId: string, now = new Date()): AppData {
  if (!data.exams.some((e) => e.id === examId)) return data;
  return {
    ...data,
    exams: data.exams.filter((e) => e.id !== examId),
    tasks: data.tasks.map((t) => (t.examId === examId ? { ...t, examId: undefined } : t)),
    updatedAt: now.toISOString(),
  };
}

/** Links/unlinks a task to an exam. No-op when examId does not exist. */
export function setTaskExam(
  data: AppData,
  taskId: string,
  examId: string | null,
  now = new Date(),
): AppData {
  if (examId && !data.exams.some((e) => e.id === examId)) return data;
  return {
    ...data,
    tasks: data.tasks.map((t) => (t.id === taskId ? { ...t, examId: examId ?? undefined } : t)),
    updatedAt: now.toISOString(),
  };
}

/** Saves a task's shape as a reusable template. No-op for blank titles or exact duplicates. */
export function saveTaskAsTemplate(
  data: AppData,
  shape: Pick<Task, "title" | "kind" | "minutes"> & { emoji?: string },
  now = new Date(),
): AppData {
  const title = shape.title.trim();
  if (!title) return data;
  if (
    data.templates.some(
      (t) => t.title === title && t.kind === shape.kind && t.minutes === shape.minutes,
    )
  )
    return data;
  const emoji = normalizeTemplateEmoji(shape.emoji);
  const template: TaskTemplate = {
    id: newTemplateId(),
    title,
    kind: shape.kind,
    minutes: shape.minutes,
    ...(emoji ? { emoji } : {}),
  };
  return {
    ...data,
    templates: [...data.templates, template],
    updatedAt: now.toISOString(),
  };
}

/** Edits a template's title/minutes/emoji. Unknown ids are a no-op; null emoji clears the custom icon. */
export function updateTemplate(
  data: AppData,
  templateId: string,
  patch: { title?: string; minutes?: number; emoji?: string | null },
  now = new Date(),
): AppData {
  const tpl = data.templates.find((t) => t.id === templateId);
  if (!tpl) return data;
  const title = typeof patch.title === "string" ? patch.title.trim().slice(0, 80) : tpl.title;
  if (!title) return data;
  const minutes =
    typeof patch.minutes === "number" && Number.isFinite(patch.minutes)
      ? Math.min(600, Math.max(0, Math.round(patch.minutes)))
      : tpl.minutes;
  const emoji = patch.emoji === null ? undefined : normalizeTemplateEmoji(patch.emoji ?? tpl.emoji);
  const next: TaskTemplate = {
    ...tpl,
    title,
    minutes,
    ...(emoji ? { emoji } : {}),
  };
  if (!emoji) delete next.emoji;
  return {
    ...data,
    templates: data.templates.map((t) => (t.id === templateId ? next : t)),
    updatedAt: now.toISOString(),
  };
}

/** Creates a task from a template for the given date. Returns null for unknown template ids. */
export function taskFromTemplate(
  data: AppData,
  templateId: string,
  date: string,
  now = new Date(),
): { data: AppData; task: Task } | null {
  const tpl = data.templates.find((t) => t.id === templateId);
  if (!tpl) return null;
  const task = makeTask(tpl.title, tpl.kind, tpl.minutes, date, {
    ...(tpl.emoji ? { emoji: tpl.emoji } : {}),
  });
  return {
    data: {
      ...data,
      tasks: [...data.tasks, task],
      updatedAt: now.toISOString(),
    },
    task,
  };
}

/** Removes a template. Existing tasks stay untouched. */
export function removeTemplate(data: AppData, templateId: string, now = new Date()): AppData {
  if (!data.templates.some((t) => t.id === templateId)) return data;
  return {
    ...data,
    templates: data.templates.filter((t) => t.id !== templateId),
    updatedAt: now.toISOString(),
  };
}

export const BACKUP_REMINDER_DAYS = 7;
const REMINDER_SNOOZE_MS = 24 * 60 * 60 * 1000;
/** True when the last backup is older than 7 days (or never) and the banner was not snoozed in the last 24h. */
export function needsBackupReminder(data: AppData, now = new Date()): boolean {
  const { lastBackupAt, lastReminderAt } = data.backup;
  const backupMs = lastBackupAt ? new Date(lastBackupAt).getTime() : NaN;
  const stale =
    !Number.isFinite(backupMs) ||
    now.getTime() - backupMs >= BACKUP_REMINDER_DAYS * 24 * 60 * 60 * 1000;
  if (!stale) return false;
  const remMs = lastReminderAt ? new Date(lastReminderAt).getTime() : NaN;
  return !Number.isFinite(remMs) || now.getTime() - remMs >= REMINDER_SNOOZE_MS;
}

/** Once per day: reset water, carry pinned tasks into today (uncompleted), check streak, pin exercise sessions. */
/**
 * "Việc cần làm" (routine notes) đã gộp vào Việc vặt: mỗi note thành một việc vặt
 * ghim, 0 phút (chỉ tick). Việc ghim tự lặp lại mỗi ngày nên giữ đúng hành vi cũ.
 */
export function foldNotesIntoChores(data: AppData, today = dateStr()): AppData {
  if (!data.notes?.length) return data;
  const existing = new Set(
    data.tasks.filter((t) => t.date === today || t.pinned).map((t) => t.title.trim().toLowerCase()),
  );
  const added: Task[] = [];
  for (const n of data.notes) {
    const key = n.title.trim().toLowerCase();
    if (!key || existing.has(key)) continue;
    existing.add(key);
    const doneToday = n.lastDoneDate === today;
    added.push(
      makeTask(n.title.trim(), "custom", 0, today, {
        pinned: true,
        chore: true,
        emoji: "🧹",
        ...(doneToday
          ? { completed: true, rewardClaimed: true, completedAt: new Date().toISOString() }
          : {}),
      }),
    );
  }
  return { ...data, notes: [], tasks: [...data.tasks, ...added] };
}

export function ensureDailyPins(data: AppData, today = dateStr()): AppData {
  let next = foldNotesIntoChores(data, today);
  // Unfinished tasks whose day has passed are cleared automatically — the day's
  // totals already live in dailyStats, so nothing is lost. Pinned tasks migrate
  // to today below; completed tasks stay as history until pruneTasks.
  const kept = next.tasks.filter((t) => t.pinned || t.completed || t.date >= today);
  if (kept.length !== next.tasks.length) next = { ...next, tasks: kept };
  if (data.game.water.date !== today) {
    next = {
      ...next,
      game: { ...next.game, water: { date: today, cups: 0, rewarded: false } },
    };
  }
  // Pinned tasks from earlier days move to today with completed = false (dedupe by title+kind, keep newest).
  // CRITICAL FIX: If today already has this task (pinned or unpinned), do not resurrect an old pinned duplicate.
  const todayExisting = new Set(
    next.tasks.filter((t) => t.date === today).map((t) => `${t.kind}|${t.title}`),
  );
  const old = next.tasks.filter((t) => t.pinned && t.date < today);
  if (old.length) {
    // repeatMask: chỉ migrate vào hôm nay khi hôm nay thuộc các thứ được chọn;
    // ngày không khớp thì giữ nguyên seed pinned để tuần sau lại xuất hiện.
    const dow = new Date(`${today}T00:00:00`).getDay();
    const repeatsToday = (t: Task) => !t.repeatMask || (t.repeatMask & (1 << dow)) !== 0;
    const keep = new Set<string>();
    [...old]
      .sort((a, b) => b.date.localeCompare(a.date))
      .forEach((t) => {
        if (!repeatsToday(t)) return;
        const k = `${t.kind}|${t.title}`;
        if (!todayExisting.has(k)) {
          todayExisting.add(k);
          keep.add(t.id);
        }
      });
    next = {
      ...next,
      tasks: next.tasks
        .filter(
          (t) =>
            !(t.pinned && t.date < today) || keep.has(t.id) || (!!t.repeatMask && !repeatsToday(t)),
        )

        .map((t) => {
          if (!keep.has(t.id)) return t;
          const restoredMinutes = t.plannedMinutes ?? t.minutes;
          const { plannedMinutes: _pm, midBreaks: _mb, ...rest } = t;
          return {
            ...rest,
            date: today,
            completed: false,
            completedAt: null,
            rewardClaimed: false,
            minutes: restoredMinutes,
            remainingSeconds: restoredMinutes * 60,
            ...(t.subtasks
              ? { subtasks: t.subtasks.map((s) => ({ ...s, completed: false })) }
              : {}),
          };
        }),
    };
  }

  // Restore planned duration on any uncompleted tasks on today that have plannedMinutes
  // (e.g. from an early finish carried over or initialized before day rollover)
  next = {
    ...next,
    tasks: next.tasks.map((t) => {
      if (!t.completed && t.plannedMinutes && t.plannedMinutes > 0) {
        const restored = t.plannedMinutes;
        const { plannedMinutes: _pm, ...rest } = t;
        return {
          ...rest,
          minutes: restored,
          remainingSeconds:
            t.remainingSeconds === t.minutes * 60 || !t.remainingSeconds
              ? restored * 60
              : t.remainingSeconds,
        };
      }
      return t;
    }),
  };
  const sc = checkStreak(next.streak, next.inventory, today);
  if (sc.streak !== next.streak) next = { ...next, streak: sc.streak, inventory: sc.inventory };
  // Pet's adventure diary for the previous day, once per new calendar day.
  if (next.lastDiaryDate !== today) {
    if (next.lastDiaryDate) {
      const y = shiftDate(today, -1);
      const entry = writeDiary(y, next.dailyStats[y], {
        petName: SPECIES[next.petState.species].name,
        freezeUsed: sc.usedFreeze,
        streakBroke: sc.broke,
      });
      next = {
        ...next,
        adventureLog: [entry, ...next.adventureLog.filter((e) => e.date !== y)].slice(0, 60),
      };
    }
    next = { ...next, lastDiaryDate: today };
  }
  // Only pin default exercise sessions on initial fresh data (lastDailyPinDate === null).
  // Once initialized, never auto-generate exercise sessions again if the user unpinned or deleted them.
  if (next.game.lastDailyPinDate === null) {
    const hasExercise = next.tasks.some(
      (t) => t.pinned && t.kind === "exercise" && t.date === today,
    );
    const pins = hasExercise
      ? []
      : Array.from({ length: EXERCISE_SESSIONS }, (_, i) =>
          makeTask(`Tập thể dục giãn cơ (5 phút) #${i + 1}`, "exercise", 5, today, {
            pinned: true,
          }),
        );
    next = {
      ...next,
      tasks: [...next.tasks, ...pins],
      game: { ...next.game, lastDailyPinDate: today },
    };
    next = pruneTasks(next, today);
  } else if (next.game.lastDailyPinDate !== today) {
    next = {
      ...next,
      game: { ...next.game, lastDailyPinDate: today },
    };
    next = pruneTasks(next, today);
  }
  return next;
}

/** Keep the data file lean: task records older than this are dropped (their day's totals live in dailyStats). */
export const TASK_MAX_AGE_DAYS = 45;
/** Absolute cap — even hot days can't balloon the file past this many task records. */
export const TASK_HARD_CAP = 600;

/** Drops stale task records: older than TASK_MAX_AGE_DAYS, then oldest-first down to TASK_HARD_CAP. Pinned and today's tasks always survive. */
export function pruneTasks(data: AppData, today = dateStr()): AppData {
  const cutoff = shiftDate(today, -TASK_MAX_AGE_DAYS);
  let tasks = data.tasks.filter((t) => t.pinned || t.date >= cutoff);
  if (tasks.length > TASK_HARD_CAP) {
    const droppable = tasks
      .filter((t) => !t.pinned && t.date < today)
      .sort((a, b) => a.date.localeCompare(b.date) || Number(a.completed) - Number(b.completed));
    const dropIds = new Set(droppable.slice(0, tasks.length - TASK_HARD_CAP).map((t) => t.id));
    tasks = tasks.filter((t) => !dropIds.has(t.id));
  }
  return tasks.length === data.tasks.length ? data : { ...data, tasks };
}

export function addWaterCup(
  data: AppData,
  now = new Date(),
): {
  data: AppData;
  goalReached: boolean;
  levelsGained: number;
  fresh: AchievementId[];
} {
  const w = data.game.water;
  if (w.cups >= WATER_GOAL) return { data, goalReached: false, levelsGained: 0, fresh: [] };
  const today = dateStr(now);
  const cups = w.cups + 1;
  let game: GameState = { ...data.game, water: { ...w, cups } };
  let levelsGained = 0;
  const step = addXp(game, 5);
  game = step.game;
  levelsGained += step.levelsGained;
  let goalReached = false;
  if (cups >= WATER_GOAL && !w.rewarded) {
    const bonus = addXp(game, 20);
    game = {
      ...bonus.game,
      catCoins: bonus.game.catCoins + 1,
      spinTickets: bonus.game.spinTickets + 1,
      water: { ...game.water, rewarded: true },
    };
    levelsGained += bonus.levelsGained;
    goalReached = true;
  }
  let next: AppData = {
    ...data,
    game,
    dailyStats: bumpStats(data.dailyStats, today, { water: 1 }),
  };
  if (goalReached) next = { ...next, achievements: recordWaterGoal(next.achievements, today) };
  const ach = applyAchievements(next, {}, now);
  return { data: ach.data, goalReached, levelsGained, fresh: ach.fresh };
}

const toMin = (hm: string) => {
  const [h, m] = hm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

const personalOf = (data: AppData, dayIndex: number): Slot[] =>
  data.personal?.days?.[dayIndex]?.slots ?? [];

/** The subject explicitly bound to a slot ("gắn môn"), when it still matches a
 * known subject. Stale bindings (subject renamed/removed) fall through to none. */
const boundSlotSubject = (data: AppData, s: Slot): string | undefined => {
  if (!s.mon) return undefined;
  return data.subjects.find((x) => x.toLowerCase() === s.mon!.toLowerCase());
};

/** Pushes personal-schedule slots whose start time has arrived (for today's weekday) into today's tasks, once per day per slot.
 * School TKB periods are display-only: they feed "Học trước cho ngày mai" but never auto-create tasks. */
export function pushDueSlots(data: AppData, now = new Date()): { data: AppData; pushed: Slot[] } {
  const today = dateStr(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const due = personalOf(data, now.getDay()).filter(
    (s) =>
      s.tracked !== false &&
      toMin(s.start) <= nowMin &&
      !data.timetableLog.includes(`${today}:p:${s.id}`),
  );
  if (!due.length) return { data, pushed: [] };
  const newTasks = due.map((s) =>
    makeTask(s.title, s.kind, s.minutes, today, {
      fromSlotId: s.id,
      timeRange: `${s.start} - ${s.end}`,
      ...(boundSlotSubject(data, s) ? { subject: boundSlotSubject(data, s) as string } : {}),
    }),
  );
  const log = [
    ...data.timetableLog.filter((k) => k >= today.slice(0, 10)),
    ...due.map((s) => `${today}:p:${s.id}`),
  ];
  return {
    data: { ...data, tasks: [...data.tasks, ...newTasks], timetableLog: log },
    pushed: due,
  };
}

export const WHEEL_PRIZES = ["+10 XP", "+2 😺", "+1 🦎", "+30 XP", "+2 🎡", "+5 😺", "+15 XP"];

/** Vòng quay mở rộng: jackpot + pity + mega cuối tuần + lượt miễn phí mỗi ngày. */
export const JACKPOT_PRIZE = "🎰 JACKPOT";
export const JACKPOT_TICKETS = 10;
export const MEGA_PRIZES = ["+20 XP", "+4 😺", "+2 🦎", "+60 XP", "+4 🎡", "+10 😺", "+80 XP"];
export const PITY_LIMIT = 25;
export type SpinMode = "normal" | "free" | "mega";
export const SPIN_COST: Record<SpinMode, number> = {
  normal: 1,
  free: 0,
  mega: 2,
};
export const FREE_SPIN_LABEL = "🎁 Lượt miễn phí";

export function applyPrize(
  game: GameState,
  prize: string,
): { game: GameState; levelsGained: number } {
  if (prize === JACKPOT_PRIZE)
    return {
      game: { ...game, spinTickets: game.spinTickets + JACKPOT_TICKETS },
      levelsGained: 0,
    };
  const n = parseInt(prize.replace(/[^0-9]/g, ""), 10) || 0;
  if (prize.includes("XP")) return addXp(game, n);
  if (prize.includes("😺"))
    return { game: { ...game, catCoins: game.catCoins + n }, levelsGained: 0 };
  if (prize.includes("🦎"))
    return {
      game: { ...game, lizardGems: game.lizardGems + n },
      levelsGained: 0,
    };
  return {
    game: { ...game, spinTickets: game.spinTickets + n },
    levelsGained: 0,
  };
}

/** Weighted roll; jackpot is rare but guaranteed once pity reaches the limit. */
export function rollWheel(
  mode: SpinMode,
  pity: number,
  rng: () => number = Math.random,
): { prize: string; jackpot: boolean } {
  if (pity >= PITY_LIMIT - 1) return { prize: JACKPOT_PRIZE, jackpot: true };
  const prizes = mode === "mega" ? MEGA_PRIZES : WHEEL_PRIZES;
  const jackpotWeight = mode === "mega" ? 0.15 : 0.07;
  const roll = rng() * (prizes.length + jackpotWeight);
  if (roll >= prizes.length) return { prize: JACKPOT_PRIZE, jackpot: true };
  return { prize: prizes[Math.floor(roll)]!, jackpot: false };
}

export function isWeekend(now = new Date()): boolean {
  const d = now.getDay();
  return d === 0 || d === 6;
}

/** Whether this spin mode is allowed right now (tickets, once-per-day free, weekend mega). */
export function canSpin(game: GameState, mode: SpinMode, now = new Date()): boolean {
  if (game.spinTickets < SPIN_COST[mode]) return false;
  if (mode === "free") return game.freeSpinDate !== dateStr(now);
  if (mode === "mega") return isWeekend(now);
  return true;
}

/** Phase 1 of a spin: consume the cost, lock the free spin, roll the prize. Caller checked canSpin. */
export function beginSpin(
  game: GameState,
  mode: SpinMode,
  now = new Date(),
  rng: () => number = Math.random,
): { game: GameState; prize: string; jackpot: boolean } {
  const { prize, jackpot } = rollWheel(mode, game.wheelPity, rng);
  const next: GameState = {
    ...game,
    spinTickets: game.spinTickets - SPIN_COST[mode],
  };
  if (mode === "free") next.freeSpinDate = dateStr(now);
  return { game: next, prize, jackpot };
}

/** Phase 2 of a spin (after the wheel animation): grant the prize and record stats/history. */
export function recordSpin(
  game: GameState,
  prize: string,
  jackpot: boolean,
  mode: SpinMode,
  at = new Date().toISOString(),
): { game: GameState; levelsGained: number } {
  const r = applyPrize(game, prize);
  return {
    levelsGained: r.levelsGained,
    game: {
      ...r.game,
      wheelPity: jackpot ? 0 : r.game.wheelPity + 1,
      totalSpins: r.game.totalSpins + 1,
      jackpotsWon: r.game.jackpotsWon + (jackpot ? 1 : 0),
      spinHistory: [{ at, prize, mode }, ...r.game.spinHistory].slice(0, 50),
    },
  };
}

/** Giá bán 1 lượt quay lấy 😺 — hơi dưới giá trị trung bình của một lượt quay thường (~8.8 😺) nên quay tay vẫn hời hơn, nhưng bán vẫn cân. */
export const SPIN_SELL_COINS = 8;

/** Bán lượt quay lấy 😺; mặc định bán toàn bộ lượt đang có. */
export function sellSpinTickets(
  game: GameState,
  count: number = game.spinTickets,
): { game: GameState; sold: number; coins: number } {
  const sold = Math.max(0, Math.min(Math.floor(count), game.spinTickets));
  if (sold === 0) return { game, sold: 0, coins: 0 };
  const coins = sold * SPIN_SELL_COINS;
  return {
    game: {
      ...game,
      spinTickets: game.spinTickets - sold,
      catCoins: game.catCoins + coins,
    },
    sold,
    coins,
  };
}

/** Danh sách lượt auto-spin được phép lúc này: miễn phí trước; cuối tuần ưu tiên MEGA theo cặp rồi phần lẻ quay thường; ngày thường giữ 2 lượt cho MEGA. */
export function autoSpinModes(
  game: GameState,
  weekend = isWeekend(),
  now = new Date(),
): SpinMode[] {
  const modes: SpinMode[] = [];
  if (canSpin(game, "free", now)) modes.push("free");
  let t = game.spinTickets;
  if (weekend) {
    while (t >= SPIN_COST.mega) {
      modes.push("mega");
      t -= SPIN_COST.mega;
    }
    while (t >= 1) {
      modes.push("normal");
      t -= 1;
    }
  } else {
    while (t > SPIN_COST.mega) {
      modes.push("normal");
      t -= 1;
    }
  }
  return modes;
}

/** "Đồng bộ nhanh lịch hôm nay": add every personal-schedule slot of today not yet in the list (school TKB stays display-only). */
export function syncTodaySlots(data: AppData, now = new Date()): { data: AppData; added: number } {
  const today = dateStr(now);
  const notPushed = (s: Slot, logKey: string) =>
    !data.timetableLog.includes(logKey) &&
    !data.tasks.some((t) => t.date === today && t.fromSlotId === s.id);
  const todo = personalOf(data, now.getDay())
    .filter((s) => s.tracked !== false && notPushed(s, `${today}:p:${s.id}`))
    .map((s) => ({ s, key: `${today}:p:${s.id}` }));
  if (!todo.length) return { data, added: 0 };
  const newTasks = todo.map(({ s }) =>
    makeTask(s.title, s.kind, s.minutes, today, {
      fromSlotId: s.id,
      timeRange: `${s.start} - ${s.end}`,
      ...(boundSlotSubject(data, s) ? { subject: boundSlotSubject(data, s) as string } : {}),
    }),
  );
  return {
    data: {
      ...data,
      tasks: [...data.tasks, ...newTasks],
      timetableLog: [...data.timetableLog, ...todo.map(({ key }) => key)],
    },
    added: todo.length,
  };
}

/** Slots starting in exactly <=5 minutes (and not yet started) today. */
export function upcomingSlots(data: AppData, now = new Date(), leadMin = 5): Slot[] {
  const nowMin = now.getHours() * 60 + now.getMinutes();
  return [
    ...(data.timetable.days[now.getDay()]?.slots ?? []),
    ...personalOf(data, now.getDay()),
  ].filter((s) => {
    const d = toMin(s.start) - nowMin;
    return d > 0 && d <= leadMin;
  });
}

/** The slot running right now (start <= now < end), or null. */
export function runningSlotToday(data: AppData, now = new Date()): Slot | null {
  const nowMin = now.getHours() * 60 + now.getMinutes();
  return (
    [...(data.timetable.days[now.getDay()]?.slots ?? []), ...personalOf(data, now.getDay())].find(
      (s) => toMin(s.start) <= nowMin && nowMin < toMin(s.end),
    ) ?? null
  );
}

/** The next timetable slot today that has not started yet, or null when the day is done. */
export function nextSlotToday(data: AppData, now = new Date()): Slot | null {
  const nowMin = now.getHours() * 60 + now.getMinutes();
  return (
    [...(data.timetable.days[now.getDay()]?.slots ?? []), ...personalOf(data, now.getDay())]
      .sort((a, b) => toMin(a.start) - toMin(b.start))
      .find((s) => toMin(s.start) > nowMin) ?? null
  );
}

// ---- Study subjects & per-subject chart ----

export const SUBJECTS_MAX = 24;
export const SUBJECT_MAX_LEN = 24;
export const UNTAGGED_LABEL = "Chưa gán";

function cleanSubjectName(v: unknown): string {
  return typeof v === "string" ? v.trim().slice(0, SUBJECT_MAX_LEN) : "";
}

/** Adds a new study subject. Returns null when the name is empty, duplicated or the list is full. */
export function addSubject(data: AppData, name: string): AppData | null {
  const n = cleanSubjectName(name);
  if (!n) return null;
  if (data.subjects.some((x) => x.toLowerCase() === n.toLowerCase())) return null;
  if (data.subjects.length >= SUBJECTS_MAX) return null;
  return { ...data, subjects: [...data.subjects, n] };
}

/** Removes a subject from the picker list. History (tasks/sessions) keeps its tag; its note is dropped. */
export function removeSubject(data: AppData, name: string): AppData {
  const withoutSubject = {
    ...data,
    subjects: data.subjects.filter((x) => x !== name),
    subjectCombos: removeSubjectFromCombos(data, name),
  };
  return removeSubjectNote(withoutSubject, name);
}

/**
 * Completely purges a subject from the app, including gradeBook, gradeExtras,
 * gradeTargets, subjectNotes, subjectCombos, and un-tags it from tasks.
 */
export function deleteSubjectCompletely(data: AppData, name: string): AppData {
  const cleanName = name.trim();
  const lower = cleanName.toLowerCase();
  const withoutCombos = removeSubjectFromCombos(data, cleanName);
  const nextTargets = { ...data.gradeTargets };
  delete nextTargets[cleanName];

  return {
    ...data,
    subjects: data.subjects.filter((s) => s.toLowerCase() !== lower),
    subjectCombos: withoutCombos,
    gradeBook: data.gradeBook.filter((e) => e.subject.toLowerCase() !== lower),
    gradeExtras: data.gradeExtras.filter((e) => e.subject.toLowerCase() !== lower),
    gradeTargets: nextTargets,
    subjectNotes: removeSubjectNote(data, cleanName).subjectNotes,
    tasks: data.tasks.map((t) => {
      if (t.subject?.toLowerCase() !== lower) return t;
      const { subject: _drop, ...rest } = t;
      return rest as Task;
    }),
  };
}

/**
 * Merges fromName into toName: migrates all grades, extras, and task tags,
 * then completely removes fromName.
 */
export function mergeSubjects(data: AppData, fromName: string, toName: string): AppData {
  const fromClean = fromName.trim();
  const toClean = toName.trim();
  const fromLower = fromClean.toLowerCase();
  const toLower = toClean.toLowerCase();
  if (!fromClean || !toClean || fromLower === toLower) return data;

  const withToSubject = data.subjects.some((s) => s.toLowerCase() === toLower)
    ? data.subjects.filter((s) => s.toLowerCase() !== fromLower)
    : [...data.subjects.filter((s) => s.toLowerCase() !== fromLower), toClean];

  const nextGradeBook = data.gradeBook.map((e) =>
    e.subject.toLowerCase() === fromLower ? { ...e, subject: toClean } : e,
  );
  const nextGradeExtras = data.gradeExtras.map((e) =>
    e.subject.toLowerCase() === fromLower ? { ...e, subject: toClean } : e,
  );
  const nextTasks = data.tasks.map((t) =>
    t.subject?.toLowerCase() === fromLower ? { ...t, subject: toClean } : t,
  );

  const nextTargets = { ...data.gradeTargets };
  if (nextTargets[fromClean] !== undefined && nextTargets[toClean] === undefined) {
    nextTargets[toClean] = nextTargets[fromClean]!;
  }
  delete nextTargets[fromClean];

  const nextNotes = { ...data.subjectNotes };
  if (nextNotes[fromClean] && !nextNotes[toClean]) {
    nextNotes[toClean] = nextNotes[fromClean]!;
  }
  delete nextNotes[fromClean];

  const withoutCombos = removeSubjectFromCombos(data, fromClean);

  return {
    ...data,
    subjects: withToSubject,
    gradeBook: nextGradeBook,
    gradeExtras: nextGradeExtras,
    gradeTargets: nextTargets,
    subjectNotes: nextNotes,
    subjectCombos: withoutCombos,
    tasks: nextTasks,
  };
}

/** Tags (or untags with null) an unfinished task with a study subject. */
export function setTaskSubject(
  data: AppData,
  taskId: string,
  subject: string | null,
): AppData | null {
  const task = data.tasks.find((t) => t.id === taskId);
  if (!task || task.completed || task.rewardClaimed) return null;
  const tag =
    subject &&
    (data.subjects.includes(subject) ||
      studySubjectOptionGroups(data.subjects).some((g) =>
        g.options.some((o) => o.value === subject),
      ))
      ? subject
      : undefined;
  return {
    ...data,
    tasks: data.tasks.map((t) => {
      if (t.id !== taskId) return t;
      if (!tag) {
        const withoutSubject = Object.fromEntries(
          Object.entries(t).filter(([k]) => k !== "subject"),
        ) as Task;
        return withoutSubject;
      }
      return { ...t, subject: tag };
    }),
  };
}

/** Records one pause/tab-escape: a timestamp for the distraction chart, and the
 * running task's counter (used by daily challenge "unbroken" via sessionLog). */
export function recordInterruption(
  data: AppData,
  taskId: string | null,
  now = new Date(),
): AppData {
  const log = [...data.interruptionLog, now.toISOString()].slice(-1000);
  if (!taskId) return { ...data, interruptionLog: log };
  return {
    ...data,
    interruptionLog: log,
    tasks: data.tasks.map((t) =>
      t.id === taskId ? { ...t, interruptions: (t.interruptions ?? 0) + 1 } : t,
    ),
  };
}

/** Claims today's random challenge once: only when its condition is met. */
export function claimChallenge(data: AppData, now = new Date()): { ok: boolean; data: AppData } {
  const today = dateStr(now);
  const def = challengeFor(today);
  if (data.challenge.date === today && data.challenge.claimed) return { ok: false, data };
  if (!challengeProgress(data, def, today).done) return { ok: false, data };
  return {
    ok: true,
    data: {
      ...data,
      challenge: { date: today, claimed: true },
      game: {
        ...data.game,
        catCoins: data.game.catCoins + def.reward.catCoins,
        lizardGems: data.game.lizardGems + def.reward.lizardGems,
      },
    },
  };
}

// ---- Priority, Eisenhower & Subtasks helpers ----

export function deduceEisenhower(
  task: Task,
  upcomingExamsList: { date: string }[] = [],
): EisenhowerQuadrant {
  if (task.eisenhower) return task.eisenhower;
  if (task.priority === "p1") return "do_first";
  if (task.priority === "p2") return "schedule";
  if (task.priority === "p4") return "dont_do";
  if (task.priority === "p3") return "delegate";
  if (task.examId) return "do_first";

  const lower = task.title.toLowerCase();
  if (
    lower.includes("gấp") ||
    lower.includes("khẩn") ||
    lower.includes("thi") ||
    lower.includes("kiểm tra") ||
    lower.includes("hạn chót") ||
    lower.includes("deadline")
  ) {
    return "do_first";
  }
  if (
    lower.includes("chơi") ||
    lower.includes("lướt") ||
    lower.includes("game") ||
    lower.includes("giải trí")
  ) {
    return "dont_do";
  }
  if (task.kind === "custom" && task.minutes === 0) return "delegate";
  if (task.kind === "pomodoro" || task.minutes >= 15) return "schedule";
  return "schedule";
}

export function addSubtask(data: AppData, taskId: string, title: string): AppData {
  const clean = title.trim().slice(0, 200);
  if (!clean) return data;
  return {
    ...data,
    tasks: data.tasks.map((t) => {
      if (t.id !== taskId) return t;
      const subtasks = t.subtasks ? [...t.subtasks] : [];
      subtasks.push({ id: uid("sub"), title: clean, completed: false });
      return { ...t, subtasks };
    }),
  };
}

export function toggleSubtask(data: AppData, taskId: string, subtaskId: string): AppData {
  return {
    ...data,
    tasks: data.tasks.map((t) => {
      if (t.id !== taskId || !t.subtasks) return t;
      return {
        ...t,
        subtasks: t.subtasks.map((s) =>
          s.id === subtaskId ? { ...s, completed: !s.completed } : s,
        ),
      };
    }),
  };
}

export function removeSubtask(data: AppData, taskId: string, subtaskId: string): AppData {
  return {
    ...data,
    tasks: data.tasks.map((t) => {
      if (t.id !== taskId || !t.subtasks) return t;
      return {
        ...t,
        subtasks: t.subtasks.filter((s) => s.id !== subtaskId),
      };
    }),
  };
}

/** Normalizes priority + quadrant so they always agree (the quadrant wins on conflict). */
export function syncedPriority(
  priority: unknown,
  eisenhower: unknown,
): { priority: PriorityLevel | undefined; eisenhower: EisenhowerQuadrant | undefined } {
  const q = ["do_first", "schedule", "delegate", "dont_do"].includes(String(eisenhower))
    ? (eisenhower as EisenhowerQuadrant)
    : undefined;
  const p = ["p1", "p2", "p3", "p4"].includes(String(priority))
    ? (priority as PriorityLevel)
    : undefined;
  if (q) return { priority: QUADRANT_PRIORITY[q], eisenhower: q };
  if (p) return { priority: p, eisenhower: PRIORITY_QUADRANT[p] };
  return { priority: undefined, eisenhower: undefined };
}

export function setTaskPriority(
  data: AppData,
  taskId: string,
  priority: PriorityLevel | undefined,
): AppData {
  return {
    ...data,
    tasks: data.tasks.map((t) => {
      if (t.id !== taskId) return t;
      const next = { ...t };
      if (priority) {
        next.priority = priority;
        next.eisenhower = PRIORITY_QUADRANT[priority];
      } else {
        delete next.priority;
        delete next.eisenhower;
      }
      return next;
    }),
  };
}

export function setTaskEisenhower(
  data: AppData,
  taskId: string,
  quadrant: EisenhowerQuadrant | undefined,
): AppData {
  return {
    ...data,
    tasks: data.tasks.map((t) => {
      if (t.id !== taskId) return t;
      const next = { ...t };
      if (quadrant) {
        next.eisenhower = quadrant;
        next.priority = QUADRANT_PRIORITY[quadrant];
      } else {
        delete next.eisenhower;
        delete next.priority;
      }
      return next;
    }),
  };
}

export function setTaskNotes(data: AppData, taskId: string, notes: string): AppData {
  return {
    ...data,
    tasks: data.tasks.map((t) => {
      if (t.id !== taskId) return t;
      const next = { ...t };
      if (notes.trim()) next.notes = notes.slice(0, 2000);
      else delete next.notes;
      return next;
    }),
  };
}

export function logWorkout(
  data: AppData,
  input: Omit<WorkoutEntry, "id" | "completedAt" | "xpEarned">,
): { data: AppData; xpEarned: number } {
  const xpEarned = workoutXp(input.minutes);
  const coinEarned = Math.max(2, Math.min(20, Math.round(input.minutes / 5)));
  const completedAt = new Date().toISOString();
  const newEntry: WorkoutEntry = {
    ...input,
    id: uid("wkt"),
    completedAt,
    xpEarned,
  };
  const nextWorkouts = [newEntry, ...(data.workouts ?? [])].slice(0, 500);

  let nextGame = {
    ...data.game,
    catCoins: data.game.catCoins + coinEarned,
  };
  const xpRes = addXp(nextGame, xpEarned);
  nextGame = xpRes.game;

  // Defeat daily boss if active
  const today = input.date;
  let dailyBoss = data.dailyBoss;
  if (data.dailyBoss.date !== today || !data.dailyBoss.defeated) {
    dailyBoss = { date: today, defeated: true };
    nextGame = defeatBoss(nextGame);
  }

  const petRes = grantPetXp(data.petState, Math.round(xpEarned * 0.8));
  const sc = checkStreak(data.streak, data.inventory, input.date);
  const activeStreak = recordCompletion(sc.streak, input.date);
  const nextDailyStats = bumpStats(data.dailyStats, input.date, {
    focusMin: input.minutes,
    tasks: 1,
  });

  // Mirror session into sessionLog for Golden Hours & Focus Journal
  const nextSessionLog: SessionEntry[] = [
    ...data.sessionLog,
    {
      at: completedAt,
      minutes: input.minutes,
      kind: "exercise" as SessionKind,
      subject: "Thể dục",
    },
  ].slice(-400);

  const next: AppData = {
    ...data,
    workouts: nextWorkouts,
    game: nextGame,
    dailyBoss,
    petState: petRes.pet,
    streak: activeStreak,
    inventory: sc.inventory,
    dailyStats: nextDailyStats,
    sessionLog: nextSessionLog,
  };

  return { data: next, xpEarned };
}

/** Một bài đã tập trong buổi: minutes = phút tập thực tế. */
export type SessionExerciseInput = RoutineExercise & { notes?: string | undefined };

/**
 * Lưu cả một buổi tập gồm nhiều bài. Mỗi bài thành một WorkoutEntry riêng
 * (cùng sessionId) để thống kê theo bài, còn lịch sử & "số buổi" gộp theo buổi.
 */
export function logWorkoutSession(
  data: AppData,
  sessionName: string,
  exercises: SessionExerciseInput[],
  date: string = dateStr(),
): { data: AppData; xpEarned: number; minutes: number; count: number } {
  const valid = exercises.filter((e) => e.title.trim() && e.minutes > 0);
  const sessionId = uid("wss");
  const name = sessionName.trim().slice(0, 60) || "Buổi tập";
  let next = data;
  let xp = 0;
  let minutes = 0;
  // logWorkout chèn bài mới lên đầu danh sách → lưu ngược để bài đầu chuỗi nằm trên cùng.
  for (const e of [...valid].reverse()) {
    const res = logWorkout(next, {
      title: e.title.trim(),
      category: e.category,
      minutes: Math.max(1, Math.round(e.minutes)),
      sets: e.sets,
      reps: e.reps,
      weightKg: e.weightKg,
      date,
      notes: e.notes,
      sessionId,
      sessionName: name,
    });
    next = res.data;
    xp += res.xpEarned;
    minutes += Math.max(1, Math.round(e.minutes));
  }
  return { data: next, xpEarned: xp, minutes, count: valid.length };
}

export function saveWorkoutRoutine(
  data: AppData,
  name: string,
  exercises: RoutineExercise[],
  id?: string,
): AppData {
  const routines = data.workoutRoutines ?? [];
  const clean = normalizeRoutines([
    { id: id ?? uid("rtn"), name, exercises, createdAt: new Date().toISOString() },
  ])[0];
  if (!clean) return data;
  const exists = routines.some((r) => r.id === clean.id);
  return {
    ...data,
    workoutRoutines: exists
      ? routines.map((r) =>
          r.id === clean.id ? { ...clean, createdAt: r.createdAt, lastUsedAt: r.lastUsedAt } : r,
        )
      : [clean, ...routines].slice(0, 50),
  };
}

export function deleteWorkoutRoutine(data: AppData, id: string): AppData {
  return { ...data, workoutRoutines: (data.workoutRoutines ?? []).filter((r) => r.id !== id) };
}

export function touchWorkoutRoutine(data: AppData, id: string): AppData {
  const now = new Date().toISOString();
  return {
    ...data,
    workoutRoutines: (data.workoutRoutines ?? []).map((r) =>
      r.id === id ? { ...r, lastUsedAt: now } : r,
    ),
  };
}

export function deleteWorkout(data: AppData, id: string): AppData {
  return {
    ...data,
    workouts: (data.workouts ?? []).filter((w) => w.id !== id),
  };
}

export function logMeditation(
  data: AppData,
  input: Omit<MeditationEntry, "id" | "completedAt" | "xpEarned">,
): { data: AppData; xpEarned: number } {
  const xpEarned = Math.max(10, Math.min(100, Math.round(input.minutes * 2)));
  const completedAt = new Date().toISOString();
  const newEntry: MeditationEntry = {
    ...input,
    id: uid("med"),
    completedAt,
    xpEarned,
  };
  const nextMeditations = [newEntry, ...(data.meditations ?? [])].slice(0, 500);

  let nextGame = data.game;
  const xpRes = addXp(nextGame, xpEarned);
  nextGame = xpRes.game;

  // Defeat daily boss if active
  const today = input.date;
  let dailyBoss = data.dailyBoss;
  if (data.dailyBoss.date !== today || !data.dailyBoss.defeated) {
    dailyBoss = { date: today, defeated: true };
    nextGame = defeatBoss(nextGame);
  }

  const bumpedPet = bumpPet(data.petState, 0, 10);
  const petRes = grantPetXp(bumpedPet, Math.round(xpEarned * 0.8));
  const sc = checkStreak(data.streak, data.inventory, input.date);
  const activeStreak = recordCompletion(sc.streak, input.date);
  const nextDailyStats = bumpStats(data.dailyStats, input.date, {
    focusMin: input.minutes,
    tasks: 1,
  });

  // Mirror session into sessionLog for Golden Hours & Focus Journal
  const nextSessionLog: SessionEntry[] = [
    ...data.sessionLog,
    {
      at: completedAt,
      minutes: input.minutes,
      kind: "meditation" as SessionKind,
      subject: "Thiền định",
    },
  ].slice(-400);

  const next: AppData = {
    ...data,
    meditations: nextMeditations,
    game: nextGame,
    dailyBoss,
    petState: petRes.pet,
    streak: activeStreak,
    inventory: sc.inventory,
    dailyStats: nextDailyStats,
    sessionLog: nextSessionLog,
  };

  return { data: next, xpEarned };
}

export function deleteMeditation(data: AppData, id: string): AppData {
  return {
    ...data,
    meditations: (data.meditations ?? []).filter((m) => m.id !== id),
  };
}

/**
 * Single source of truth for which hub a task belongs to.
 * Study = 📚 pomodoro tasks or anything tied to a subject (unless explicitly a chore).
 * Chore = everything else (custom, water, exercise reminders, explicit 🧹 chores).
 * The two sets are disjoint and together cover every task, so the Study and
 * Chores hubs can fully replace the old "Hôm nay" list without overlap.
 */
export function isChoreTask(t: Pick<Task, "chore" | "subject" | "kind">): boolean {
  if (t.chore) return true;
  return !t.subject && t.kind !== "pomodoro";
}

export function isStudyTask(t: Pick<Task, "chore" | "subject" | "kind">): boolean {
  return !isChoreTask(t);
}

/** Tasks of a given day sorted: open first, pinned first, then by reminder time. */
export function sortDayTasks<T extends Pick<Task, "completed" | "pinned" | "remindAt">>(
  tasks: T[],
): T[] {
  return [...tasks].sort(
    (a, b) =>
      Number(a.completed) - Number(b.completed) ||
      Number(!!b.pinned) - Number(!!a.pinned) ||
      (a.remindAt ?? "99:99").localeCompare(b.remindAt ?? "99:99"),
  );
}

// ---- 🎰 Sòng Bạc Hư Không ----
/** Pays the entry (1 ticket) and the bet. Caller checked cannotPlay first. */
export function startCasinoRound(data: AppData, bet: number): AppData {
  const g = data.game;
  if (g.spinTickets < CASINO_TICKET_COST || bet < 1 || bet > g.catCoins) return data;
  return {
    ...data,
    game: { ...g, spinTickets: g.spinTickets - CASINO_TICKET_COST, catCoins: g.catCoins - bet },
  };
}

/** Pays out a finished round and records it. */
export function settleCasinoRound(data: AppData, round: CasinoRound, today = dateStr()): AppData {
  const g = data.game;
  return {
    ...data,
    game: {
      ...g,
      catCoins: g.catCoins + Math.max(0, Math.floor(round.payout)),
      casino: recordRound(g.casino, round, today),
    },
  };
}

/** Free spin tickets per day (replaces the old daily free spin). `count` scales with casino building level. */
export function claimCasinoFreeTicket(data: AppData, today = dateStr(), count = 1): AppData {
  if (data.game.casino.freeTicketDate === today) return data;
  return {
    ...data,
    game: {
      ...data.game,
      spinTickets: data.game.spinTickets + Math.max(1, Math.floor(count)),
      casino: { ...data.game.casino, freeTicketDate: today },
    },
  };
}
