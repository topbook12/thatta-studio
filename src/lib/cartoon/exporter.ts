// ============================================================
// ঠাট্টা স্টুডিও — Sprint 7: deterministic offline video exporter
//
// Prime path (Chrome/Edge/Safari/Firefox with WebCodecs):
//   • every frame is rendered at an exact timestep (no dropped frames,
//     no tab-visible requirement, no realtime dependency)
//   • H.264 video + AAC/Opus audio muxed into a real .mp4 (mp4-muxer)
//   • all TTS voices are mixed with OfflineAudioContext at exact beat
//     times — perfectly synced dialogue, even for parallel tracks
// Fallback: the studio's realtime MediaRecorder path stays as-is.
// ============================================================

import { ArrayBufferTarget, Muxer } from 'mp4-muxer';

// ---------- minimal WebCodecs typings (runtime-checked, no `any`) ----------

interface VideoEncoderLike {
  configure(config: Record<string, unknown>): void;
  encode(frame: unknown, opts?: { keyFrame?: boolean }): void;
  flush(): Promise<void>;
  close(): void;
  readonly encodeQueueSize: number;
}
interface VideoEncoderCtor {
  new (init: {
    output: (chunk: unknown, meta: unknown) => void;
    error: (e: unknown) => void;
  }): VideoEncoderLike;
  isConfigSupported(config: Record<string, unknown>): Promise<{ supported?: boolean }>;
}
interface AudioEncoderLike {
  configure(config: Record<string, unknown>): void;
  encode(data: unknown): void;
  flush(): Promise<void>;
  close(): void;
  readonly encodeQueueSize: number;
}
interface AudioEncoderCtor {
  new (init: {
    output: (chunk: unknown, meta: unknown) => void;
    error: (e: unknown) => void;
  }): AudioEncoderLike;
  isConfigSupported(config: Record<string, unknown>): Promise<{ supported?: boolean }>;
}
interface VideoFrameLike {
  close(): void;
}
interface VideoFrameCtor {
  new (
    source: HTMLCanvasElement,
    init: { timestamp: number; duration?: number },
  ): VideoFrameLike;
}
interface AudioDataLike {
  close(): void;
}
interface AudioDataCtor {
  new (init: {
    format: string;
    sampleRate: number;
    numberOfFrames: number;
    numberOfChannels: number;
    timestamp: number;
    data: Float32Array;
  }): AudioDataLike;
}

function codecs(): {
  VideoEncoder?: VideoEncoderCtor;
  AudioEncoder?: AudioEncoderCtor;
  VideoFrame?: VideoFrameCtor;
  AudioData?: AudioDataCtor;
} {
  const g = globalThis as unknown as Record<string, unknown>;
  return {
    VideoEncoder: g.VideoEncoder as VideoEncoderCtor | undefined,
    AudioEncoder: g.AudioEncoder as AudioEncoderCtor | undefined,
    VideoFrame: g.VideoFrame as VideoFrameCtor | undefined,
    AudioData: g.AudioData as AudioDataCtor | undefined,
  };
}

/** WebCodecs MP4 export available in this browser? */
export function webCodecsAvailable(): boolean {
  const c = codecs();
  return typeof c.VideoEncoder === 'function' && typeof c.VideoFrame === 'function';
}

// ---------- public API ----------

/**
 * One mono audio event on the export timeline. Phase 4: every bus
 * (dialogue, SFX, background music) is just {start, url, volume} —
 * all of them go through the same offline mixdown.
 */
export interface ExportBeatAudio {
  /** absolute start (seconds) on the export timeline */
  start: number;
  /** playable URL (blob URL for procedural/procedurally-processed audio) */
  url: string;
  /** linear loudness 0..1.5 (default 1) */
  volume?: number;
}

export interface ExportOptions {
  fps: number;
  width: number;
  height: number;
  /** H.264 bitrate in bits/second */
  bitrate: number;
  /** hide the floating speaker name pills for a clean picture */
  hideNameTags: boolean;
  /** fade from black at the start, fade to black at the end */
  fadeInOut: boolean;
  /** optional title card text (Bangla) shown for ~1.8s at the start */
  titleText: string;
  /**
   * Phase 6 — বাংলা সাবটাইটেল বার্ন-ইন: dialogue lines on the EPISODE
   * timeline (seconds, after the title card). When present, the engine's
   * own speech subtitles are suppressed and this clean cinema-style bar
   * is burned into every frame instead.
   */
  subtitles?: ExportSubtitle[];
  /**
   * Phase 12 — ইউটিউব এন্ড-কার্ড: an outro card baked after the last scene
   * (channel name + subscribe reminder + optional next-episode teaser).
   * Omitted → the video ends where the episode ends.
   */
  endCard?: ExportEndCard;
  /**
   * Phase 14 — সিরিজ ইন্ট্রো কার্ড: an animated opening card baked before
   * the title card (series name pop-in + underline sweep + episode line).
   * Omitted → the video starts straight at the title card / first scene.
   */
  introCard?: ExportIntroCard;
  onProgress?: (done: number, total: number, phase: string) => void;
  cancelled?: () => boolean;
}

/** Phase 12 — YouTube-style outro card payload */
export interface ExportEndCard {
  /** channel/creator name shown under the avatar (required) */
  channel: string;
  /** optional "next episode" teaser line */
  next?: string;
}

/** Phase 14 — animated series intro card payload */
export interface ExportIntroCard {
  /** series name, drawn big with a pop-in (required) */
  series: string;
  /** optional episode line under the series name */
  episode?: string;
}

/** one burned-in subtitle cue (Phase 6) */
export interface ExportSubtitle {
  /** start on the episode timeline (seconds) */
  start: number;
  /** end (exclusive) */
  end: number;
  text: string;
}

export interface ExportResult {
  blob: Blob;
  ext: 'mp4';
  mode: 'webcodecs';
}

export class ExportCancelled extends Error {
  constructor() {
    super('export cancelled');
  }
}

const TITLE_CARD_SECONDS = 1.8;
/** Phase 12 — end-card length (seconds) */
const END_CARD_SECONDS = 3.6;
/** Phase 14 — series intro-card length (seconds) */
const INTRO_CARD_SECONDS = 3.2;

/**
 * Render the whole scene frame-by-frame and mux to MP4.
 * `renderFrame(t)` receives the absolute scene time for each frame
 * (it renders into `canvas` at its internal resolution).
 */
export async function exportVideoWebCodecs(
  canvas: HTMLCanvasElement,
  renderFrame: (t: number) => void,
  totalSeconds: number,
  audioBuses: ExportBeatAudio[],
  opts: ExportOptions,
): Promise<ExportResult> {
  const { VideoEncoder: VE, AudioEncoder: AE, VideoFrame: VF, AudioData: AD } = codecs();
  if (!VE || !VF) throw new Error('WebCodecs is not available in this browser');
  if (!(totalSeconds > 0)) throw new Error('কার্টুনের দৈর্ঘ্য শূন্য');

  const fps = Math.max(12, Math.min(60, Math.round(opts.fps)));
  const cardDur = opts.titleText.trim() ? TITLE_CARD_SECONDS : 0;
  const subs = (opts.subtitles ?? []).filter((c) => c.text.trim().length > 0);
  const endCard =
    opts.endCard && opts.endCard.channel.trim() ? opts.endCard : null;
  const endDur = endCard ? END_CARD_SECONDS : 0;
  const introCard =
    opts.introCard && opts.introCard.series.trim() ? opts.introCard : null;
  const introDur = introCard ? INTRO_CARD_SECONDS : 0;
  const sceneFrames = Math.max(1, Math.ceil(totalSeconds * fps) + Math.round(fps * 0.4));
  const introFrames = Math.round(introDur * fps);
  const cardFrames = Math.round(cardDur * fps);
  const endFrames = Math.round(endDur * fps);
  const totalFrames = introFrames + cardFrames + sceneFrames + endFrames;
  const totalVideoSeconds = totalFrames / fps;

  // ---- pick codecs the browser actually supports ----
  const candidates = ['avc1.640028', 'avc1.4D0028', 'avc1.42E01F', 'avc1.420032'];
  let videoCodec: string | null = null;
  for (const codec of candidates) {
    try {
      const s = await VE.isConfigSupported({
        codec,
        width: opts.width,
        height: opts.height,
        bitrate: opts.bitrate,
        framerate: fps,
      });
      if (s.supported) {
        videoCodec = codec;
        break;
      }
    } catch {
      /* try next */
    }
  }
  if (!videoCodec) throw new Error('এই ব্রাউজারে H.264 এনকোডার নেই');

  let audioCodec: 'aac' | 'opus' | null = null;
  if (AE) {
    const audioCandidates: { codec: string; label: 'aac' | 'opus' }[] = [
      { codec: 'mp4a.40.2', label: 'aac' },
      { codec: 'opus', label: 'opus' },
    ];
    for (const c of audioCandidates) {
      try {
        const s = await AE.isConfigSupported({
          codec: c.codec,
          sampleRate: 48000,
          numberOfChannels: 1,
          bitrate: 96_000,
        });
        if (s.supported) {
          audioCodec = c.label;
          break;
        }
      } catch {
        /* try next */
      }
    }
  }

  // ---- muxer ----
  interface MuxerOpts {
    target: ArrayBufferTarget;
    video: { codec: 'avc'; width: number; height: number; frameRate: number };
    audio?: { codec: 'aac' | 'opus'; numberOfChannels: number; sampleRate: number };
    fastStart: 'in-memory';
  }
  const muxerOpts: MuxerOpts = {
    target: new ArrayBufferTarget(),
    video: { codec: 'avc', width: opts.width, height: opts.height, frameRate: fps },
    fastStart: 'in-memory',
  };
  if (audioCodec) {
    muxerOpts.audio = { codec: audioCodec, numberOfChannels: 1, sampleRate: 48000 };
  }
  const muxer = new Muxer(muxerOpts as unknown as ConstructorParameters<typeof Muxer>[0]);

  let encoderError: Error | null = null;
  const onEncoderError = (e: unknown) => {
    encoderError =
      e instanceof Error ? e : new Error('encoder failed — try the realtime mode');
  };

  // ---- audio track: mix every voice at its exact beat time ----
  if (audioCodec && AE && AD && audioBuses.length > 0) {
    opts.onProgress?.(0, totalFrames, 'অডিও মিক্স হচ্ছে');
    const sampleRate = 48000;
    const audioBuf = await mixDialogue(audioBuses, totalVideoSeconds, sampleRate);
    const audioEncoder = new AE({
      output: (c, m) =>
        muxer.addAudioChunk(
          c as unknown as EncodedAudioChunk,
          m as EncodedAudioChunkMetadata | undefined,
        ),
      error: onEncoderError,
    });
    audioEncoder.configure({
      codec: audioCodec === 'aac' ? 'mp4a.40.2' : 'opus',
      sampleRate,
      numberOfChannels: 1,
      bitrate: 96_000,
    });
    const mono = audioBuf.getChannelData(0);
    const CHUNK = 960; // 20ms @48k — safe for both AAC and Opus
    for (let off = 0; off < mono.length; off += CHUNK) {
      if (encoderError) break;
      if (opts.cancelled?.()) {
        audioEncoder.close();
        throw new ExportCancelled();
      }
      const n = Math.min(CHUNK, mono.length - off);
      const slice = new Float32Array(n);
      slice.set(mono.subarray(off, off + n));
      const data = new AD({
        format: 'f32-planar',
        sampleRate,
        numberOfFrames: n,
        numberOfChannels: 1,
        timestamp: Math.round((off / sampleRate) * 1e6),
        data: slice,
      });
      audioEncoder.encode(data);
      data.close();
      if (audioEncoder.encodeQueueSize > 24) await yieldFrame();
    }
    await audioEncoder.flush();
    audioEncoder.close();
  }
  if (encoderError) throw encoderError;

  // ---- video track: deterministic frame stepping ----
  const out = document.createElement('canvas');
  out.width = opts.width;
  out.height = opts.height;
  const octx = out.getContext('2d');
  if (!octx) throw new Error('Canvas 2D unavailable');

  const videoEncoder = new VE({
    output: (c, m) =>
      muxer.addVideoChunk(
        c as unknown as EncodedVideoChunk,
        m as EncodedVideoChunkMetadata | undefined,
      ),
    error: onEncoderError,
  });
  videoEncoder.configure({
    codec: videoCodec,
    width: opts.width,
    height: opts.height,
    bitrate: opts.bitrate,
    framerate: fps,
    latencyMode: 'quality',
  });

  const frameDurUs = Math.round(1e6 / fps);
  const fadeT = 0.45; // fade-in length (s)
  const fadeEnd = 0.6; // fade-out length (s)

  try {
    for (let i = 0; i < totalFrames; i++) {
      if (encoderError) throw encoderError;
      if (opts.cancelled?.()) throw new ExportCancelled();

      const videoTime = i / fps;
      const sceneT = Math.max(0, videoTime - introDur - cardDur);
      const sceneEnd = introFrames + cardFrames + sceneFrames;

      if (i >= sceneEnd) {
        // ---- Phase 12 — YouTube end card (self-contained, own fades) ----
        drawEndCard(
          octx,
          endCard!,
          videoTime - sceneEnd / fps,
          endDur,
          opts.width,
          opts.height,
        );
      } else {
        renderFrame(sceneT);
        octx.drawImage(canvas, 0, 0, opts.width, opts.height);

        // Phase 14 — animated series intro card over the first frames
        if (introFrames > 0 && i < introFrames) {
          drawSeriesIntro(
            octx,
            introCard!,
            videoTime,
            introDur,
            opts.width,
            opts.height,
          );
        } else if (cardFrames > 0 && i < introFrames + cardFrames) {
          // title card over the next frames
          drawTitleCard(
            octx,
            opts.titleText.trim(),
            videoTime - introDur,
            cardDur,
            opts.width,
            opts.height,
          );
        } else {
          // Phase 6 — burned-in Bangla subtitle bar (scales with resolution)
          if (subs.length > 0) {
            const cue = subs.find((c) => sceneT >= c.start && sceneT < c.end);
            if (cue) {
              drawSubtitleBar(
                octx,
                cue.text,
                (sceneT - cue.start) / Math.max(0.001, cue.end - cue.start),
                opts.width,
                opts.height,
              );
            }
          }
          if (opts.fadeInOut) {
            let black = 0;
            if (videoTime < fadeT) black = 1 - videoTime / fadeT;
            const remain = totalVideoSeconds - videoTime;
            if (remain < fadeEnd) black = Math.max(black, 1 - remain / fadeEnd);
            if (black > 0.001) {
              octx.save();
              octx.globalAlpha = Math.min(1, black);
              octx.fillStyle = '#000';
              octx.fillRect(0, 0, opts.width, opts.height);
              octx.restore();
            }
          }
        }
      }

      const frame = new VF(out, {
        timestamp: i * frameDurUs,
        duration: frameDurUs,
      });
      videoEncoder.encode(frame, { keyFrame: i % (fps * 2) === 0 });
      frame.close();

      // keep the UI breathing + avoid runaway encoder queues
      if (videoEncoder.encodeQueueSize > 8) await waitFor(videoEncoder);
      if (i % 4 === 0) await yieldFrame();
      if (i % 10 === 0) opts.onProgress?.(i, totalFrames, 'ভিডিও রেন্ডার হচ্ছে');
    }
    opts.onProgress?.(totalFrames, totalFrames, 'চূড়ান্ত প্যাকেজিং');
    await videoEncoder.flush();
  } finally {
    videoEncoder.close();
  }
  if (encoderError) throw encoderError;

  muxer.finalize();
  const { buffer } = muxer.target as unknown as { buffer: ArrayBuffer };
  return {
    blob: new Blob([buffer], { type: 'video/mp4' }),
    ext: 'mp4',
    mode: 'webcodecs',
  };
}

// ---------- helpers ----------

function yieldFrame(): Promise<void> {
  return new Promise((r) => setTimeout(r, 0));
}

function waitFor(encoder: VideoEncoderLike): Promise<void> {
  return new Promise((r) => {
    const tick = () => (encoder.encodeQueueSize > 4 ? setTimeout(tick, 8) : r());
    tick();
  });
}

/** Mix every bus (dialogue + SFX + music) into one mono AudioBuffer. */
async function mixDialogue(
  buses: ExportBeatAudio[],
  totalSeconds: number,
  sampleRate: number,
): Promise<AudioBuffer> {
  const OfflineAC: typeof OfflineAudioContext =
    window.OfflineAudioContext ??
    (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;
  if (!OfflineAC) throw new Error('OfflineAudioContext unavailable');
  const ctx = new OfflineAC(
    1,
    Math.ceil((totalSeconds + 0.25) * sampleRate),
    sampleRate,
  );
  for (const bus of buses) {
    try {
      const res = await fetch(bus.url);
      const ab = await res.arrayBuffer();
      const decoded = await ctx.decodeAudioData(ab);
      const src = ctx.createBufferSource();
      src.buffer = decoded;
      // per-bus loudness (SFX volume, music loudness…)
      const g = ctx.createGain();
      g.gain.value = Math.max(0, Math.min(1.5, bus.volume ?? 1));
      src.connect(g).connect(ctx.destination);
      src.start(Math.max(0, bus.start));
    } catch {
      /* a broken voice line must never kill the export */
    }
  }
  return ctx.startRendering();
}

/** premium title card — warm amber, studio branding, gentle fade */
function drawTitleCard(
  ctx: CanvasRenderingContext2D,
  title: string,
  t: number,
  dur: number,
  w: number,
  h: number,
) {
  const alpha = Math.min(1, t / 0.35, Math.max(0, dur - t) / 0.45);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

  ctx.fillStyle = '#fff7ed';
  ctx.fillRect(0, 0, w, h);

  // decorative sun + ground motif
  ctx.fillStyle = 'rgba(251, 191, 36, 0.35)';
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.34, h * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fdba74';
  ctx.fillRect(0, h * 0.78, w, h * 0.22);
  ctx.fillStyle = '#86efac';
  ctx.fillRect(0, h * 0.78, w, 10);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#9a3412';
  ctx.font = `700 ${Math.round(h * 0.14)}px "Hind Siliguri", sans-serif`;
  ctx.fillText(clipText(ctx, title, w * 0.86), w / 2, h * 0.46);
  ctx.fillStyle = '#c2410c';
  ctx.font = `600 ${Math.round(h * 0.055)}px "Hind Siliguri", sans-serif`;
  ctx.fillText('🎬 ঠাট্টা স্টুডিও', w / 2, h * 0.6);
  ctx.restore();
}

/**
 * Phase 14 — সিরিজ ইন্ট্রো কার্ড: an animated opening card. Warm
 * cream-to-amber backdrop, drifting sparkle dots, the series name
 * popping in with a back-out ease, an underline that sweeps across,
 * the episode line beneath, and the studio footer. A pure function of
 * t → identical pixels in every export run (deterministic like the
 * rest of the exporter).
 */
function drawSeriesIntro(
  ctx: CanvasRenderingContext2D,
  card: ExportIntroCard,
  t: number,
  dur: number,
  w: number,
  h: number,
) {
  // own fade in (0.3s) / out (0.4s) so it also reads without opts.fadeInOut
  const alpha = Math.min(1, t / 0.3, Math.max(0, dur - t) / 0.4);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

  // warm vertical gradient backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#fff7ed');
  bg.addColorStop(0.6, '#ffedd5');
  bg.addColorStop(1, '#fde8c8');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // decorative sun halo behind the series name
  const pulse = 1 + Math.sin(t * 2.4) * 0.03;
  ctx.fillStyle = 'rgba(251, 191, 36, 0.30)';
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.40, h * 0.24 * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(251, 191, 36, 0.35)';
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.40, h * 0.17, 0, Math.PI * 2);
  ctx.fill();

  // drifting sparkle dots (deterministic)
  for (let i = 0; i < 22; i++) {
    const x = ((i * 173.3 + 29) % 1) * w;
    const speed = 14 + ((i * 271.9) % 1) * 22;
    const y = h - (((i * 97.1) % 1) * h + t * speed) % (h + 40);
    const r = 1.2 + ((i * 59.7) % 1) * 2.2;
    ctx.fillStyle = `rgba(234, 88, 12, ${0.10 + ((i * 43.7) % 1) * 0.16})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // series name — back-out pop-in scale
  const pop = t < 0.55 ? backOut(t / 0.55) : 1;
  ctx.save();
  ctx.translate(w / 2, h * 0.40);
  ctx.scale(pop, pop);
  ctx.fillStyle = '#9a3412';
  ctx.font = `800 ${Math.round(h * 0.125)}px "Hind Siliguri", sans-serif`;
  ctx.fillText(clipText(ctx, card.series.trim(), w * 0.8), 0, 0);
  ctx.restore();

  // underline sweep (deterministic progress)
  const sweep = Math.min(1, Math.max(0, (t - 0.35) / 0.7));
  const uw = w * 0.34 * sweep;
  const uy = h * 0.475;
  ctx.fillStyle = '#ea580c';
  ctx.beginPath();
  ctx.roundRect(w / 2 - uw / 2, uy, uw, Math.max(3, h * 0.009), h * 0.005);
  ctx.fill();

  // episode line
  if (card.episode && card.episode.trim()) {
    ctx.fillStyle = '#c2410c';
    ctx.font = `700 ${Math.round(h * 0.058)}px "Hind Siliguri", sans-serif`;
    ctx.fillText(
      clipText(ctx, card.episode.trim(), w * 0.78),
      w / 2,
      h * 0.58,
    );
  }

  // studio footer
  ctx.fillStyle = 'rgba(154, 52, 18, 0.62)';
  ctx.font = `600 ${Math.round(h * 0.034)}px "Hind Siliguri", sans-serif`;
  ctx.fillText('ঠাট্টা স্টুডিও দিয়ে বানানো 🎬', w / 2, h * 0.9);

  ctx.restore();
}

/** back-out easing for the intro pop-in (same feel as pose pop-ins) */
function backOut(x: number): number {
  const c = 1.70158 + 1;
  return 1 + c * Math.pow(x - 1, 3) + (c - 1) * Math.pow(x - 1, 2);
}

function clipText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1);
  return s + '…';
}

/**
 * Phase 12 — ইউটিউব এন্ড-কার্ড: warm dark outro with the channel avatar,
 * a pulsing সাবস্ক্রাইব pill, optional next-episode teaser and drifting
 * ember particles. Pure function of `t` → identical output every export.
 */
function drawEndCard(
  ctx: CanvasRenderingContext2D,
  card: { channel: string; next?: string },
  t: number,
  dur: number,
  w: number,
  h: number,
) {
  const alpha = Math.min(1, t / 0.4, Math.max(0, dur - t) / 0.5);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

  // warm dark backdrop + vignette glow
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#22120a');
  bg.addColorStop(0.55, '#3a1d10');
  bg.addColorStop(1, '#1c0f08');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  const glow = ctx.createRadialGradient(w / 2, h * 0.38, 10, w / 2, h * 0.38, w * 0.55);
  glow.addColorStop(0, 'rgba(251, 146, 60, 0.20)');
  glow.addColorStop(1, 'rgba(251, 146, 60, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // drifting ember particles (deterministic)
  for (let i = 0; i < 26; i++) {
    const x0 = ((i * 127.3 + 41) % 1) * w;
    const speed = 18 + ((i * 311.7) % 1) * 26;
    const y = h - (((i * 71.9) % 1) * h + t * speed) % (h + 60);
    const r = 1.4 + ((i * 53.3) % 1) * 2.4;
    ctx.fillStyle = `rgba(251, 176, 96, ${0.12 + ((i * 37.7) % 1) * 0.18})`;
    ctx.beginPath();
    ctx.arc(x0, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // channel avatar (tv in a warm ring)
  const avY = h * 0.27;
  ctx.beginPath();
  ctx.arc(w / 2, avY, h * 0.095, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 247, 237, 0.14)';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(251, 146, 60, 0.85)';
  ctx.stroke();
  ctx.font = `700 ${Math.round(h * 0.085)}px "Hind Siliguri", sans-serif`;
  ctx.fillText('📺', w / 2, avY + h * 0.004);

  // channel name
  ctx.fillStyle = '#fff7ed';
  ctx.font = `800 ${Math.round(h * 0.072)}px "Hind Siliguri", sans-serif`;
  ctx.fillText(clipText(ctx, card.channel.trim(), w * 0.8), w / 2, h * 0.44);

  // pulsing subscribe pill + bell
  const pillY = h * 0.57;
  const pulse = 1 + Math.sin(t * 4.4) * 0.045;
  ctx.save();
  ctx.translate(w / 2, pillY);
  ctx.scale(pulse, pulse);
  const pw = w * 0.46;
  const ph = h * 0.088;
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.roundRect(-pw / 2, -ph / 2, pw, ph, ph / 2);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${Math.round(h * 0.048)}px "Hind Siliguri", sans-serif`;
  ctx.fillText('🔔 সাবস্ক্রাইব করুন', 0, 1);
  // ring flash on the bell beat
  const beat = (t % 1.2) / 1.2;
  if (beat < 0.3) {
    ctx.globalAlpha *= (1 - beat / 0.3) * 0.7;
    ctx.strokeStyle = '#fca5a5';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-pw / 2 - 8, -ph / 2 - 8, pw + 16, ph + 16, ph / 2 + 8);
    ctx.stroke();
  }
  ctx.restore();

  // next-episode teaser
  if (card.next && card.next.trim()) {
    ctx.fillStyle = 'rgba(253, 186, 116, 0.94)';
    ctx.font = `600 ${Math.round(h * 0.044)}px "Hind Siliguri", sans-serif`;
    ctx.fillText(
      `পরের পর্ব: ${clipText(ctx, card.next.trim(), w * 0.74)}`,
      w / 2,
      h * 0.71,
    );
  }

  // studio footer
  ctx.fillStyle = 'rgba(255, 247, 237, 0.55)';
  ctx.font = `600 ${Math.round(h * 0.032)}px "Hind Siliguri", sans-serif`;
  ctx.fillText('ঠাট্টা স্টুডিও দিয়ে বানানো 🎬', w / 2, h * 0.92);
  ctx.restore();
}

/** word-wrap for the burned subtitle bar (Bangla-friendly, up to 2 lines) */
function wrapCue(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  if (ctx.measureText(text).width <= maxW) return [text];
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  if (lines.length > 2) {
    // squeeze into exactly two ellipsized lines
    const joined = lines.join(' ');
    let a = joined;
    while (a.length > 1 && ctx.measureText(a + '…').width > maxW) a = a.slice(0, -1);
    return [a + '…'];
  }
  return lines;
}

/**
 * Phase 6 — clean cinema subtitle bar: translucent black band + white
 * Bangla text + a subtle 1-frame-in fade. Scales with the render size.
 */
function drawSubtitleBar(
  ctx: CanvasRenderingContext2D,
  text: string,
  /** 0..1 progress inside the cue (drives the soft fade) */
  progress: number,
  w: number,
  h: number,
) {
  const fade = Math.min(1, Math.min(progress / 0.12, (1 - progress) / 0.12));
  const fontSize = Math.round(h * 0.045);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, fade));
  ctx.font = `600 ${fontSize}px "Hind Siliguri", sans-serif`;
  const maxW = w * 0.82;
  const lines = wrapCue(ctx, text.trim(), maxW);
  const lh = fontSize * 1.4;
  const barH = lines.length * lh + h * 0.026;
  const barY = h - barH - h * 0.024;
  ctx.fillStyle = 'rgba(8, 6, 4, 0.62)';
  ctx.beginPath();
  ctx.roundRect(0, barY, w, barH, Math.min(w * 0.02, 18));
  ctx.fill();
  ctx.fillStyle = '#fffdf5';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((line, i) => {
    ctx.fillText(line, w / 2, barY + h * 0.013 + lh / 2 + i * lh);
  });
  ctx.restore();
}
