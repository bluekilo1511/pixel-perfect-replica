import type { Mood, Species } from "./gamify";

/**
 * PetFace painting — pure canvas, no React. The pet's real face drawn
 * Tamagotchi-style: blinking eyes, mood mouths, species features, evolution
 * sparkles. Used by the PetFace component (widget) and baked into a
 * THREE.CanvasTexture for the 3D room.
 */

export interface PetFaceOpts {
  species: Species;
  tier: number; // 0 seedling · 1 evolving · 2 final form
  mood: Mood;
}

const LOOK: Record<Species, { body: string; belly: string; ear: string; inner: string }> = {
  cat: { body: "#f4a259", belly: "#fde8c8", ear: "#f4a259", inner: "#f7c8a0" },
  lizard: { body: "#5fae62", belly: "#d9f2c7", ear: "#5fae62", inner: "#bfe8a8" },
  dog: { body: "#c98d5e", belly: "#f0d9bd", ear: "#8a5a37", inner: "#e8b48c" },
  owl: { body: "#9a7fb5", belly: "#ecdfc8", ear: "#7d6499", inner: "#d9c8ee" },
  whale: { body: "#6db3e8", belly: "#d8ecff", ear: "#6db3e8", inner: "#a8d4f5" },
};

const INK = "#3a2f2a";
const BLUSH = "#f49ac1";

function ell(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
}

function tri(ctx: CanvasRenderingContext2D, pts: Array<[number, number]>) {
  ctx.beginPath();
  ctx.moveTo(pts[0]![0], pts[0]![1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i]![0], pts[i]![1]);
  ctx.closePath();
}

function sparkle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, a: number) {
  ctx.save();
  ctx.globalAlpha = a;
  ctx.fillStyle = "#fde68a";
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
  ctx.restore();
}

function drawEars(ctx: CanvasRenderingContext2D, sp: Species, look: (typeof LOOK)[Species]) {
  switch (sp) {
    case "cat":
      for (const s of [-1, 1]) {
        tri(ctx, [
          [128 + s * 62, 108],
          [128 + s * 34, 34],
          [128 + s * 84, 66],
        ]);
        ctx.fillStyle = look.ear;
        ctx.fill();
        tri(ctx, [
          [128 + s * 60, 96],
          [128 + s * 40, 50],
          [128 + s * 76, 72],
        ]);
        ctx.fillStyle = look.inner;
        ctx.fill();
      }
      break;
    case "dog":
      for (const s of [-1, 1]) {
        ell(ctx, 128 + s * 92, 118, 20, 44, s * 0.28);
        ctx.fillStyle = look.ear;
        ctx.fill();
        ell(ctx, 128 + s * 90, 124, 11, 32, s * 0.28);
        ctx.fillStyle = look.inner;
        ctx.fill();
      }
      break;
    case "lizard": {
      // crest spikes along the top of the head
      for (let i = 0; i < 5; i++) {
        const x = 96 + i * 16;
        const h = i === 2 ? 26 : 18;
        tri(ctx, [
          [x - 7, 74 + Math.abs(i - 2) * 3],
          [x, 74 - h],
          [x + 7, 74 + Math.abs(i - 2) * 3],
        ]);
        ctx.fillStyle = look.ear;
        ctx.fill();
      }
      break;
    }
    case "owl":
      for (const s of [-1, 1]) {
        tri(ctx, [
          [128 + s * 52, 92],
          [128 + s * 40, 36],
          [128 + s * 74, 62],
        ]);
        ctx.fillStyle = look.ear;
        ctx.fill();
      }
      break;
    case "whale":
      // spout droplets above the head
      for (const [dx, dy, r, ph] of [
        [-14, -16, 7, 0],
        [0, -30, 9, 1.4],
        [14, -16, 7, 2.8],
      ] as Array<[number, number, number, number]>) {
        const lift = Math.sin(ph) * 3;
        ell(ctx, 128 + dx, 44 + dy + lift, r * 0.72, r);
        ctx.fillStyle = "#9fd0f5";
        ctx.fill();
      }
      break;
  }
}

function drawFlippers(ctx: CanvasRenderingContext2D, sp: Species, look: (typeof LOOK)[Species]) {
  if (sp !== "whale" && sp !== "lizard") return;
  for (const s of [-1, 1]) {
    ell(ctx, 128 + s * 96, 168, 14, 26, s * 0.7);
    ctx.fillStyle = look.ear;
    ctx.fill();
    ell(ctx, 128 + s * 94, 172, 8, 17, s * 0.7);
    ctx.fillStyle = look.inner;
    ctx.fill();
  }
}

/** Draws the pet in a 256×256 coordinate space. `t` seconds drives idle motion. */
export function drawPetFace(ctx: CanvasRenderingContext2D, opts: PetFaceOpts, t: number) {
  const { species, tier, mood } = opts;
  const look = LOOK[species];

  ctx.clearRect(0, 0, 256, 256);
  ctx.save();

  // idle bob + breathing
  const bob = Math.sin(t * 2.1) * 4;
  const breathe = 1 + Math.sin(t * 1.6) * 0.018;
  ctx.translate(128, 150 + bob);
  ctx.scale(breathe, breathe);
  ctx.translate(-128, -150);

  // blink: brief closed-eye window once per ~4s, phase offset per species/tier
  const period = 4.1 + (species.length % 3) * 0.7;
  const ph = (t + species.length * 1.31 + tier * 0.9) % period;
  const blink = ph > period - 0.15;

  drawEars(ctx, species, look);
  drawFlippers(ctx, species, look);

  // body blob
  ell(ctx, 128, 148, 90, 84);
  ctx.fillStyle = look.body;
  ctx.fill();
  // belly
  ell(ctx, 128, 172, 56, 46);
  ctx.fillStyle = look.belly;
  ctx.fill();

  // ---- face ----
  const eyeY = species === "owl" ? 128 : 136;
  const eyeDX = species === "owl" ? 34 : 30;
  const happy = mood === "excited";
  const sad = mood === "sulky";

  // owl face discs sit behind the eyes
  if (species === "owl") {
    for (const s of [-1, 1]) {
      ell(ctx, 128 + s * eyeDX, eyeY, 27, 29);
      ctx.fillStyle = look.inner;
      ctx.globalAlpha = 0.55;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  for (const s of [-1, 1]) {
    const ex = 128 + s * eyeDX;
    if (blink) {
      // closed eye: gentle arc
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(ex, eyeY + 4, 13, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      continue;
    }
    // sclera
    const erx = species === "owl" ? 21 : 16;
    const ery = species === "owl" ? 24 : 18;
    ell(ctx, ex, eyeY, erx, ery);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    // pupil — looks slightly toward centre-bottom, bigger when excited
    const pr = happy ? 8.5 : sad ? 5.5 : 7;
    ell(ctx, ex - s * 2, eyeY + 3, pr, pr * 1.05);
    ctx.fillStyle = INK;
    ctx.fill();
    // highlight
    ell(ctx, ex - s * 4, eyeY - 3, 2.6, 2.6);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    if (happy) {
      ell(ctx, ex + s * 3, eyeY + 6, 2, 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
    }
  }

  // owl beak
  if (species === "owl") {
    tri(ctx, [
      [122, 152],
      [134, 152],
      [128, 164],
    ]);
    ctx.fillStyle = "#e8a13c";
    ctx.fill();
  }

  // blush
  const blushA = happy ? 0.5 : sad ? 0.16 : 0.32;
  ctx.globalAlpha = blushA;
  ctx.fillStyle = BLUSH;
  for (const s of [-1, 1]) {
    ell(ctx, 128 + s * (species === "owl" ? 52 : 58), 168, 11, 6.5);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // mouth by mood
  const my = species === "owl" ? 176 : 172;
  ctx.strokeStyle = "#8a4b32";
  ctx.fillStyle = "#8a4b32";
  ctx.lineWidth = 4.5;
  ctx.lineCap = "round";
  if (happy) {
    // open smile + tongue
    ctx.beginPath();
    ctx.arc(128, my - 4, 15, Math.PI * 0.12, Math.PI * 0.88);
    ctx.closePath();
    ctx.fill();
    ell(ctx, 128, my + 7, 8, 5);
    ctx.fillStyle = "#f49ac1";
    ctx.fill();
  } else if (sad) {
    ctx.beginPath();
    ctx.arc(128, my + 16, 13, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
    // sulky brows
    ctx.lineWidth = 4;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(128 + s * eyeDX - s * 10, eyeY - 22);
      ctx.lineTo(128 + s * eyeDX + s * 8, eyeY - 16);
      ctx.stroke();
    }
  } else if (mood === "hungry") {
    // small "o" — waiting for food
    ell(ctx, 128, my + 2, 6.5, 8);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(128, my - 10, 13, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  }

  // species extras
  if (species === "cat") {
    ctx.strokeStyle = "rgba(58,47,42,0.5)";
    ctx.lineWidth = 2;
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const wx = 128 + s * 66;
        const wy = 158 + i * 9;
        ctx.beginPath();
        ctx.moveTo(wx + s * 8, wy);
        ctx.lineTo(wx + s * 20, wy - 2 + i);
        ctx.stroke();
      }
    }
  }

  // evolution glint
  if (tier >= 1) {
    const tw = 0.55 + Math.sin(t * 3.4) * 0.35;
    const spots: Array<[number, number, number]> =
      tier >= 2
        ? [
            [70, 60, 7],
            [196, 52, 6],
            [206, 120, 5],
            [52, 130, 5],
          ]
        : [
            [196, 60, 5],
            [60, 120, 4],
          ];
    spots.forEach(([x, y, r], i) =>
      sparkle(ctx, x, y, r, tw * (0.6 + 0.4 * Math.sin(t * 2 + i * 1.7))),
    );
  }
  if (tier >= 2) {
    // golden halo ring — final form
    ctx.strokeStyle = "#fbbf24";
    ctx.globalAlpha = 0.65 + Math.sin(t * 2.2) * 0.2;
    ctx.lineWidth = 4;
    ell(ctx, 128, 142, 102, 96);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  ctx.restore();
}

/** Static 256×256 canvas snapshot — used for THREE.CanvasTexture in the 3D room. */
export function petFaceCanvas(opts: PetFaceOpts, t = 2.35): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d");
  if (ctx) drawPetFace(ctx, opts, t);
  return c;
}
