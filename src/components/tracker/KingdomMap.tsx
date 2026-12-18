import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useTracker } from "@/lib/tracker/store";
import {
  applyUpgrade,
  bonusLevel,
  buildingBadge,
  buildingLevel,
  canUpgrade,
  levelProgress,
  upgradeCost,
  KINGDOM_MAX_LEVEL,
  type KingdomBuildingId,
} from "@/lib/tracker/kingdom";
import { ting } from "@/lib/tracker/effects";
import { PetShop } from "./PetShop";
import { FishingSpot } from "./FishingSpot";
import { AlchemyForge } from "./AlchemyForge";
import { Casino } from "./Casino";
import { AstralObservatory } from "./AstralObservatory";
import { Warehouse } from "./Warehouse";
import { X } from "lucide-react";

/**
 * Vương quốc — NODE MAP (constellation).
 *
 * The pixel terrain map is gone: buildings are now glowing nodes on a starfield,
 * linked by animated energy lines. Nothing pans or scrolls — the whole kingdom
 * fits one screen, so there is zero repaint cost and zero lag by construction.
 */

export type KingdomBuilding =
  "castle" | "shop" | "fish" | "forge" | "casino" | "observatory" | "warehouse";

interface NodeDef {
  id: KingdomBuilding;
  icon: string;
  name: string;
  desc: string;
  x: number; // % — also the SVG viewBox coordinate (0-100 space)
  y: number;
  color: string; // accent hex for glow + ring
  edges: KingdomBuilding[];
}

const NODES: NodeDef[] = [
  {
    id: "castle",
    icon: "🏰",
    name: "Lâu đài Pet",
    desc: "Phòng pet 3D, Pomodoro & Boss",
    x: 50,
    y: 15,
    color: "#fbbf24",
    edges: ["shop", "observatory", "forge"],
  },
  {
    id: "observatory",
    icon: "🔭",
    name: "Đài Thiên Văn",
    desc: "Thời tiết & âm thanh bầu trời",
    x: 83,
    y: 30,
    color: "#7dd3fc",
    edges: ["castle", "casino", "fish"],
  },
  {
    id: "casino",
    icon: "🎰",
    name: "Sòng Bạc",
    desc: "Slots, blackjack, mines & crash",
    x: 71,
    y: 57,
    color: "#c084fc",
    edges: ["shop", "observatory", "fish"],
  },
  {
    id: "fish",
    icon: "🎣",
    name: "Bến Cá",
    desc: "Câu cá đổi 😺 & pet XP",
    x: 84,
    y: 74,
    color: "#60a5fa",
    edges: ["shop", "casino", "observatory", "warehouse"],
  },
  {
    id: "forge",
    icon: "🛖",
    name: "Lò Rèn",
    desc: "Chế tạo nguyên liệu & nâng cấp",
    x: 29,
    y: 42,
    color: "#fb923c",
    edges: ["castle", "shop"],
  },
  {
    id: "shop",
    icon: "🛒",
    name: "Chợ",
    desc: "Đồ pet, chợ xoay & tủ đồ",
    x: 36,
    y: 73,
    color: "#34d399",
    edges: ["castle", "forge", "casino", "fish", "warehouse"],
  },
  {
    id: "warehouse",
    icon: "📦",
    name: "Kho Vật Tư",
    desc: "Cá, nguyên liệu & đồ đã sắm",
    x: 56,
    y: 81,
    color: "#fbbf24",
    edges: ["fish", "shop", "forge"],
  },
];

const byId = new Map(NODES.map((n) => [n.id, n]));

/** Unique undirected edges for the SVG layer. */
const EDGES: Array<[number, number, number, number]> = (() => {
  const seen = new Set<string>();
  const out: Array<[number, number, number, number]> = [];
  for (const n of NODES) {
    for (const e of n.edges) {
      const key = [n.id, e].sort().join("-");
      if (seen.has(key)) continue;
      seen.add(key);
      const m = byId.get(e)!;
      out.push([n.x, n.y, m.x, m.y]);
    }
  }
  return out;
})();

/** Starfield painted as layered radial-gradients — zero DOM nodes. */
function useStarfield() {
  return useMemo(() => {
    const layers: string[] = [];
    for (let i = 0; i < 90; i++) {
      const x = (Math.random() * 100).toFixed(2);
      const y = (Math.random() * 100).toFixed(2);
      const r = (0.8 + Math.random() * 1.1).toFixed(1);
      const a = (0.25 + Math.random() * 0.6).toFixed(2);
      layers.push(
        `radial-gradient(circle at ${x}% ${y}%, rgba(255,255,255,${a}) 0 ${r}px, transparent ${r}px)`,
      );
    }
    // a few bigger soft nebula glows
    layers.push(
      "radial-gradient(ellipse 30% 22% at 18% 20%, rgba(99,102,241,0.16), transparent 70%)",
      "radial-gradient(ellipse 26% 20% at 82% 75%, rgba(56,189,248,0.12), transparent 70%)",
      "radial-gradient(ellipse 22% 18% at 60% 12%, rgba(192,132,252,0.10), transparent 70%)",
    );
    return layers.join(",");
  }, []);
}

export function KingdomMap({
  open,
  onOpen,
  onClose,
}: {
  open: KingdomBuilding | null;
  onOpen: (b: KingdomBuilding) => void;
  onClose: () => void;
}) {
  const [hovered, setHovered] = useState<KingdomBuilding | null>(null);
  const [selected, setSelected] = useState<KingdomBuilding | null>(null);
  const starfield = useStarfield();
  const { data, update } = useTracker();
  const active = NODES.find((n) => n.id === (hovered ?? open ?? selected)) ?? NODES[0]!;
  const activeId = active.id as KingdomBuildingId;
  const activeLevel = buildingLevel(data, activeId);
  const activeBadge = buildingBadge(data, activeId);
  const activeProg = levelProgress(data, activeId);
  const activeBonus = bonusLevel(data, activeId);
  const upgrade = canUpgrade(data, activeId);

  const doUpgrade = () => {
    let ok = false;
    update((d) => {
      const next = applyUpgrade(d, activeId);
      ok = next !== d;
      return next;
    });
    if (ok) {
      ting();
      toast.success(`⬆️ ${active.name} được nâng cấp!`);
    } else {
      toast.error(upgrade.ok ? "Không nâng cấp được" : "Chưa đủ 😺 hoặc đã đạt cấp tối đa");
    }
  };

  return (
    <div className="relative">
      {/* ======= constellation viewport ======= */}
      <div
        className="relative h-[540px] w-full overflow-hidden rounded-3xl border border-white/10 shadow-2xl"
        style={{
          background:
            "radial-gradient(ellipse 120% 90% at 50% 0%, #101a33 0%, #0a0f1f 55%, #060913 100%)",
        }}
        role="application"
        aria-label="Bản đồ Vương quốc — các điểm sáng là công trình"
      >
        {/* stars + nebulae */}
        <div className="absolute inset-0" style={{ backgroundImage: starfield }} aria-hidden />
        {/* a few twinkling sparkles for life */}
        {[
          { l: "18%", t: "22%", d: "0s" },
          { l: "63%", t: "12%", d: "-1.2s" },
          { l: "85%", t: "48%", d: "-2.4s" },
          { l: "30%", t: "60%", d: "-0.7s" },
          { l: "52%", t: "85%", d: "-1.8s" },
        ].map((s, i) => (
          <span
            key={i}
            className="absolute h-1 w-1 animate-pulse rounded-full bg-white/80"
            style={{ left: s.l, top: s.t, animationDelay: s.d, animationDuration: "3.2s" }}
            aria-hidden
          />
        ))}

        {/* energy links — viewBox 0-100 matches node % coords exactly */}
        <svg
          className="absolute inset-0 h-full w-full"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden
        >
          <defs>
            <linearGradient id="kg-edge" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#7dd3fc" stopOpacity="0.7" />
              <stop offset="100%" stopColor="#c084fc" stopOpacity="0.7" />
            </linearGradient>
          </defs>
          {EDGES.map(([x1, y1, x2, y2], i) => (
            <line
              key={i}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke="url(#kg-edge)"
              strokeWidth="0.28"
              strokeDasharray="1.6 2.2"
              strokeLinecap="round"
              className="kingdom-edge"
              opacity={0.4}
            />
          ))}
        </svg>

        {/* ======== nodes ======== */}
        {NODES.map((n) => {
          const isOpen = open === n.id;
          const isHover = hovered === n.id;
          const level = buildingLevel(data, n.id);
          const badge = buildingBadge(data, n.id);
          const strong = level >= 4;
          return (
            <button
              key={n.id}
              type="button"
              onClick={() => {
                setSelected(n.id);
                onOpen(n.id);
              }}
              onMouseEnter={() => setHovered(n.id)}
              onMouseLeave={() => {
                setHovered(null);
                setSelected(n.id); // nhớ node vừa lướt qua — panel không nhảy về mặc định
              }}
              onFocus={() => setHovered(n.id)}
              onBlur={() => {
                setHovered(null);
                setSelected(n.id);
              }}
              className="group absolute -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${n.x}%`, top: `${n.y}%` }}
              aria-label={n.name}
            >
              <span className="relative flex flex-col items-center">
                {/* glow halo */}
                <span
                  className="absolute -inset-3 rounded-full blur-xl transition-opacity duration-300"
                  style={{
                    background: `radial-gradient(circle, ${n.color}55, transparent 70%)`,
                    opacity: isOpen || isHover ? 0.9 : strong ? 0.75 : 0.4,
                  }}
                  aria-hidden
                />
                {/* level pips — one dot per level, gold at max */}
                <span className="mb-1 flex items-center gap-0.5" aria-hidden>
                  {Array.from({ length: KINGDOM_MAX_LEVEL }, (_, i) => (
                    <span
                      key={i}
                      className="h-1 w-1 rounded-full"
                      style={{
                        background:
                          i < level
                            ? level >= KINGDOM_MAX_LEVEL
                              ? "#fde047"
                              : n.color
                            : "rgba(148,163,184,0.25)",
                      }}
                    />
                  ))}
                </span>
                {/* medallion */}
                <span
                  className={`relative grid size-16 place-items-center rounded-full border-2 bg-slate-900/80 shadow-lg backdrop-blur-sm transition-all duration-200 sm:size-[72px] ${
                    isOpen || isHover ? "scale-110" : "group-hover:scale-105"
                  }`}
                  style={{
                    borderColor: n.color,
                    boxShadow: isOpen
                      ? `0 0 24px ${n.color}aa, inset 0 0 12px ${n.color}44`
                      : `0 0 12px ${n.color}55`,
                  }}
                >
                  <span className="text-3xl leading-none" aria-hidden>
                    {n.icon}
                  </span>
                  {isOpen && (
                    <span
                      className="absolute inset-0 animate-ping rounded-full border-2"
                      style={{ borderColor: n.color, animationDuration: "2.4s" }}
                      aria-hidden
                    />
                  )}
                  {/* badge — việc đáng chú ý hôm nay */}
                  {badge && (
                    <span
                      className="absolute -right-1.5 -top-1.5 z-10 grid size-5 place-items-center rounded-full border border-white/20 bg-slate-900/90 text-[11px] shadow"
                      title={badge.label}
                      aria-label={badge.label}
                    >
                      {badge.icon}
                    </span>
                  )}
                </span>
                {/* label */}
                <span
                  className={`mt-2 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide backdrop-blur-sm transition-colors ${
                    isOpen || isHover ? "text-white" : "text-slate-300/75"
                  }`}
                  style={{
                    background: isOpen || isHover ? `${n.color}33` : "rgba(10,15,31,0.55)",
                  }}
                >
                  {n.name}
                </span>
              </span>
            </button>
          );
        })}

        {/* caption bar */}
        <div className="pointer-events-none absolute bottom-3 left-1/2 z-10 flex w-max max-w-[92%] -translate-x-1/2 items-center gap-1.5 truncate rounded-full border border-white/10 bg-slate-950/70 px-4 py-1.5 text-center text-[11px] font-medium text-slate-300 backdrop-blur-md">
          <span
            className="shrink-0 rounded-full px-1.5 py-px text-[10px] font-bold"
            style={{ background: `${active.color}33`, color: active.color }}
          >
            Lv {activeLevel}
          </span>
          <span className="truncate">
            {active.name} — {active.desc}
            {activeBadge ? ` · ${activeBadge.icon} ${activeBadge.label}` : ""}
          </span>
        </div>
      </div>

      {/* ======= upgrade panel — sink 😺 vào phát triển vương quốc ======= */}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-white/10 bg-slate-900/60 px-4 py-3 backdrop-blur-sm">
        <div className="flex min-w-0 items-center gap-2">
          <span className="text-xl" aria-hidden>
            {active.icon}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-white">
              {active.name}{" "}
              <span className="text-slate-400">
                · Cấp {activeLevel}/{KINGDOM_MAX_LEVEL}
              </span>
            </p>
            <p className="text-[11px] text-slate-400">
              {activeProg.derived < 5
                ? `Hoạt động ${activeProg.points}đ — còn ${activeProg.nextAt! - activeProg.points}đ nữa lên cấp`
                : activeLevel < KINGDOM_MAX_LEVEL
                  ? "Cấp tự nhiên đã max — còn nâng thêm bằng 😺"
                  : "Công trình huyền thoại — đã max cấp"}
              {activeBonus > 0 && ` · +${activeBonus} cấp nâng cấp`}
            </p>
          </div>
        </div>
        <div className="h-1.5 min-w-24 flex-1 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{ width: `${activeProg.pct}%`, background: active.color }}
          />
        </div>
        <Button
          size="sm"
          onClick={doUpgrade}
          disabled={!upgrade.ok}
          className="shrink-0 gap-1 text-xs font-bold"
          title={
            upgrade.ok
              ? `Nâng cấp ${active.name} — tốn ${upgrade.cost} 😺`
              : upgrade.reason === "max"
                ? "Đã nâng cấp tối đa"
                : `Cần ${upgradeCost(activeBonus) ?? "?"} 😺`
          }
        >
          ⬆️ Nâng cấp{upgrade.ok ? ` · ${upgrade.cost}` : ""} 😺
        </Button>
      </div>

      {/* ======= building overlay ======= */}
      <div
        className={`absolute inset-0 z-20 ${
          open && open !== "castle" ? "flex" : "hidden"
        } items-center justify-center bg-slate-950/60 p-3 backdrop-blur-[2px] sm:p-6`}
        onClick={onClose}
        role="dialog"
        aria-modal="true"
      >
        <div
          className="relative flex max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-slate-900 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          {(() => {
            const b = NODES.find((x) => x.id === open);
            return (
              <div
                className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3"
                style={{
                  background: `linear-gradient(90deg, ${b?.color ?? "#7dd3fc"}22, transparent)`,
                }}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="text-2xl">{b?.icon ?? "🏰"}</span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-white">
                      {b?.name ?? "Vương quốc"}
                    </p>
                    <p className="truncate text-[11px] text-slate-400">{b?.desc}</p>
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 shrink-0 gap-1 text-xs text-slate-300 hover:bg-white/10 hover:text-white"
                  onClick={onClose}
                >
                  <X className="h-3.5 w-3.5" /> Bản đồ
                </Button>
              </div>
            );
          })()}
          <div className="flex-1 overflow-y-auto bg-slate-950/40 p-3 sm:p-4">
            <div className={open === "shop" ? "" : "hidden"}>
              <PetShop />
            </div>
            <div className={open === "fish" ? "" : "hidden"}>
              <FishingSpot />
            </div>
            <div className={open === "forge" ? "" : "hidden"}>
              <AlchemyForge />
            </div>
            <div className={open === "casino" ? "" : "hidden"}>
              <Casino />
            </div>
            <div className={open === "observatory" ? "" : "hidden"}>
              <AstralObservatory />
            </div>
            <div className={open === "warehouse" ? "" : "hidden"}>
              <Warehouse />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
