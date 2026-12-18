import { useEffect, useRef } from "react";
import { drawPetFace, type PetFaceOpts } from "@/lib/tracker/petFacePaint";

export type { PetFaceOpts } from "@/lib/tracker/petFacePaint";

/**
 * PetFace — animated canvas pet (Tamagotchi-style). Painting lives in
 * petFacePaint.ts so non-React surfaces (3D texture, preview page) share it.
 */
export function PetFace({
  species,
  tier = 0,
  mood = "normal",
  size = 128,
  className,
  animated = true,
}: PetFaceOpts & { size?: number; className?: string; animated?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const optsRef = useRef<PetFaceOpts>({ species, tier, mood });
  optsRef.current = { species, tier, mood };

  useEffect(() => {
    const cv = ref.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(size * dpr);
    cv.height = Math.round(size * dpr);
    const scale = (dpr * size) / 256;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!animated || reduced) {
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      drawPetFace(ctx, optsRef.current, 2.35);
      return;
    }

    let raf = 0;
    const loop = (now: number) => {
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      drawPetFace(ctx, optsRef.current, now / 1000);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    // rAF pauses automatically in hidden tabs — nothing else to clean up.
    return () => cancelAnimationFrame(raf);
  }, [species, tier, mood, size, animated]);

  return <canvas ref={ref} style={{ width: size, height: size }} className={className} aria-hidden />;
}
