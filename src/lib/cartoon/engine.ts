// ============================================================
// ঠাট্টা স্টুডিও — Stage engine v3: parallel multi-track playback
// Canvas: 1280x720 internal resolution (also used for export)
//
// New in v3:
//  • absolute beat windows → PARALLEL tracks (multi-character scenes!)
//  • per-beat onBeatStart/onBeatEnd → overlapping voices just work
//  • deterministic walk chains: a walk starts where the previous one ended
//  • walk-target flag: drag the green flag on the stage to set destination
//  • same premium motion core: speed, easing, lip-sync, living backgrounds
// ============================================================

import {
  drawAmbient,
  FG_OVERSCAN,
  getBackgroundCanvas,
  getForegroundLayer,
  shadowTintFor,
} from './backgrounds';
import { depthAlpha, depthScale, groundYAt, worldXAt } from './depth';
import { drawCharacter } from './draw';
import { drawDecor } from './decor';
import {
  applyPoseOffsets,
  basePose,
  blendPoses,
  computePose,
  easingByName,
} from './pose';
import {
  STAGE_H,
  STAGE_W,
  type CharacterDesign,
  type EmoteName,
  type PlacedCharacter,
  type Scene,
  type SceneBeat,
  type StageCallbacks,
  type StageInteractions,
} from './types';
import { drawEmoteIcon, emoteSeed } from './emotes';
import { densityCount } from '../render-quality';

const D = Math.PI / 180;

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Sprint 7 — render quality: the stage keeps STAGE_W×STAGE_H as the logical
 * coordinate system but backs it with a HiDPI bitmap (×DPR, capped at 2) so
 * vectors, text and the procedural background stay razor sharp on retina
 * screens AND in exported video frames.
 */
const RENDER_SCALE = Math.min(
  2,
  Math.max(1, typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1),
);

/** Sprint 6 — camera state of one frame (pure function of scene time) */
interface CamState {
  zoom: number;
  cx: number;
  cy: number;
  shakeX: number;
  shakeY: number;
}

/** a character projected onto the screen for overlay drawing */
interface RenderedChar {
  uid: string;
  name: string;
  wx: number;
  gy: number;
  s: number;
  speaking: boolean;
}

/**
 * Sprint 6 — deterministic impact-shake amplitude (px) for an action at
 * local time `lt` (already speed-scaled). Slap strike, jump landing,
 * fall tip and kick whip all kick the camera — comic-book impact.
 */
function impactAmp(action: SceneBeat['action'], lt: number): number {
  const decay = (dt: number, a: number, rate: number) =>
    dt >= 0 && dt <= 0.7 ? a * Math.exp(-dt * rate) : 0;
  switch (action) {
    case 'slap':
      return decay((lt % 1.1 - 0.62) * 1.1, 9, 7);
    case 'jump':
      return decay((lt % 1.15 - 0.78) * 1.15, 7, 7);
    case 'fall':
      return decay((lt % 2.2 - 0.55) * 2.2, 8, 5);
    case 'kick':
      return decay((lt % 1.3 - 0.56) * 1.3, 5, 8);
    default:
      return 0;
  }
}

/** sequential start fallback for beats without an absolute `start` */
function seqStart(beats: SceneBeat[], i: number): number {
  let acc = 0;
  for (let j = 0; j < i; j++) acc += Math.max(0.3, beats[j].duration);
  return acc;
}

// ---------------- Sprint 10: finishing pass ----------------

/**
 * Deterministic ground-dust timing: returns the age (seconds, 0..0.55) of an
 * active impact puff at local beat time `lt`, or null when no dust now.
 * Aligned with the POSE cycles (jump lands at cyc 0.78 → lt%1.15≈0.897,
 * fall sits at cyc 0.55 → lt%2.2≈1.21, kick whip ends lt%1.3≈0.728) so the
 * puffs appear exactly on the foot/body impact — real weight, on screen.
 */
function dustAge(action: SceneBeat['action'], lt: number): number | null {
  const SPAN = 0.55;
  switch (action) {
    case 'jump': {
      let age = (lt % 1.15) - 0.897;
      if (age < 0) age += 1.15; // window wraps the cycle modulus
      return age <= SPAN ? age : null;
    }
    case 'fall': {
      let age = (lt % 2.2) - 1.21;
      if (age < 0) age += 2.2;
      return age <= SPAN ? age : null;
    }
    case 'kick': {
      let age = (lt % 1.3) - 0.728;
      if (age < 0) age += 1.3;
      return age <= SPAN ? age : null;
    }
    case 'run': {
      // every 2nd footfall lifts a light puff (stride ≈0.32s)
      const s = (lt * 3.1 * 0.5) % 1;
      return s <= SPAN ? s : null;
    }
    default:
      return null;
  }
}

/** expanding, fading dust puffs around a ground impact point */
function drawDust(ctx: CanvasRenderingContext2D, x: number, y: number, age: number, s: number) {
  const k = Math.min(1, age / 0.55);
  const fade = (1 - k) * 0.85;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + i * 0.7;
    const jitter = 0.6 + ((i * 29) % 10) / 16;
    const dist = (10 + k * 46) * jitter * s;
    const px = x + Math.cos(a) * dist;
    const py = y - 3 - Math.abs(Math.sin(a)) * dist * 0.34 - k * 10 * s;
    const r = (5 + k * 13) * s * (0.7 + ((i * 17) % 7) / 12);
    const g = ctx.createRadialGradient(px, py, r * 0.2, px, py, r);
    g.addColorStop(0, `rgba(199,181,150,${(0.32 * fade).toFixed(3)})`);
    g.addColorStop(1, 'rgba(199,181,150,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Sprint 10 — scene colour grade: one gentle soft-light wash unifies every
 * painted element under the scene's light (warm golden outdoors, cool blue
 * night, candle-warm interiors). Cached gradients; pure screen-space fill.
 */
const GRADE: Partial<Record<Scene['background'], [string, string, string]>> = {
  station: ['rgba(255, 236, 200, 0.16)', 'rgba(214, 226, 238, 0.10)', 'rgba(96, 74, 48, 0.20)'],
  cinema: ['rgba(120, 30, 46, 0.20)', 'rgba(80, 22, 34, 0.10)', 'rgba(30, 8, 12, 0.28)'],
  mela: ['rgba(255, 190, 120, 0.18)', 'rgba(226, 138, 160, 0.10)', 'rgba(112, 66, 30, 0.20)'],
  village: ['rgba(255,196,110,0.16)', 'rgba(255,222,150,0.05)', 'rgba(96,44,84,0.12)'],
  field: ['rgba(255,202,120,0.14)', 'rgba(255,228,160,0.04)', 'rgba(70,90,40,0.10)'],
  bazaar: ['rgba(255,178,96,0.14)', 'rgba(255,214,140,0.05)', 'rgba(120,52,30,0.10)'],
  river: ['rgba(255,200,120,0.10)', 'rgba(206,232,255,0.05)', 'rgba(30,62,96,0.10)'],
  pond: ['rgba(255,204,130,0.10)', 'rgba(210,235,255,0.05)', 'rgba(28,64,92,0.10)'],
  ghat: ['rgba(255,198,116,0.11)', 'rgba(208,232,255,0.05)', 'rgba(30,60,90,0.10)'],
  night: ['rgba(96,116,208,0.14)', 'rgba(60,80,160,0.06)', 'rgba(4,10,28,0.16)'],
  jungle: ['rgba(196,232,124,0.11)', 'rgba(130,205,95,0.05)', 'rgba(14,60,26,0.12)'],
  temple: ['rgba(255,168,80,0.14)', 'rgba(255,212,140,0.06)', 'rgba(92,30,20,0.12)'],
  room: ['rgba(255,190,110,0.11)', 'rgba(255,222,172,0.04)', 'rgba(72,42,26,0.11)'],
  school: ['rgba(255,192,112,0.10)', 'rgba(255,224,176,0.04)', 'rgba(66,44,28,0.10)'],
  kitchen: ['rgba(255,184,104,0.12)', 'rgba(255,218,160,0.05)', 'rgba(74,40,22,0.12)'],
  rajcourt: ['rgba(255,198,108,0.13)', 'rgba(255,224,158,0.05)', 'rgba(102,40,22,0.10)'],
};

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? cur + ' ' + w : w;
    if (ctx.measureText(test).width > maxWidth && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

/** A beat scheduled on the absolute timeline: [start, end) in seconds. */
export interface BeatWindow {
  beat: SceneBeat;
  idx: number;
  start: number;
  end: number;
}

/**
 * Pure beat-window layout — a function of (scene, audio-aware durations)
 * only. Shared by the stage engine AND the episode exporter so realtime
 * playback and MP4 export can never disagree about the timeline.
 */
export function computeBeatWindows(
  scene: Scene,
  durations: Record<string, number>,
): BeatWindow[] {
  const beats = scene.beats;
  const wins = beats.map((b, i) => {
    const start =
      typeof b.start === 'number' && b.start >= 0 ? b.start : seqStart(beats, i);
    const dur = Math.max(0.3, durations[b.id] ?? b.duration);
    return { beat: b, idx: i, start, end: start + dur } as BeatWindow;
  });
  wins.sort((a, b) => a.start - b.start || a.idx - b.idx);
  return wins;
}

/** Furthest beat end of a scene (0 for an empty scene). */
export function sceneTotalDuration(
  scene: Scene,
  durations: Record<string, number> = {},
): number {
  let total = 0;
  for (const w of computeBeatWindows(scene, durations)) {
    total = Math.max(total, w.end);
  }
  return total;
}

export class CartoonStage {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private scene: Scene | null = null;
  private designs = new Map<string, CharacterDesign>();
  private durations: Record<string, number> = {}; // beatId -> seconds (audio-aware)
  private envelopes: Record<string, number[]> = {}; // beatId -> jaw-open viseme @24fps
  private wideEnvelopes: Record<string, number[]> = {}; // beatId -> mouth-wide viseme @24fps
  private callbacks: StageCallbacks = {};
  private interactions: StageInteractions = {};
  private playing = false;
  private rate = 1;
  private sceneTime = 0;
  private animT = 0;
  private lastTs = 0;
  private raf = 0;
  /** ids of beat windows currently active (drives audio start/end diffing) */
  private activeIds = new Set<string>();
  /** the beat whose walk-target flag is editable on stage */
  private editBeatId: string | null = null;
  /** camera state of the last rendered frame (hit-tests & overlays use it) */
  private lastCam: CamState = {
    zoom: 1,
    cx: STAGE_W / 2,
    cy: STAGE_H / 2,
    shakeX: 0,
    shakeY: 0,
  };

  // selection / dragging
  private selectedUid: string | null = null;
  private dragUid: string | null = null;
  private dragMoved = false;
  private flagDrag = false;
  /** Phase 8 — active pointers for the two-finger pinch-zoom gesture */
  private pointers = new Map<number, { x: number; y: number }>();
  /** pinch session: start distance + gesture-start zoom, mid point of the fingers */
  private pinch: { d0: number; zoom: number } | null = null;
  private pinchMid: { x: number; y: number } | null = null;
  /** zoom level carried across gestures (persists until reset) */
  private pinchAccZoom = 1;
  /** Sprint 7 — while exporting, deterministic shake + overlay switches */
  private exportOpts: {
    shake: boolean;
    hideNameTags: boolean;
    hideSubs?: boolean;
    speechBubbles?: boolean;
    /** Phase 12 — custom channel watermark text during export */
    watermark?: string;
  } | null = null;
  /** Phase 11 — comic speech bubbles replace the bottom subtitle bar */
  private showBubbles = true;
  /** Phase 12 — custom channel watermark (null = studio default) */
  private watermarkText: string | null = null;
  /** cached cinematic vignette (depends only on stage size) */
  private vignette: CanvasGradient | null = null;
  /** cached scene colour-grade gradients (per background name) */
  private gradeCache = new Map<string, CanvasGradient>();

  constructor(canvas: HTMLCanvasElement, callbacks: StageCallbacks = {}) {
    this.canvas = canvas;
    canvas.width = Math.round(STAGE_W * RENDER_SCALE);
    canvas.height = Math.round(STAGE_H * RENDER_SCALE);
    // Phase 8 — the canvas runs its own two-finger pinch-zoom; without this
    // the browser would take the gesture for page zoom and send pointercancel
    this.canvas.style.touchAction = 'none';
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
    this.callbacks = callbacks;
    this.lastTs = performance.now();
    this.raf = requestAnimationFrame(this.loop);
    this.attachPointer();
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.detachPointer();
  }

  getCanvas(): HTMLCanvasElement {
    return this.canvas;
  }

  /** absolute beat windows [start,end) — export audio scheduling uses this */
  beatWindows(): { id: string; start: number; end: number }[] {
    return this.layout().map((w) => ({ id: w.beat.id, start: w.start, end: w.end }));
  }

  /**
   * Phase 2 — swap the stage's scene for deterministic EPISODE export:
   * pure render-state change (no callbacks, no seek) so the exporter can
   * walk scene-by-scene inside one renderFrame(t) call.
   */
  prepareExportScene(scene: Scene, designs: CharacterDesign[]) {
    this.scene = scene;
    this.designs = new Map(designs.map((d) => [d.id, d]));
    this.activeIds.clear();
    this.sceneTime = 0;
  }

  /**
   * Sprint 7 — render ONE deterministic frame at absolute scene time `t`
   * for the video exporter: no selection ring, no edit flag, shake on,
   * idle/ambient animations derived from `t` (identical output every run).
   */
  renderExportFrame(
    t: number,
    opts?: {
      hideNameTags?: boolean;
      hideSubs?: boolean;
      speechBubbles?: boolean;
      watermark?: string;
    },
  ) {
    // NOTE: empty scenes still render (background + characters) — an episode
    // may contain a pure establishing shot with zero beats.
    if (!this.scene) return;
    const prevSelected = this.selectedUid;
    const prevEdit = this.editBeatId;
    const prevExport = this.exportOpts;
    const prevTime = this.sceneTime;
    this.selectedUid = null;
    this.editBeatId = null;
    this.exportOpts = {
      shake: true,
      hideNameTags: !!opts?.hideNameTags,
      hideSubs: !!opts?.hideSubs,
      speechBubbles: !!opts?.speechBubbles,
      watermark: opts?.watermark,
    };
    this.sceneTime = clamp(t, 0, Math.max(0.001, this.totalDuration() - 0.001));
    this.render();
    this.selectedUid = prevSelected;
    this.editBeatId = prevEdit;
    this.exportOpts = prevExport;
    this.sceneTime = prevTime;
  }

  setCallbacks(cb: StageCallbacks) {
    this.callbacks = cb;
  }

  setInteractions(it: StageInteractions) {
    this.interactions = it;
  }

  /** Phase 8 — app-side zoom reset (the "১:১" chip): back to fit-view. */
  resetStageZoom() {
    this.pinchAccZoom = 1;
    this.pinch = null;
    this.pinchMid = null;
    this.pointers.clear();
  }

  setScene(scene: Scene, designs: CharacterDesign[]) {
    this.scene = scene;
    this.designs = new Map(designs.map((d) => [d.id, d]));
    // keep the editable walk-flag if its beat still exists and is a walk/run
    if (this.editBeatId) {
      const b = scene.beats.find((x) => x.id === this.editBeatId);
      if (!b || (b.action !== 'walk' && b.action !== 'run')) this.editBeatId = null;
    }
    if (this.scene.beats.length === 0) {
      this.sceneTime = 0;
      this.activeIds.clear();
      this.callbacks.onTime?.(0, 0);
      return;
    }
    // preserve the playhead position across scene edits (never rewind!)
    const total = this.totalDuration();
    const clamped = Math.min(this.sceneTime, Math.max(0, total - 0.001));
    if (Math.abs(clamped - this.sceneTime) > 0.001) {
      this.seek(clamped);
    } else {
      // re-sync active windows for the new layout (no audio restart)
      const active = this.activeAt(this.layout(), this.sceneTime);
      this.activeIds = new Set(active.map((w) => w.beat.id));
      this.callbacks.onTime?.(this.sceneTime, active.length);
    }
  }

  /** duration overrides per beat id (seconds) — keeps beats in sync with TTS audio */
  setDurations(map: Record<string, number>) {
    this.durations = map;
    if (!this.playing && this.sceneTime > 0) {
      const total = this.totalDuration();
      if (this.sceneTime > total) this.seek(Math.max(0, total - 0.001));
    }
  }

  /** viseme envelopes per beat id (samples at 24 fps) */
  setEnvelopes(map: Record<string, number[]>, wideMap?: Record<string, number[]>) {
    this.envelopes = map;
    this.wideEnvelopes = wideMap ?? {};
  }

  /** global playback speed 0.25..2.5 */
  setPlaybackRate(rate: number) {
    this.rate = Math.max(0.25, Math.min(2.5, rate));
  }

  getPlaybackRate() {
    return this.rate;
  }

  getSceneTime() {
    return this.sceneTime;
  }

  getTotalDuration() {
    return this.totalDuration();
  }

  isPlaying() {
    return this.playing;
  }

  setSelected(uid: string | null) {
    this.selectedUid = uid;
  }

  /** which beat's walk-target flag should be visible/draggable on stage */
  setEditBeat(beatId: string | null) {
    this.editBeatId = beatId;
  }

  /** Phase 11 — toggle comic speech bubbles on the live stage */
  setShowBubbles(on: boolean) {
    this.showBubbles = on;
  }

  /**
   * Phase 12 — custom channel watermark (e.g. "📺 গোপাল ফ্যান টিভি").
   * null restores the default studio badge. Used by the realtime
   * recorder path; the deterministic exporter overrides per frame.
   */
  setWatermarkText(text: string | null) {
    this.watermarkText = text && text.trim() ? text.trim() : null;
  }

  /**
   * Sprint 6 — cinematic camera state at scene time `t` (pure function):
   * an active shot eases zoom + focus towards a character (chest-level
   * tracking) or a fixed pan point; impacts add deterministic shake.
   */
  private cameraAt(t: number): CamState {
    let zoom = 1;
    let cx = STAGE_W / 2;
    let cy = STAGE_H / 2;
    const shots = this.scene?.camera?.shots ?? [];
    const shot = shots.find((s) => s.start <= t && t < s.end);
    if (shot) {
      const k = easingByName(shot.easing ?? 'easeInOut')(
        Math.min(1, (t - shot.start) / 0.55),
      );
      const targetZoom = Math.max(1, Math.min(2.4, shot.zoom ?? 1.3));
      zoom = 1 + (targetZoom - 1) * k;
      let fx = STAGE_W / 2;
      let fy = STAGE_H / 2;
      const placed = shot.focusUid
        ? this.scene?.characters.find((c) => c.uid === shot.focusUid)
        : undefined;
      if (placed) {
        const pos = this.charPosAt(placed.uid, t, placed);
        const dz = depthScale(pos.z);
        fx = worldXAt(pos.x, pos.z);
        fy = groundYAt(pos.z) - 118 * placed.scale * dz; // chest-level framing
      } else if (shot.panX != null) {
        fx = (shot.panX / 100) * STAGE_W;
        fy = STAGE_H * 0.62;
      }
      // keep the viewport inside the stage
      const viewW = STAGE_W / zoom;
      const viewH = STAGE_H / zoom;
      fx = Math.max(viewW / 2, Math.min(STAGE_W - viewW / 2, fx));
      fy = Math.max(viewH / 2, Math.min(STAGE_H - viewH / 2, fy));
      cx = STAGE_W / 2 + (fx - STAGE_W / 2) * k;
      cy = STAGE_H / 2 + (fy - STAGE_H / 2) * k;
    }
    // impact shake — while playing or exporting (never jitter while scrubbing)
    let shakeX = 0;
    let shakeY = 0;
    if (this.scene?.camera?.shake !== false && (this.playing || this.exportOpts?.shake)) {
      let amp = 0;
      for (const w of this.activeAt(this.layout(), t)) {
        const lt = (t - w.start) * (w.beat.speed ?? 1);
        amp = Math.max(amp, impactAmp(w.beat.action, lt));
      }
      if (amp > 0.05) {
        shakeX = Math.sin(t * 61.7) * amp;
        shakeY = Math.cos(t * 47.3) * amp * 0.6;
      }
    }
    return { zoom, cx, cy, shakeX, shakeY };
  }

  // ---------------- timeline layout ----------------

  /** All beat windows sorted by start time (parallel-safe). */
  private layout(): BeatWindow[] {
    if (!this.scene) return [];
    return computeBeatWindows(this.scene, this.durations);
  }

  private totalDuration(): number {
    let total = 0;
    for (const w of this.layout()) total = Math.max(total, w.end);
    return total;
  }

  private activeAt(wins: BeatWindow[], t: number): BeatWindow[] {
    return wins.filter((w) => w.start <= t && t < w.end);
  }

  /**
   * Where does this character stand at scene time `t` (base x px + depth z)?
   * Deterministic walk-chain: position = the destination of the latest
   * walk/run that already finished before t (so chained walks never teleport).
   * Sprint 6: the chain also carries depth (moveZ) for real 3D paths.
   */
  private charPosAt(
    uid: string,
    t: number,
    placed: PlacedCharacter,
  ): { x: number; z: number } {
    let x = (placed.x / 100) * STAGE_W;
    let z = placed.z ?? 0;
    let best: BeatWindow | null = null;
    for (const w of this.layout()) {
      if (
        w.beat.actorUid === uid &&
        (w.beat.action === 'walk' || w.beat.action === 'run') &&
        (w.beat.moveTo != null || w.beat.moveZ != null) &&
        w.end <= t + 1e-6
      ) {
        if (!best || w.end > best.end) best = w;
      }
    }
    if (best) {
      if (best.beat.moveTo != null) x = (best.beat.moveTo / 100) * STAGE_W;
      if (best.beat.moveZ != null) z = best.beat.moveZ;
    }
    return { x, z };
  }

  /** how many completed 'turn' (3D flip) beats this character finished before t */
  private turnCountAt(uid: string, t: number): number {
    let n = 0;
    for (const w of this.layout()) {
      if (
        w.beat.actorUid === uid &&
        w.beat.action === 'turn' &&
        w.end <= t + 1e-6
      ) {
        n++;
      }
    }
    return n;
  }

  private worldToScreenX(x: number): number {
    const c = this.lastCam;
    return (x - c.cx) * c.zoom + STAGE_W / 2 + c.shakeX;
  }

  private worldToScreenY(y: number): number {
    const c = this.lastCam;
    return (y - c.cy) * c.zoom + STAGE_H / 2 + c.shakeY;
  }

  // ---------------- transport ----------------

  /** Jump to an absolute scene time (works while playing or paused). */
  seek(t: number) {
    const wins = this.layout();
    if (wins.length === 0) return;
    const total = this.totalDuration();
    const clamped = clamp(t, 0, Math.max(0, total - 0.001));
    this.sceneTime = clamped;
    const active = this.activeAt(wins, clamped);
    const newIds = new Set(active.map((w) => w.beat.id));

    if (this.playing) {
      for (const id of this.activeIds) {
        if (!newIds.has(id)) {
          const w = wins.find((x) => x.beat.id === id);
          if (w) this.callbacks.onBeatEnd?.(w.beat);
        }
      }
      for (const w of active) {
        if (!this.activeIds.has(w.beat.id)) {
          this.callbacks.onBeatStart?.(w.beat, Math.max(0, clamped - w.start));
        }
      }
    }
    this.activeIds = newIds;
    this.callbacks.onTime?.(clamped, active.length);
  }

  play(): boolean {
    const wins = this.layout();
    if (wins.length === 0) return false;
    if (this.sceneTime >= this.totalDuration() - 0.02) this.sceneTime = 0;
    const active = this.activeAt(wins, this.sceneTime);
    this.playing = true;
    this.activeIds = new Set(active.map((w) => w.beat.id));
    for (const w of active) {
      this.callbacks.onBeatStart?.(w.beat, Math.max(0, this.sceneTime - w.start));
    }
    this.callbacks.onTime?.(this.sceneTime, active.length);
    return true;
  }

  pause() {
    if (!this.playing) return;
    this.playing = false;
    const wins = this.layout();
    for (const id of this.activeIds) {
      const w = wins.find((x) => x.beat.id === id);
      if (w) this.callbacks.onBeatEnd?.(w.beat);
    }
    this.activeIds = new Set();
  }

  stop() {
    this.pause();
    this.sceneTime = 0;
    this.callbacks.onTime?.(0, 0);
  }

  // ---------------- pointer interactions ----------------

  private canvasX(e: PointerEvent): number {
    const rect = this.canvas.getBoundingClientRect();
    return ((e.clientX - rect.left) / rect.width) * STAGE_W;
  }

  private canvasY(e: PointerEvent): number {
    const rect = this.canvas.getBoundingClientRect();
    return ((e.clientY - rect.top) / rect.height) * STAGE_H;
  }

  /** screen position of the editable walk-target flag, or null when not shown */
  private flagScreenPos(): { x: number; y: number } | null {
    if (this.playing || !this.editBeatId || !this.scene) return null;
    const beat = this.scene.beats.find((b) => b.id === this.editBeatId);
    if (!beat) return null;
    if (beat.action !== 'walk' && beat.action !== 'run') return null;
    if (beat.moveTo == null) return null;
    const z = beat.moveZ ?? 0;
    return {
      x: this.worldToScreenX(worldXAt((beat.moveTo / 100) * STAGE_W, z)),
      y: this.worldToScreenY(groundYAt(z)),
    };
  }

  private overFlag(x: number, y: number): boolean {
    const f = this.flagScreenPos();
    if (!f) return false;
    return Math.abs(x - f.x) <= 30 && y >= f.y - 92 && y <= f.y + 18;
  }

  private hitCharacter(x: number, y: number): PlacedCharacter | null {
    if (!this.scene) return null;
    const t = this.sceneTime;
    for (let i = this.scene.characters.length - 1; i >= 0; i--) {
      const c = this.scene.characters[i];
      const pos = this.charPosAt(c.uid, t, c);
      const dz = depthScale(pos.z);
      const wx = worldXAt(pos.x, pos.z);
      const gy = groundYAt(pos.z);
      const s = c.scale * dz;
      if (Math.abs(x - wx) < 60 * s && y > gy - 245 * s && y < gy + 14) {
        return c;
      }
    }
    return null;
  }

  private attachPointer() {
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('pointercancel', this.onPointerUp);
  }

  private detachPointer() {
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointercancel', this.onPointerUp);
  }

  private onPointerDown = (e: PointerEvent) => {
    const x = this.canvasX(e);
    const y = this.canvasY(e);
    this.pointers.set(e.pointerId, { x, y });
    // Phase 8 — second finger → pinch-zoom takes over (cancels any drag)
    if (this.pointers.size >= 2) {
      const pts = [...this.pointers.values()];
      const [a, b] = pts;
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      this.pinch = { d0: d, zoom: this.pinchAccZoom };
      this.pinchMid = {
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
      };
      this.dragUid = null;
      this.flagDrag = false;
      return;
    }
    // walk-target flag has priority
    if (this.overFlag(x, y)) {
      this.flagDrag = true;
      this.canvas.setPointerCapture(e.pointerId);
      this.interactions.onDragTarget?.(clamp((x / STAGE_W) * 100, 4, 96));
      this.canvas.style.cursor = 'ew-resize';
      return;
    }
    const hit = this.hitCharacter(x, y);
    if (hit) {
      this.dragUid = hit.uid;
      this.dragMoved = false;
      this.selectedUid = hit.uid;
      this.canvas.setPointerCapture(e.pointerId);
      this.interactions.onPick?.(hit.uid);
    } else {
      this.selectedUid = null;
      this.interactions.onPick?.(null);
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    const x = this.canvasX(e);
    const y = this.canvasY(e);
    if (this.pointers.has(e.pointerId)) {
      this.pointers.set(e.pointerId, { x, y });
    }
    // Phase 8 — pinch-zoom: report cumulative zoom + midpoint pan to the app
    if (this.pinch && this.pointers.size >= 2 && this.pinchMid) {
      const pts = [...this.pointers.values()];
      const [a, b] = pts;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const zoom = clamp((this.pinch.zoom * (d / this.pinch.d0)) || 1, 1, 3);
      this.pinchAccZoom = zoom;
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      this.interactions.onPinch?.({
        zoom,
        panX: mid.x - this.pinchMid.x,
        panY: mid.y - this.pinchMid.y,
      });
      return;
    }
    if (this.flagDrag) {
      this.interactions.onDragTarget?.(clamp((x / STAGE_W) * 100, 4, 96));
      this.canvas.style.cursor = 'ew-resize';
      return;
    }
    if (this.dragUid) {
      this.dragMoved = true;
      const pct = clamp((x / STAGE_W) * 100, 4, 96);
      this.interactions.onDrag?.(this.dragUid, pct);
      this.canvas.style.cursor = 'grabbing';
      return;
    }
    if (this.overFlag(x, y)) {
      this.canvas.style.cursor = 'ew-resize';
      return;
    }
    const hit = this.hitCharacter(x, y);
    this.canvas.style.cursor = hit ? 'grab' : 'default';
  };

  private onPointerUp = (e: PointerEvent) => {
    this.pointers.delete(e.pointerId);
    if (this.pinch && this.pointers.size < 2) {
      this.pinch = null;
      this.pinchMid = null;
      this.canvas.style.cursor = 'default';
      return;
    }
    if (this.flagDrag) {
      try {
        this.canvas.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      this.flagDrag = false;
      const pct = clamp((this.canvasX(e) / STAGE_W) * 100, 4, 96);
      this.interactions.onDragTargetEnd?.(pct);
      this.canvas.style.cursor = 'default';
      return;
    }
    if (this.dragUid) {
      try {
        this.canvas.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      const pct = clamp((this.canvasX(e) / STAGE_W) * 100, 4, 96);
      if (this.dragMoved) this.interactions.onDragEnd?.(this.dragUid, pct);
      this.dragUid = null;
      this.canvas.style.cursor = 'grab';
    }
  };

  // ---------------- main loop ----------------

  private loop = (ts: number) => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.1, (ts - this.lastTs) / 1000);
    this.lastTs = ts;
    this.animT += dt * this.rate;

    if (this.playing && this.scene && this.scene.beats.length > 0) {
      this.sceneTime += dt * this.rate;
      const wins = this.layout();
      const total = this.totalDuration();
      if (this.sceneTime >= total) {
        this.sceneTime = total;
        const stillActive = wins.filter((w) => this.activeIds.has(w.beat.id));
        for (const w of stillActive) this.callbacks.onBeatEnd?.(w.beat);
        this.activeIds.clear();
        this.playing = false;
        this.callbacks.onTime?.(this.sceneTime, 0);
        this.callbacks.onFinish?.();
      } else {
        const active = this.activeAt(wins, this.sceneTime);
        const newIds = new Set(active.map((w) => w.beat.id));
        for (const id of this.activeIds) {
          if (!newIds.has(id)) {
            const w = wins.find((x) => x.beat.id === id);
            if (w) this.callbacks.onBeatEnd?.(w.beat);
          }
        }
        for (const w of active) {
          if (!this.activeIds.has(w.beat.id)) {
            this.callbacks.onBeatStart?.(w.beat, Math.max(0, this.sceneTime - w.start));
          }
        }
        this.activeIds = newIds;
        this.callbacks.onTime?.(this.sceneTime, active.length);
      }
    }

    this.render();
  };

  // ---------------- rendering ----------------

  private render() {
    const ctx = this.ctx;
    // Sprint 7 — logical coordinate system on a HiDPI bitmap
    ctx.setTransform(RENDER_SCALE, 0, 0, RENDER_SCALE, 0, 0);
    ctx.clearRect(0, 0, STAGE_W, STAGE_H);

    if (!this.scene || this.scene.beats.length === 0) {
      // empty stage splash
      ctx.fillStyle = '#fff7ed';
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);
      ctx.fillStyle = '#9a3412';
      ctx.font = '700 42px "Hind Siliguri", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ঠাট্টা স্টুডিও', STAGE_W / 2, STAGE_H / 2 - 20);
      ctx.font = '500 26px "Hind Siliguri", sans-serif';
      ctx.fillStyle = '#c2410c';
      ctx.fillText(
        'ক্যারেক্টার বসিয়ে কার্টুন বানানো শুরু করুন',
        STAGE_W / 2,
        STAGE_H / 2 + 28,
      );
      return;
    }

    const t = this.sceneTime;
    const inScene = this.playing || t > 0;
    const wins = this.layout();
    const active = inScene ? this.activeAt(wins, t) : [];
    const cam = this.cameraAt(t);
    this.lastCam = cam;

    // one active window per actor (latest start wins)
    const activeByActor = new Map<string, BeatWindow>();
    for (const w of active) {
      const prev = activeByActor.get(w.beat.actorUid);
      if (!prev || w.start > prev.start) activeByActor.set(w.beat.actorUid, w);
    }

    // ----- cinematic camera transform (zoom + pan + impact shake) -----
    ctx.save();
    ctx.translate(STAGE_W / 2 + cam.shakeX, STAGE_H / 2 + cam.shakeY);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.cx, -cam.cy);

    // background with subtle parallax (oversized so panning never shows edges)
    try {
      const px = (cam.cx - STAGE_W / 2) * 0.12;
      const py = (cam.cy - STAGE_H / 2) * 0.12;
      ctx.drawImage(
        getBackgroundCanvas(this.scene.background),
        -64 + px,
        -36 + py,
        STAGE_W * 1.1,
        STAGE_H * 1.1,
      );
    } catch {
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(-100, -100, STAGE_W + 200, STAGE_H + 200);
    }

    // living background layer (clouds, fireflies, shimmer…)
    // during export use scene time so every render is identical
    try {
      drawAmbient(ctx, this.scene.background, this.exportOpts ? t : this.animT);
    } catch {
      /* ambient is decorative — never break the stage */
    }

    // Phase 5 — decor layer BEHIND the actors (z >= 0), depth-projected
    const et = this.exportOpts ? t : this.animT;
    this.drawDecorLayer(ctx, et, true);

    const rendered: RenderedChar[] = [];
    /** Sprint 10 — queued ground-dust puffs this frame */
    const dusts: { x: number; y: number; age: number; s: number }[] = [];

    for (const placed of this.scene.characters) {
      const design = this.designs.get(placed.designId);
      if (!design) continue;

      const w = inScene ? (activeByActor.get(placed.uid) ?? null) : null;
      const pos = this.charPosAt(placed.uid, inScene ? t : 0, placed);
      let baseX = pos.x;
      let z = pos.z;
      let flip =
        placed.flip !==
        (this.turnCountAt(placed.uid, inScene ? t : 0) % 2 === 1);
      let pose = basePose();
      let localT = this.exportOpts ? t : this.animT;
      let extraScaleX = 1;

      if (w) {
        const beat = w.beat;
        const beatElapsed = Math.max(0, t - w.start);
        const speed = clamp(beat.speed ?? 1, 0.25, 2.5);
        localT = beatElapsed * speed;
        // Sprint 8: 'turn' now has a real pose (anticipation → pivot →
        // settle) instead of an idle fallback — the engine's scaleX squash
        // + facing swap below completes the pseudo-3D spin.
        pose = computePose(beat.action, localT, beat.text.trim().length > 0);

        // Phase 3 — two-action blending: a secondary gesture rides on top
        // of the primary action (walk + wave, run + point…). Slightly
        // faster local clock keeps the blend from looking bolted-on.
        if (beat.action2 && beat.action2 !== 'idle') {
          pose = blendPoses(
            pose,
            computePose(beat.action2, localT * 1.25, false),
            0.55,
          );
        }
        // Phase 3 — pose editor hand offsets (joint fine-tuning)
        if (beat.poseOffset) {
          pose = applyPoseOffsets(pose, beat.poseOffset);
        }

        // ---- real viseme lip-sync: audio envelopes drive the mouth ----
        const env = this.envelopes[beat.id];
        const wideEnv = this.wideEnvelopes[beat.id];
        if (env && env.length > 0 && beat.text.trim().length > 0) {
          const fi = beatElapsed * 24;
          const i0 = Math.max(0, Math.min(env.length - 1, Math.floor(fi)));
          const i1 = Math.max(0, Math.min(env.length - 1, i0 + 1));
          const frac = fi - Math.floor(fi);
          const amp = lerp(env[i0], env[i1], frac);
          pose.mouthOpen = Math.max(0.06, Math.min(1, 0.12 + amp * 1.05));
          // “ee/ai” viseme widens the mouth horizontally when present
          if (wideEnv && wideEnv.length > 0) {
            const w0 = wideEnv[Math.max(0, Math.min(wideEnv.length - 1, Math.floor(fi)))];
            const w1 =
              wideEnv[Math.max(0, Math.min(wideEnv.length - 1, Math.floor(fi) + 1))] ?? w0;
            pose.mouthWide = 0.18 + lerp(w0, w1, frac) * 0.82;
          } else {
            pose.mouthWide = 0.25 + amp * 0.35;
          }
          // tiny speech head-bob for liveliness
          pose.headNod += (amp - 0.35) * 2.2;
        }

        if (
          (beat.action === 'walk' || beat.action === 'run') &&
          (beat.moveTo != null || beat.moveZ != null)
        ) {
          const dur = Math.max(0.3, w.end - w.start);
          const progress = Math.min(1, beatElapsed / dur);
          const eased = easingByName(beat.easing ?? 'easeInOut', beat.customEasing)(
            progress,
          );
          const from = this.charPosAt(placed.uid, w.start, placed);
          const targetX =
            beat.moveTo != null ? (beat.moveTo / 100) * STAGE_W : from.x;
          const targetZ = beat.moveZ != null ? beat.moveZ : from.z;
          baseX = lerp(from.x, targetX, eased);
          z = lerp(from.z, targetZ, eased);
          // Phase 3 — motion paths: the ROUTE bends while the destination
          // stays exact (sin vanishes at both ends, so chains still align)
          if (beat.pathStyle === 'arc') {
            z += Math.sin(progress * Math.PI) * 90; // swings deeper mid-way
          } else if (beat.pathStyle === 'sCurve') {
            z += Math.sin(progress * Math.PI * 2) * 55; // near-far-near weave
          }
          if (beat.moveTo != null) flip = targetX < from.x;
        }

        if (beat.action === 'turn') {
          // 3D perspective flip: squash through zero, swap facing at midpoint
          const k = Math.min(1, beatElapsed / 0.7);
          const e = easingByName('easeInOut')(k);
          extraScaleX = Math.max(0.08, Math.abs(Math.cos(e * Math.PI)));
          flip = k >= 0.5 ? !placed.flip : placed.flip;
        }
      } else {
        pose = computePose('idle', localT, false);
      }

      // ----- pseudo-3D projection: scale, ground line, atmospheric haze -----
      const dz = depthScale(z);
      const gy = groundYAt(z);
      const wx = worldXAt(baseX, z);
      const s = placed.scale * dz;

      ctx.save();
      ctx.globalAlpha = depthAlpha(z);
      ctx.translate(wx, gy);
      ctx.scale((flip ? -1 : 1) * s * extraScaleX, s);
      drawCharacter(
        ctx,
        design,
        pose,
        localT,
        placed.prop ?? 'none',
        shadowTintFor(this.scene.background),
      );
      ctx.restore();

      // Sprint 10 — ground dust on impacts (jump land, fall sit, kick, run)
      const da = w ? dustAge(w.beat.action, localT) : null;
      if (da != null) dusts.push({ x: wx, y: gy, age: da, s });

      rendered.push({ uid: placed.uid, name: design.name, wx, gy, s, speaking: !!w });
    }

    // impact dust — under the foreground frame, right on the ground plane
    for (const d of dusts) drawDust(ctx, d.x, d.y, d.age, d.s);

    // Phase 5 — decor layer IN FRONT of the actors (z < 0)
    this.drawDecorLayer(ctx, et, false);

    // Sprint 10 — foreground silhouette frame: drawn 1:1 with a baked-in
    // overscan margin and a 0.3× counter-parallax drift, so it reads as
    // standing in FRONT of the actors and never shows empty edges
    try {
      const fg = getForegroundLayer(this.scene.background);
      const fx = -(cam.cx - STAGE_W / 2) * 0.3;
      const fy = -(cam.cy - STAGE_H / 2) * 0.3;
      ctx.drawImage(
        fg,
        -FG_OVERSCAN + fx,
        -FG_OVERSCAN + fy,
        STAGE_W + FG_OVERSCAN * 2,
        STAGE_H + FG_OVERSCAN * 2,
      );
    } catch {
      /* decorative — never break the stage */
    }

    ctx.restore(); // ---- end camera transform ----

    // Sprint 10 — scene colour grade: a gentle soft-light wash that unifies
    // background, characters and foreground under one light
    const grade = GRADE[this.scene.background];
    if (grade) {
      let g = this.gradeCache.get(this.scene.background);
      if (!g) {
        g = ctx.createLinearGradient(0, 0, 0, STAGE_H);
        g.addColorStop(0, grade[0]);
        g.addColorStop(0.52, grade[1]);
        g.addColorStop(1, grade[2]);
        this.gradeCache.set(this.scene.background, g);
      }
      ctx.save();
      ctx.globalCompositeOperation = 'soft-light';
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);
      ctx.restore();
    }

    // Phase 5 — ব্যাকগ্রাউন্ড এডিটর: time-of-day light, warmth grade and
    // weather FX all apply over the graded frame (screen space)
    this.drawEnvironmentFx(ctx, this.exportOpts ? t : this.animT);

    // selection ring (screen space — stays crisp under any camera)
    for (const r of rendered) {
      if (this.selectedUid === r.uid) {
        const sxp = this.worldToScreenX(r.wx);
        const syp = this.worldToScreenY(r.gy + 4);
        const rad = 46 * r.s * cam.zoom;
        ctx.save();
        ctx.strokeStyle = 'rgba(234, 88, 12, 0.85)';
        ctx.lineWidth = 3;
        ctx.setLineDash([9, 7]);
        ctx.beginPath();
        ctx.ellipse(sxp, syp, rad, rad * 0.24, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // dialogue overlay selection: the most recently started active beat with
    // dialogue. Phase 11 — comic speech bubble anchored to the speaker's head
    // replaces the bottom subtitle bar when bubbles are on (and hides that
    // speaker's name pill, since the bubble carries the name itself).
    let sub: BeatWindow | null = null;
    for (const w of active) {
      if (w.beat.text.trim() && (!sub || w.start > sub.start)) sub = w;
    }
    const bubbleOn = this.exportOpts
      ? this.exportOpts.speechBubbles === true
      : this.showBubbles;
    const bubbleUid =
      bubbleOn && sub
        ? (rendered.find((x) => x.uid === sub.beat.actorUid)?.uid ?? null)
        : null;

    // speaker pills (export can hide them for a clean picture); the bubble
    // speaker's pill is skipped — the bubble carries the name itself
    for (const r of rendered) {
      if (
        r.speaking &&
        !this.exportOpts?.hideNameTags &&
        !(bubbleOn && r.uid === bubbleUid)
      ) {
        this.drawSpeakerPill(
          r.name,
          this.worldToScreenX(r.wx),
          this.worldToScreenY(r.gy - 232 * r.s) - 16,
        );
      }
    }

    // Phase 12 — per-beat emotes: the latest-started active beat of each
    // actor wins; icons draw in screen space beside the head with pop + bob
    const emoteByUid = new Map<string, { emote: EmoteName; start: number }>();
    for (const w of active) {
      if (!w.beat.emote) continue;
      const cur = emoteByUid.get(w.beat.actorUid);
      if (!cur || w.start > cur.start) {
        emoteByUid.set(w.beat.actorUid, { emote: w.beat.emote, start: w.start });
      }
    }
    if (emoteByUid.size > 0) {
      for (const r of rendered) {
        const em = emoteByUid.get(r.uid);
        if (!em) continue;
        const headX = this.worldToScreenX(r.wx);
        const headY = this.worldToScreenY(r.gy - 232 * r.s);
        // sit beside the head (clear of the speech bubble which floats centre)
        const side = headX < STAGE_W / 2 ? 1 : -1;
        drawEmoteIcon(
          ctx,
          em.emote,
          headX + side * 54 * r.s * cam.zoom,
          headY - 6,
          Math.max(0, this.sceneTime - em.start),
          emoteSeed(r.uid),
          r.s * cam.zoom,
        );
      }
    }

    // walk-target flag (only while paused + an editable walk beat selected)
    if (!this.playing && this.editBeatId) {
      const w = wins.find((x) => x.beat.id === this.editBeatId);
      if (
        w &&
        (w.beat.action === 'walk' || w.beat.action === 'run') &&
        w.beat.moveTo != null
      ) {
        const actor = this.scene.characters.find((c) => c.uid === w.beat.actorUid);
        const from = actor
          ? this.charPosAt(w.beat.actorUid, w.start, actor)
          : { x: STAGE_W / 2, z: 0 };
        const zT = w.beat.moveZ ?? 0;
        this.drawWalkFlag(
          this.worldToScreenX(worldXAt(from.x, from.z)),
          this.worldToScreenY(groundYAt(from.z)),
          this.worldToScreenX(worldXAt((w.beat.moveTo / 100) * STAGE_W, zT)),
          this.worldToScreenY(groundYAt(zT)),
        );
      }
    }

    if (sub) {
      const r = bubbleUid ? rendered.find((x) => x.uid === bubbleUid) : undefined;
      if (r) {
        this.drawSpeechBubble(
          sub.beat.text,
          r.name,
          this.worldToScreenX(r.wx),
          this.worldToScreenY(r.gy - 232 * r.s),
          Math.max(0, this.sceneTime - sub.start),
        );
      } else if (!this.exportOpts?.hideSubs) {
        this.drawSubtitle(sub.beat.text);
      }
    }

    // Sprint 7 — cinematic vignette: soft warm edge that pulls focus inward
    if (!this.vignette) {
      const g = ctx.createRadialGradient(
        STAGE_W / 2,
        STAGE_H * 0.44,
        STAGE_H * 0.42,
        STAGE_W / 2,
        STAGE_H * 0.5,
        STAGE_W * 0.74,
      );
      g.addColorStop(0, 'rgba(20, 8, 0, 0)');
      g.addColorStop(0.72, 'rgba(20, 8, 0, 0.05)');
      g.addColorStop(1, 'rgba(30, 10, 0, 0.18)');
      this.vignette = g;
    }
    ctx.fillStyle = this.vignette;
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);

    // watermark
    this.drawWatermark();
  }

  /** walk-target flag in SCREEN space (from/to are projected world points) */
  private drawWalkFlag(fromX: number, fromY: number, flagX: number, flagY: number) {
    const ctx = this.ctx;
    ctx.save();

    // dashed walk path along the ground (depth-projected)
    ctx.strokeStyle = 'rgba(5, 150, 105, 0.7)';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.moveTo(fromX, fromY + 6);
    ctx.lineTo(flagX, flagY + 6);
    ctx.stroke();
    ctx.setLineDash([]);

    // pole
    ctx.strokeStyle = '#065f46';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(flagX, flagY + 6);
    ctx.lineTo(flagX, flagY - 64);
    ctx.stroke();

    // pennant
    ctx.fillStyle = '#10b981';
    ctx.beginPath();
    ctx.moveTo(flagX, flagY - 64);
    ctx.lineTo(flagX + 46, flagY - 52);
    ctx.lineTo(flagX, flagY - 40);
    ctx.closePath();
    ctx.fill();

    // draggable base knob
    ctx.fillStyle = '#059669';
    ctx.beginPath();
    ctx.arc(flagX, flagY + 6, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ecfdf5';
    ctx.lineWidth = 3;
    ctx.stroke();

    // label
    ctx.font = '600 17px "Hind Siliguri", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const labelX = clamp(flagX, 120, STAGE_W - 150);
    ctx.fillStyle = 'rgba(6, 95, 70, 0.92)';
    const label = 'গন্তব্য — টেনে বদলান';
    const w = ctx.measureText(label).width + 20;
    ctx.beginPath();
    ctx.roundRect(labelX - w / 2, flagY - 92, w, 26, 13);
    ctx.fill();
    ctx.fillStyle = '#ecfdf5';
    ctx.fillText(label, labelX, flagY - 78);

    ctx.restore();
  }

  private drawSpeakerPill(name: string, screenX: number, screenY: number) {
    const ctx = this.ctx;
    ctx.font = '600 24px "Hind Siliguri", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w = ctx.measureText(name).width + 34;
    const cx = Math.max(w / 2 + 8, Math.min(STAGE_W - w / 2 - 8, screenX));
    ctx.fillStyle = 'rgba(124, 45, 18, 0.88)';
    ctx.beginPath();
    ctx.roundRect(cx - w / 2, screenY - 19, w, 38, 19);
    ctx.fill();
    ctx.fillStyle = '#fff7ed';
    ctx.fillText(name, cx, screenY + 1);
  }

  /**
   * Phase 5 — ডেকোর লেয়ার: ground-anchored set pieces. `behind=true`
   * renders items on/behind the stage plane (z >= 0) BEFORE the actors,
   * `behind=false` renders the negative-z items in front of them.
   * Depth projection mirrors the character pipeline exactly.
   */
  private drawDecorLayer(
    ctx: CanvasRenderingContext2D,
    t: number,
    behind: boolean,
  ) {
    const decor = this.scene?.decor ?? [];
    if (decor.length === 0) return;
    for (const d of decor) {
      const z = d.z ?? 0;
      if (behind ? z < 0 : z >= 0) continue;
      const dz = depthScale(z);
      const gy = groundYAt(z);
      const wx = worldXAt((d.x / 100) * STAGE_W, z);
      const s = d.scale * dz;
      ctx.save();
      ctx.globalAlpha = depthAlpha(z);
      ctx.translate(wx, gy);
      ctx.scale(s, s);
      try {
        drawDecor(ctx, d.decorId, t);
      } catch {
        /* decor is decorative — never break the stage */
      }
      ctx.restore();
    }
  }

  /**
   * Phase 5 — ব্যাকগ্রাউন্ড এডিটর overlays (screen space, deterministic):
   *  • time-of-day light pass (dawn / dusk / night gradients)
   *  • warmth grade (soft-light amber ↔ teal)
   *  • weather FX (rain streaks / drifting fog bands / dust haze)
   * Every particle is a pure function of `t` → identical exports.
   */
  private drawEnvironmentFx(ctx: CanvasRenderingContext2D, t: number) {
    const env = this.scene?.environment;
    if (!env) return;

    // ---- 1. time-of-day lighting pass ----
    const tod = env.timeOfDay ?? 'day';
    if (tod === 'dawn') {
      const g = ctx.createLinearGradient(0, 0, 0, STAGE_H);
      g.addColorStop(0, 'rgba(255, 183, 130, 0.30)');
      g.addColorStop(0.5, 'rgba(255, 214, 170, 0.14)');
      g.addColorStop(1, 'rgba(120, 90, 130, 0.12)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    } else if (tod === 'dusk') {
      const g = ctx.createLinearGradient(0, 0, 0, STAGE_H);
      g.addColorStop(0, 'rgba(212, 100, 80, 0.34)');
      g.addColorStop(0.55, 'rgba(180, 92, 90, 0.16)');
      g.addColorStop(1, 'rgba(66, 44, 92, 0.24)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    } else if (tod === 'night') {
      const g = ctx.createLinearGradient(0, 0, 0, STAGE_H);
      g.addColorStop(0, 'rgba(16, 28, 68, 0.52)');
      g.addColorStop(0.6, 'rgba(18, 30, 66, 0.38)');
      g.addColorStop(1, 'rgba(8, 14, 40, 0.30)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);
      // a few deterministic stars so night reads instantly
      ctx.fillStyle = 'rgba(226, 236, 255, 0.85)';
      for (let i = 0; i < 26; i++) {
        const sx = ((i * 127.3 + 41) % 1) * STAGE_W;
        const sy = ((i * 311.7 + 17) % 1) * STAGE_H * 0.5;
        const tw = 0.5 + 0.5 * Math.abs(Math.sin(t * 1.6 + i));
        ctx.globalAlpha = tw;
        ctx.beginPath();
        ctx.arc(sx, sy, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // ---- 2. warmth grade ----
    const warmth = clamp(env.warmth ?? 0, -1, 1);
    if (Math.abs(warmth) > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'soft-light';
      ctx.fillStyle =
        warmth > 0
          ? `rgba(255, 166, 60, ${0.34 * warmth})`
          : `rgba(64, 170, 190, ${0.34 * -warmth})`;
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);
      ctx.restore();
    }

    // ---- 3. weather particles ----
    const weather = env.weather ?? 'none';
    if (weather === 'none') return;
    const k = clamp(env.intensity ?? 0.6, 0, 1);
    if (k < 0.02) return;
    // deterministic pseudo-random (no Math.random → identical exports)
    const rnd = (n: number) => {
      const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
      return x - Math.floor(x);
    };

    if (weather === 'rain') {
      // slate-blue wash
      ctx.fillStyle = `rgba(52, 68, 92, ${0.20 * k})`;
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);
      ctx.lineCap = 'round';
      const N = Math.round(densityCount(90) * k);
      for (let i = 0; i < N; i++) {
        const speed = 520 + rnd(i + 7) * 260;
        const x0 = rnd(i) * (STAGE_W + 140) - 70;
        const drift = 74;
        const y = ((rnd(i + 3) * STAGE_H + t * speed) % (STAGE_H + 60)) - 30;
        const len = 15 + rnd(i + 11) * 16;
        ctx.strokeStyle = `rgba(190, 208, 236, ${0.30 + rnd(i + 5) * 0.24})`;
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.moveTo(x0, y);
        ctx.lineTo(x0 + (drift / speed) * len * 3.2, y + len);
        ctx.stroke();
      }
    } else if (weather === 'fog') {
      // three drifting translucent bands + milky wash
      ctx.fillStyle = `rgba(232, 238, 244, ${0.16 * k})`;
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);
      for (let b = 0; b < 3; b++) {
        const by = 210 + b * 160 + Math.sin(t * 0.5 + b * 2) * 26;
        const x = ((t * (14 + b * 9) + b * 420) % (STAGE_W + 620)) - 310;
        const g = ctx.createRadialGradient(
          x,
          by,
          30,
          x,
          by,
          430 + b * 60,
        );
        g.addColorStop(0, `rgba(240, 246, 252, ${0.34 * k})`);
        g.addColorStop(1, 'rgba(240, 246, 252, 0)');
        ctx.fillStyle = g;
        ctx.save();
        ctx.translate(x, by);
        ctx.scale(1.35, 0.42);
        ctx.beginPath();
        ctx.arc(0, 0, 430 + b * 60, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else if (weather === 'dust') {
      // warm haze + drifting motes
      ctx.fillStyle = `rgba(214, 168, 102, ${0.20 * k})`;
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);
      const N = Math.round(densityCount(46) * k);
      for (let i = 0; i < N; i++) {
        const speed = 26 + rnd(i + 3) * 44;
        const x = ((rnd(i) * STAGE_W + t * speed) % (STAGE_W + 80)) - 40;
        const y =
          140 +
          rnd(i + 9) * 470 +
          Math.sin(t * 0.8 + i * 1.7) * 34;
        const r = 2 + rnd(i + 5) * 4.4;
        ctx.fillStyle = `rgba(238, 214, 168, ${0.14 + rnd(i + 13) * 0.20})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawSubtitle(text: string) {
    const ctx = this.ctx;
    let fontSize = 30;
    ctx.font = `600 ${fontSize}px "Hind Siliguri", sans-serif`;
    const maxW = 980;
    let lines = wrapText(ctx, text, maxW);
    if (lines.length > 2) {
      fontSize = 25;
      ctx.font = `600 ${fontSize}px "Hind Siliguri", sans-serif`;
      lines = wrapText(ctx, text, maxW);
    }
    const lh = fontSize * 1.45;
    const boxH = lines.length * lh + 22;
    const boxW = Math.min(
      maxW + 56,
      Math.max(...lines.map((l) => ctx.measureText(l).width)) + 56,
    );
    const x0 = (STAGE_W - boxW) / 2;
    const y0 = STAGE_H - boxH - 14;

    ctx.fillStyle = 'rgba(255, 251, 235, 0.95)';
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x0, y0, boxW, boxH, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1c1917';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    lines.forEach((line, i) => {
      ctx.fillText(line, STAGE_W / 2, y0 + 14 + lh / 2 + i * lh);
    });
  }

  /**
   * Phase 11 — কমিক সংলাপ বাবল: a hand-drawn style speech bubble anchored
   * to the speaker's head. Cream bubble + dark comic outline + bold name
   * line + wrapped Bangla dialogue + a little tail pointing at the head.
   * Pops in with a soft overshoot (deterministic → identical in exports).
   */
  private drawSpeechBubble(
    text: string,
    name: string,
    headX: number,
    headY: number,
    /** seconds since this beat became active (drives the pop-in) */
    lt: number,
  ) {
    const ctx = this.ctx;
    const k = Math.min(1, lt / 0.22);
    // scale grows out of the tail tip with a tiny back-out overshoot
    const pop = 0.78 + 0.24 * easingByName('backOut')(k);
    const alpha = Math.min(1, lt / 0.08);

    // ---- text layout ----
    let fontSize = 25;
    ctx.font = `600 ${fontSize}px "Hind Siliguri", sans-serif`;
    const maxW = 380;
    let lines = wrapText(ctx, text, maxW);
    if (lines.length > 3) {
      fontSize = 20;
      ctx.font = `600 ${fontSize}px "Hind Siliguri", sans-serif`;
      lines = wrapText(ctx, text, maxW + 60).slice(0, 4);
    }
    ctx.font = `700 21px "Hind Siliguri", sans-serif`;
    const nameW = ctx.measureText(name + ':').width;
    const lh = fontSize * 1.42;
    const textW = Math.max(
      ...lines.map((l) => {
        ctx.font = `600 ${fontSize}px "Hind Siliguri", sans-serif`;
        return ctx.measureText(l).width;
      }),
    );
    const padX = 22;
    const padY = 16;
    const nameLH = 26;
    const boxW = Math.max(nameW, textW) + padX * 2;
    const boxH = nameLH + lines.length * lh + padY * 2;

    // ---- placement: bubble floats above the head, tail tip below it ----
    const tipY = headY - 14; // just above the hair
    let boxBottom = tipY - 12;
    let bx = clamp(headX, boxW / 2 + 10, STAGE_W - boxW / 2 - 10);
    let boxTop = boxBottom - boxH;
    if (boxTop < 10) {
      // camera zoomed in — slide the bubble beside the head instead
      const side = headX < STAGE_W / 2 ? 1 : -1;
      bx = clamp(
        headX + side * (boxW / 2 + 96),
        boxW / 2 + 10,
        STAGE_W - boxW / 2 - 10,
      );
      boxTop = clamp(tipY - boxH * 0.55, 10, STAGE_H - boxH - 10);
      boxBottom = boxTop + boxH;
    }

    ctx.save();
    ctx.globalAlpha = alpha;
    // pop scales around the tail tip so the bubble grows out of the head
    ctx.translate(bx, tipY);
    ctx.scale(pop, pop);
    ctx.translate(-bx, -tipY);

    // ---- tail (drawn first, under the bubble body) ----
    const tailTipX = clamp(headX, bx - boxW / 2 + 26, bx + boxW / 2 - 26);
    ctx.fillStyle = '#fffdf5';
    ctx.strokeStyle = '#26170b';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(tailTipX - 13, boxBottom - 4);
    ctx.lineTo(bx === tailTipX ? bx : tailTipX, tipY);
    ctx.lineTo(tailTipX + 13, boxBottom - 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // hide the seam between tail and body
    ctx.fillStyle = '#fffdf5';
    ctx.fillRect(tailTipX - 12, boxBottom - 9, 24, 8);

    // ---- bubble body ----
    ctx.fillStyle = '#fffdf5';
    ctx.strokeStyle = '#26170b';
    ctx.beginPath();
    ctx.roundRect(bx - boxW / 2, boxTop, boxW, boxH, 18);
    ctx.fill();
    ctx.lineWidth = 3.4;
    ctx.stroke();

    // ---- text ----
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const tx = bx - boxW / 2 + padX;
    ctx.fillStyle = '#9a3412';
    ctx.font = `700 21px "Hind Siliguri", sans-serif`;
    ctx.fillText(name + ':', tx, boxTop + padY + nameLH / 2);
    ctx.fillStyle = '#1c1917';
    ctx.font = `600 ${fontSize}px "Hind Siliguri", sans-serif`;
    lines.forEach((line, i) => {
      ctx.fillText(line, tx, boxTop + padY + nameLH + lh / 2 + i * lh);
    });

    ctx.restore();
  }

  private drawWatermark() {
    const ctx = this.ctx;
    ctx.font = '600 20px "Hind Siliguri", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    // Phase 12 — a custom channel watermark wins over the studio badge
    const custom = this.exportOpts?.watermark ?? this.watermarkText;
    const label = custom ? `📺 ${custom}` : '🎬 ঠাট্টা স্টুডিও';
    const w = ctx.measureText(label).width + 26;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.roundRect(14, 14, w, 36, 18);
    ctx.fill();
    ctx.fillStyle = '#9a3412';
    ctx.fillText(label, 27, 33);
  }
}

/** Compute a pose for a static (non-animated) preview. */
export function staticPose(): Pose2 {
  return basePose() as Pose2;
}

type Pose2 = ReturnType<typeof basePose>;

/** Character world height in px (approx, including headwear) */
export function characterHeight(scale: number): number {
  return 226 * scale;
}

export function stageXfromPct(pct: number): number {
  return (pct / 100) * STAGE_W;
}

/** helper used by the creator preview */
export function poseForAction(
  action: Parameters<typeof computePose>[0],
  t: number,
  speaking: boolean,
) {
  return computePose(action, t, speaking);
}

export { D as DEG };
