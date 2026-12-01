// ============================================================
// ঠাট্টা স্টুডিও — Phase 12: এমোট এফেক্ট (manga-style mood icons)
//
// Every icon is a pure function of (age, seed): the same beat always
// draws identical pixels — scrubbing, live playback and the MP4/GIF/
// comic exports all agree. No Math.random, no external assets.
// ============================================================

import type { EmoteName } from './types';

/** UI metadata — shared by the beat form chips and the beat list badges */
export const EMOTE_META: { id: EmoteName; emoji: string; label: string }[] = [
  { id: 'anger', emoji: '💢', label: 'রাগ' },
  { id: 'sweat', emoji: '💦', label: 'ঘাম' },
  { id: 'shock', emoji: '❗', label: 'চমক' },
  { id: 'music', emoji: '🎵', label: 'সুর' },
  { id: 'love', emoji: '❤️', label: 'ভালোবাসা' },
  { id: 'sleep', emoji: '💤', label: 'ঘুম' },
  { id: 'joy', emoji: '✨', label: 'খুশি' },
  { id: 'cry', emoji: '😢', label: 'কান্না' },
];

const EMOTE_IDS = new Set<string>(EMOTE_META.map((m) => m.id));

/** guard for data coming from old/garbage project files */
export function isEmoteName(v: unknown): v is EmoteName {
  return typeof v === 'string' && EMOTE_IDS.has(v);
}

/** deterministic string hash (character uid → stable per-actor animation) */
export function emoteSeed(uid: string): number {
  let h = 0;
  for (let i = 0; i < uid.length; i++) {
    h = (h * 31 + uid.charCodeAt(i)) | 0;
  }
  return Math.abs(h % 1000) / 1000;
}

/** soft back-out overshoot for the pop-in (0..1 in, >1 mid-curve) */
function backOut(k: number): number {
  const c = 2.0;
  const x = k - 1;
  return 1 + (c + 1) * x * x * x + c * x * x;
}

/** deterministic pseudo-random in [0,1) */
function rnd(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

// ---------- tiny shape helpers (all ~1 unit = 1 px at s = 1) ----------

function heartPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.72);
  ctx.bezierCurveTo(x - r * 1.28, y - r * 0.38, x - r * 0.62, y - r * 1.18, x, y - r * 0.36);
  ctx.bezierCurveTo(x + r * 0.62, y - r * 1.18, x + r * 1.28, y - r * 0.38, x, y + r * 0.72);
  ctx.closePath();
}

function teardropPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - r * 1.45);
  ctx.bezierCurveTo(x + r * 0.86, y - r * 0.1, x + r * 0.82, y + r * 0.72, x, y + r * 0.78);
  ctx.bezierCurveTo(x - r * 0.82, y + r * 0.72, x - r * 0.86, y - r * 0.1, x, y - r * 1.45);
  ctx.closePath();
}

function sparklePath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const inner = r * 0.32;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : inner;
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const px = x + Math.cos(a) * rad;
    const py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** manga anger vein: two crossed thick marks with a white underlay */
function drawAnger(ctx: CanvasRenderingContext2D, age: number, seed: number) {
  const wobble = Math.sin(age * 17 + seed * 9) * 0.08;
  ctx.rotate(wobble);
  const mark = (sign: number) => {
    ctx.beginPath();
    ctx.moveTo(sign * 4, -16);
    ctx.quadraticCurveTo(sign * 14, -7, sign * 7, 7);
    ctx.quadraticCurveTo(sign * 3, 14, sign * 10, 19);
    ctx.stroke();
  };
  ctx.lineCap = 'round';
  // white underlay so the icon reads on any background
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 11;
  mark(1);
  mark(-1);
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 6.5;
  mark(1);
  mark(-1);
}

/** one big sweat drop sliding down beside the head */
function drawSweat(ctx: CanvasRenderingContext2D, age: number, seed: number) {
  const slide = Math.sin(age * 2.1 + seed * 6) * 4;
  // outline
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = 6;
  teardropPath(ctx, slide, 2, 13);
  ctx.stroke();
  const g = ctx.createLinearGradient(slide, -18, slide, 14);
  g.addColorStop(0, '#7dd3fc');
  g.addColorStop(1, '#2f8fe0');
  ctx.fillStyle = g;
  teardropPath(ctx, slide, 2, 13);
  ctx.fill();
  // shine
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.beginPath();
  ctx.ellipse(slide - 4, -3, 3, 4.6, -0.5, 0, Math.PI * 2);
  ctx.fill();
}

/** burst star + bold exclamation mark, size-pulsing */
function drawShock(ctx: CanvasRenderingContext2D, age: number, seed: number) {
  const pulse = 1 + Math.sin(age * 9 + seed * 12) * 0.09;
  ctx.save();
  ctx.scale(pulse, pulse);
  // burst
  ctx.fillStyle = '#fbbf24';
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const rad = i % 2 === 0 ? 24 : 16.5;
    const a = (i / 16) * Math.PI * 2 - Math.PI / 2;
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // exclamation
  ctx.fillStyle = '#7c2d12';
  ctx.beginPath();
  ctx.roundRect(-3.4, -15, 6.8, 14, 3.4);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 8.5, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** eighth-note pair drifting up — the "singing" mood */
function drawMusic(ctx: CanvasRenderingContext2D, age: number, seed: number) {
  const note = (x: number, y: number, s: number, alpha: number) => {
    ctx.globalAlpha *= alpha;
    ctx.fillStyle = '#db2777';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(x - s * 5, y, s * 5.4, s * 4, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // stem + flag
    ctx.beginPath();
    ctx.moveTo(x - s * 0.2, y - s * 1.4);
    ctx.lineTo(x - s * 0.2, y - s * 16);
    ctx.quadraticCurveTo(x + s * 9, y - s * 15, x + s * 8.6, y - s * 7.4);
    ctx.stroke();
    ctx.globalAlpha /= alpha;
  };
  const drift = (age * 9) % 14;
  note(-12, 6 - drift, 1, 1);
  note(11, -4 - drift * 0.7, 0.78, 0.85);
}

/** two warm hearts pulsing alternately */
function drawLove(ctx: CanvasRenderingContext2D, age: number, seed: number) {
  const k1 = 1 + Math.sin(age * 5 + seed * 3) * 0.16;
  const k2 = 1 + Math.sin(age * 5 + seed * 3 + 2.1) * 0.16;
  const heart = (x: number, y: number, r: number, k: number) => {
    ctx.fillStyle = '#ef4444';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 5;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(k, k);
    heartPath(ctx, 0, 0, r);
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  };
  heart(-10, 0, 12.5, k1);
  heart(12, -8, 9, k2);
}

/** Z z z ladder drifting upward */
function drawSleep(ctx: CanvasRenderingContext2D, age: number, seed: number) {
  ctx.font = '800 21px "Hind Siliguri", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const cycle = (age * 0.55 + seed) % 1;
  const zs: [string, number, number, number][] = [
    ['z', -11, 9, 17],
    ['Z', 2, -2, 22],
    ['Z', 15, -14, 27],
  ];
  zs.forEach(([ch, x, y, size], i) => {
    const local = (cycle * 3 + i) % 3 / 3;
    ctx.save();
    ctx.globalAlpha *= 0.35 + 0.55 * (1 - local);
    ctx.translate(x + local * 7, y - local * 9);
    ctx.font = `800 ${Math.round(size * (0.9 + i * 0.18))}px "Hind Siliguri", Arial, sans-serif`;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.strokeText(ch, 0, 0);
    ctx.fillStyle = '#475569';
    ctx.fillText(ch, 0, 0);
    ctx.restore();
  });
}

/** joy sparkles twinkling around an invisible point */
function drawJoy(ctx: CanvasRenderingContext2D, age: number, seed: number) {
  const spots: [number, number, number][] = [
    [-11, -4, 11],
    [10, 2, 9],
    [1, -15, 7.5],
  ];
  spots.forEach(([x, y, r], i) => {
    const tw = 0.55 + 0.45 * Math.sin(age * 6 + i * 2.3 + seed * 10);
    ctx.save();
    ctx.globalAlpha *= Math.max(0.25, tw);
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 2.4;
    ctx.translate(x, y);
    ctx.rotate(Math.sin(age * 2 + i) * 0.25);
    sparklePath(ctx, 0, 0, r);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  });
}

/** teardrops falling one after another */
function drawCry(ctx: CanvasRenderingContext2D, age: number, seed: number) {
  for (let i = 0; i < 2; i++) {
    const cycle = ((age * 0.85 + i * 0.5 + seed) % 1);
    const y = -10 + cycle * 26;
    const alpha = Math.max(0, 1 - cycle * 0.85);
    ctx.save();
    ctx.globalAlpha *= alpha;
    const x = i === 0 ? -7 : 8;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 4.6;
    teardropPath(ctx, x, y, 8.5);
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    teardropPath(ctx, x, y, 8.5);
    ctx.fill();
    ctx.restore();
  }
}

const DRAWERS: Record<
  EmoteName,
  (ctx: CanvasRenderingContext2D, age: number, seed: number) => void
> = {
  anger: drawAnger,
  sweat: drawSweat,
  shock: drawShock,
  music: drawMusic,
  love: drawLove,
  sleep: drawSleep,
  joy: drawJoy,
  cry: drawCry,
};

/**
 * Draw one emote icon above a character's head (screen space).
 * `age` = seconds since the beat became active, `seed` = stable per-actor
 * value, `s` = character scale × camera zoom (icon grows with the actor).
 */
export function drawEmoteIcon(
  ctx: CanvasRenderingContext2D,
  emote: EmoteName,
  x: number,
  y: number,
  age: number,
  seed: number,
  s: number,
) {
  const draw = DRAWERS[emote];
  if (!draw) return;
  const popK = Math.min(1, age / 0.26);
  const pop = 0.55 + 0.45 * backOut(popK);
  const alpha = Math.min(1, age / 0.09);
  const bob = Math.sin(age * 3.1 + seed * 7) * 4;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y + bob);
  ctx.scale(s * pop, s * pop);
  draw(ctx, age, seed);
  ctx.restore();
}
