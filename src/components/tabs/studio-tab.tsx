"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useStudio } from "@/lib/store";
import {
  buildExportAudio,
  episodeTiming,
  locateInEpisode,
  sceneBeatWindows,
} from "@/lib/cartoon/episode";
import SoundStudio from "@/components/studio/sound-studio";
import {
  musicPeaks,
  musicTrackOf,
  musicUrl,
  type MusicTrackId,
} from "@/lib/audio/music";
import {
  AUTO_SFX_OF,
  sfxDefOf,
  sfxUrl,
  type SfxId,
} from "@/lib/audio/sfx";
import SceneStrip from "@/components/studio/scene-strip";
import ScriptDialog from "@/components/studio/script-dialog";
import AiCopilot from "@/components/studio/ai-copilot";
import { useIsOnline } from "@/lib/ai-client";
import InteractionDialog from "@/components/studio/interaction-dialog";
import EasingCurvePicker from "@/components/studio/easing-curve-picker";
import PoseEditor from "@/components/studio/pose-editor";
import VoiceMapping from "@/components/studio/voice-mapping";
import { QualityPicker } from "@/components/studio/quality-picker";
import { StorageManager } from "@/components/studio/storage-manager";
import {
  exportVideoWebCodecs,
  ExportCancelled,
  webCodecsAvailable,
  type ExportBeatAudio,
  type ExportEndCard,
  type ExportSubtitle,
} from "@/lib/cartoon/exporter";
import { exportGif } from "@/lib/cartoon/gif-exporter";
import {
  buildComicPageJpeg,
  jpegToPdfBlob,
  COMIC_H,
  COMIC_W,
} from "@/lib/cartoon/comic";
import PublishDialog from "@/components/studio/publish-dialog";
import PublishAssistant from "@/components/studio/publish-assistant";
import ThumbnailDialog from "@/components/studio/thumbnail-dialog";
import {
  deleteLocalProject,
  duplicateLocalProject,
  getLocalProject,
  listLocalProjects,
  localProjectStats,
  renameLocalProject,
  saveLocalProject,
  setLocalProjectSeries,
  upsertLocalProjectRaw,
  type LocalProjectMeta,
} from "@/lib/local-projects";
import { applyCastToData } from "@/lib/backup";
import {
  cuesToSrt,
  downloadTextFile,
  srtFileName,
} from "@/lib/cartoon/srt";
import {
  cancelScheduledAutosave,
  flushAutosave,
  markSessionClean,
  markSessionOpen,
  readLatestAutosave,
  scheduleAutosave,
  wasUncleanExit,
} from "@/lib/autosave";
import { applyTemplate, TEMPLATES } from "@/lib/cartoon/templates";
import GuidedTour, {
  markTourDone,
  tourAlreadyDone,
  type TourStep,
} from "@/components/studio/guided-tour";
import {
  ACTION_OPTIONS,
  BG_OPTIONS,
  DECOR_OPTIONS,
  EASING_OPTIONS,
  PATH_STYLE_OPTIONS,
  PROP_OPTIONS,
  SECONDARY_ACTIONS,
  SPEED_OPTIONS,
  TIME_OF_DAY_OPTIONS,
  VOICE_SPEED_OPTIONS,
  WEATHER_OPTIONS,
  makeDesign,
  newId,
  sanitizeCustomEasing,
  sanitizePoseOffset,
} from "@/lib/cartoon/presets";
import { CartoonStage } from "@/lib/cartoon/engine";
import {
  getCachedAudio,
  generateVoice,
  restoreVoiceAudio,
  setCachedAudio,
} from "@/lib/tts-cache";
import { normalizeEpisodes } from "@/lib/cartoon/presets";
import type {
  ActionName,
  CharacterDesign,
  CustomEasing,
  EasingName,
  EmoteName,
  EpisodeScene,
  PathStyle,
  PoseOffset,
  PropName,
  Scene,
  SceneBeat,
  SceneSfxEvent,
} from "@/lib/cartoon/types";
import { EMOTE_META } from "@/lib/cartoon/emotes";
import TimelineEditor, {
  type TimelineActor,
  type TimelineBeat,
  type TimelineMusic,
  type TimelineSfx,
} from "@/components/studio/timeline-editor";
import {
  ArrowDown,
  ArrowUp,
  AudioLines,
  BadgeCheck,
  Bot,
  Captions,
  Cloud,
  Compass,
  Copy,
  Download,
  FileDown,
  FileText,
  FileUp,
  Film,
  FolderOpen,
  HardDrive,
  Image as ImageIcon,
  Keyboard,
  LayoutTemplate,
  Maximize2,
  Megaphone,
  MessageSquare,
  Mic,
  Palette,
  Pause,
  Pencil,
  Play,
  Redo2,
  Save,
  Search,
  Share2,
  Square,
  Theater,
  Trash2,
  Undo2,
  UserPlus,
  Users,
  Video,
  Volume2,
  X,
} from "lucide-react";

interface ProjectMeta {
  id: string;
  name: string;
  series?: string;
  updatedAt: string;
}

const bnNum = (n: number | string) => String(n).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[+d]);

/** ক্যারেক্টারপ্রতি টাইমলাইনের রঙ (টাইমলাইন ব্লক + রো) */
const ACTOR_COLORS = [
  "#ea580c",
  "#0d9488",
  "#7c3aed",
  "#dc2626",
  "#15803d",
  "#b45309",
  "#be185d",
  "#4d7c0f",
];

function actorColorOf(uid: string, characters: { uid: string }[]): string {
  const idx = characters.findIndex((c) => c.uid === uid);
  return ACTOR_COLORS[(idx >= 0 ? idx : 0) % ACTOR_COLORS.length];
}

/** কীবোর্ড শর্টকাট চিট-শিট */
const SHORTCUTS: { keys: string; label: string }[] = [
  { keys: "Space", label: "প্লে / থামান" },
  { keys: "Ctrl + Z", label: "আনডু — আগের ধাপে ফিরুন" },
  { keys: "Ctrl + Shift + Z", label: "রিডু — আবার এগিয়ে যান" },
  { keys: "Ctrl + Y", label: "রিডু (বিকল্প)" },
];

// Phase 1 (Day 1–10) — guided tour script: stage → timeline → voice → export
const TOUR_STEPS: TourStep[] = [
  {
    targetId: "tour-stage",
    title: "এটাই আপনার মঞ্চ!",
    body: "ক্যারেক্টার টেনে সরান, সাইজ ও গভীরতা (3D) বদলান — মঞ্চের সবকিছু আপনার হাতে।",
  },
  {
    targetId: "tour-timeline",
    title: "টাইমলাইনে গল্প সাজান",
    body: "প্রতিটি দৃশ্য (বিট) একটি রঙিন ব্লক — টেনে সময় বদলান, কিনারা টেনে দৈর্ঘ্য কমান-বাড়ান।",
  },
  {
    targetId: "tour-voice",
    title: "সংলাপ + বাংলা ভয়েস",
    body: "নিচের ফর্মে সংলাপ লিখে 'ভয়েস বানান' চাপুন — ক্যারেক্টার ঠোঁট মিলিয়ে কথা বলবে!",
  },
  {
    targetId: "tour-export",
    title: "ভিডিও এক্সপোর্ট",
    body: "রেডি হলে এক ক্লিকে MP4 — YouTube/Facebook এ সরাসরি আপলোড করুন। কাজ স্বয়ংক্রিয় ব্যাকআপ হয়, ভয় নেই!",
  },
];

function pickMime(): { mime: string; ext: string } {
  const candidates = [
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  if (typeof MediaRecorder === "undefined") return { mime: "", ext: "webm" };
  for (const m of candidates) {
    if (MediaRecorder.isTypeSupported(m)) {
      return { mime: m, ext: m.startsWith("video/mp4") ? "mp4" : "webm" };
    }
  }
  return { mime: "", ext: "webm" };
}

export default function StudioTab({
  onOpenCreator,
}: {
  onOpenCreator?: () => void;
}) {
  const {
    designs,
    scenes,
    activeSceneId,
    setBackground,
    addPlaced,
    updatePlaced,
    removePlaced,
    addBeat,
    updateBeat,
    removeBeat,
    moveBeat,
    moveBeatTo,
    setDesigns,
    setActiveScene,
    setActiveSceneId,
    loadEpisodes,
    addCameraShot,
    updateCameraShot,
    removeCameraShot,
    setCameraShake,
    setSfxEvents,
    setSceneEnvironment,
    addDecor,
    updateDecor,
    removeDecor,
    undo,
    redo,
    canUndo,
    canRedo,
  } = useStudio();

  /** the scene currently on the stage (Phase 2 — the active EpisodeScene's Scene) */
  const scene = useMemo(
    () => (scenes.find((es) => es.id === activeSceneId) ?? scenes[0]).scene,
    [scenes, activeSceneId],
  );

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<CartoonStage | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const destRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const exportingRef = useRef(false);
  const editorCardRef = useRef<HTMLDivElement | null>(null);
  const playingAudioRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const selectedBeatIdRef = useRef<string | null>(null);
  const rateRef = useRef(1);
  const lastTimePushRef = useRef(0);
  const designsRef = useRef(designs);

  // ---- Phase 4 — সাউন্ড স্টুডিও: realtime music + SFX ----
  const musicElRef = useRef<HTMLAudioElement | null>(null);
  const sfxFiredRef = useRef<Set<string>>(new Set());
  const lastSceneTRef = useRef(0);
  const [soundOpen, setSoundOpen] = useState(false);
  const [musicPeaksState, setMusicPeaksState] = useState<number[] | null>(null);

  const [playing, setPlaying] = useState(false);
  const [activeBeatIds, setActiveBeatIds] = useState<Set<string>>(new Set());
  const [currentTime, setCurrentTime] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [audioVersion, setAudioVersion] = useState(0);
  const [genBusyId, setGenBusyId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  // Phase 2 — মাল্টি-সিন এপিসোড: play/export the WHOLE episode vs one scene
  const [episodePlay, setEpisodePlay] = useState(true);
  const [exportScope, setExportScope] = useState<"episode" | "scene">("episode");
  const episodeRef = useRef(false);

  // beat editor state
  const [editingBeatId, setEditingBeatId] = useState<string | null>(null);
  const [selectedBeatId, setSelectedBeatId] = useState<string | null>(null);
  const [actorUid, setActorUid] = useState("");
  const [action, setAction] = useState<ActionName>("talk");
  const [duration, setDuration] = useState(3);
  const [text, setText] = useState("");
  const [moveTo, setMoveTo] = useState(50);
  // Sprint 6 — 3D depth target for walk/run beats
  const [moveZ, setMoveZ] = useState(0);
  const [beatSpeed, setBeatSpeed] = useState(1);
  const [beatEasing, setBeatEasing] = useState<EasingName>("easeInOut");
  const [beatCustomEasing, setBeatCustomEasing] = useState<CustomEasing>([0.3, 0.6, 0.7, 0.2]);
  // Phase 3 — advanced beat animation state
  const [beatAction2, setBeatAction2] = useState<ActionName | "_none">("_none");
  const [beatPathStyle, setBeatPathStyle] = useState<PathStyle>("straight");
  const [beatPoseOffset, setBeatPoseOffset] = useState<PoseOffset | undefined>(undefined);
  const [poseEditorOpen, setPoseEditorOpen] = useState(false);
  // Phase 12 — per-beat emote ("_auto" = no manual emote)
  const [beatEmote, setBeatEmote] = useState<EmoteName | "_auto">("_auto");
  // TTS voice speaking rate for this line (0.5..2) — Sprint 5
  const [voiceSpeed, setVoiceSpeed] = useState(1);
  // null = auto (end of this actor's track); number = pinned absolute start
  const [beatStart, setBeatStart] = useState<number | null>(null);

  // projects
  const [saveOpen, setSaveOpen] = useState(false);
  const [loadOpen, setLoadOpen] = useState(false);
  const [projectName, setProjectName] = useState("");
  // Phase 14 — সিরিজ: the loaded/current episode's series tag (library grouping)
  const [projectSeries, setProjectSeries] = useState("");
  const [projects, setProjects] = useState<ProjectMeta[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [saving, setSaving] = useState(false);
  const [cloudError, setCloudError] = useState(false);
  const [loadTab, setLoadTab] = useState("device");
  const [localProjects, setLocalProjects] = useState<LocalProjectMeta[]>([]);

  // Phase 1 (Day 1–10) — templates / auto-save / crash recovery / guided tour
  const [templatesOpen, setTemplatesOpen] = useState(false);
  // Phase 2/3 — script importer + two-character interactions
  const [scriptOpen, setScriptOpen] = useState(false);
  const [interactionsOpen, setInteractionsOpen] = useState(false);
  // Phase 9 — AI সহকারী (ideas/storyboard/punch-up), offline হলে লুকানো
  const online = useIsOnline();
  const [aiOpen, setAiOpen] = useState(false);
  const [aiScriptDraft, setAiScriptDraft] = useState("");
  const [tourOpen, setTourOpen] = useState(false);
  const [recoverAt, setRecoverAt] = useState<number | null>(null);
  const [lastSaved, setLastSaved] = useState<number | null>(null);

  // Sprint 7 — premium export
  const [exportOpen, setExportOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [exportQuality, setExportQuality] = useState<"720" | "1080">("720");
  const [exportFps, setExportFps] = useState(30);
  const [exportTags, setExportTags] = useState(true);
  const [exportFade, setExportFade] = useState(true);
  const [exportTitle, setExportTitle] = useState("");
  const [exportProgress, setExportProgress] = useState<{
    done: number;
    total: number;
    phase: string;
  } | null>(null);
  const cancelExportRef = useRef(false);
  const fastExport = webCodecsAvailable();

  // Phase 6 — এক্সপোর্ট ও শেয়ার: subtitles, GIF, thumbnail, share
  const [exportSubs, setExportSubs] = useState(true);
  const [thumbOpen, setThumbOpen] = useState(false);
  const [gifBusy, setGifBusy] = useState(false);
  const lastMp4Ref = useRef<Blob | null>(null);
  const [canShareMp4, setCanShareMp4] = useState(false);
  // Phase 7 — গ্যালারি + project/character file import-export
  const [publishOpen, setPublishOpen] = useState(false);
  // Phase 13 — AI পাবলিশ সহকারী (ইউটিউব মেটাডেটা), offline হলে লুকানো
  const [assistantOpen, setAssistantOpen] = useState(false);
  // Phase 13 — পর্ব লাইব্রেরি: search + rename + duplicate
  const [librarySearch, setLibrarySearch] = useState("");
  const [renameTarget, setRenameTarget] = useState<{
    id: string;
    name: string;
    cloud: boolean;
  } | null>(null);
  const [renameValue, setRenameValue] = useState("");
  // Phase 14 — সিরিজ: per-row series tag editor + library filters + cast sync
  const [seriesTarget, setSeriesTarget] = useState<{
    id: string;
    name: string;
    cloud: boolean;
    series: string;
  } | null>(null);
  const [seriesValue, setSeriesValue] = useState("");
  const [localSeriesFilter, setLocalSeriesFilter] = useState<string | null>(null);
  const [cloudSeriesFilter, setCloudSeriesFilter] = useState<string | null>(null);
  const [castSyncOpen, setCastSyncOpen] = useState(false);
  const [castSyncSeries, setCastSyncSeries] = useState("");
  const [castSyncBusy, setCastSyncBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const charInputRef = useRef<HTMLInputElement | null>(null);
  // Phase 8 — অফলাইন স্টোরেজ ম্যানেজার + স্টেজ pinch-zoom
  const [storageOpen, setStorageOpen] = useState(false);
  const [stageZoom, setStageZoom] = useState({ zoom: 1, panX: 0, panY: 0 });
  const stageZoomRef = useRef({ zoom: 1, panX: 0, panY: 0 });
  // Phase 11 — কমিক সংলাপ বাবল (লাইভ + এক্সপোর্ট) ও কমিক পেজ এক্সপোর্ট
  const [showBubbles, setShowBubblesState] = useState(true);
  const [exportBubbles, setExportBubbles] = useState(true);
  const [comicBusy, setComicBusy] = useState(false);
  // Phase 12 — ইউটিউব এন্ড-কার্ড + চ্যানেল ওয়াটারমার্ক
  const [exportEndCard, setExportEndCard] = useState(false);
  const [exportChannel, setExportChannel] = useState("");
  const [exportNext, setExportNext] = useState("");
  const [exportWatermark, setExportWatermark] = useState("");
  // Phase 14 — সিরিজ ইন্ট্রো কার্ড (MP4-এর শুরুতে অ্যানিমেটেড ওপেনিং)
  const [exportIntro, setExportIntro] = useState(false);
  const [exportIntroSeries, setExportIntroSeries] = useState("");
  const [exportIntroEpisode, setExportIntroEpisode] = useState("");
  useEffect(() => {
    setShowBubblesState(localStorage.getItem("thatta.showBubbles") !== "0");
  }, []);
  const setShowBubbles = (on: boolean) => {
    setShowBubblesState(on);
    localStorage.setItem("thatta.showBubbles", on ? "1" : "0");
  };
  useEffect(() => {
    stageRef.current?.setShowBubbles(showBubbles);
  }, [showBubbles]);

  // ---------- stage lifecycle ----------
  // advanceEpisodeRef: the onFinish callback below is created ONCE, so the
  // latest episode-advance logic is reached through a ref (updated per render).
  const advanceEpisodeRef = useRef<() => boolean>(() => false);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const stage = new CartoonStage(canvas, {
      onBeatStart: (beat, offset) => {
        setActiveBeatIds((prev) => new Set(prev).add(beat.id));
        playBeatAudio(beat, offset);
      },
      onBeatEnd: (beat) => {
        setActiveBeatIds((prev) => {
          const next = new Set(prev);
          next.delete(beat.id);
          return next;
        });
        stopBeatAudio(beat.id);
      },
      onTime: (t) => {
        // throttle React updates to ~20fps for the playhead
        const now = performance.now();
        if (now - lastTimePushRef.current > 50) {
          lastTimePushRef.current = now;
          setCurrentTime(t);
        }
        // Phase 4 — fire SFX events that crossed their scene time
        lastSceneTRef.current = t;
        const st = useStudio.getState();
        const cur = st.scenes.find((es) => es.id === st.activeSceneId);
        const events = cur?.scene.audio?.sfx ?? [];
        for (const e of events) {
          if (sfxFiredRef.current.has(e.id)) continue;
          if (e.at <= t && t - e.at < 0.4) {
            sfxFiredRef.current.add(e.id);
            void playSfx(e.sfx, e.volume ?? 1);
          }
        }
      },
      onFinish: () => {
        stopAllAudio();
        stopSceneMusic();
        const advanced = advanceEpisodeRef.current();
        if (!advanced) {
          setPlaying(false);
          setActiveBeatIds(new Set());
          if (exportingRef.current) {
            recorderRef.current?.stop();
            recorderRef.current = null;
          }
        }
      },
    });
    stageRef.current = stage;
    return () => {
      stage.dispose();
      stageRef.current = null;
    };
  }, []);

  useEffect(() => {
    stageRef.current?.setScene(scene, designs);
  }, [scene, designs]);

  // ---------- Phase 1: auto-save + crash recovery (Day 1–10) ----------
  useEffect(() => {
    designsRef.current = designs;
  }, [designs]);

  // debounced backup (3 s) on every store change — never blocks editing
  useEffect(() => {
    const unsub = useStudio.subscribe((s) => {
      if (!s.designs || !s.scenes?.length) return;
      scheduleAutosave(s.designs, s.scenes, (at) => setLastSaved(at));
    });
    return () => {
      unsub();
      cancelScheduledAutosave();
    };
  }, []);

  // clean-exit bookkeeping — absence of the flag = previous session died
  useEffect(() => {
    markSessionOpen();
    const onHide = () => {
      const s = useStudio.getState();
      flushAutosave(s.designs, s.scenes);
      markSessionClean();
    };
    window.addEventListener("pagehide", onHide);
    window.addEventListener("beforeunload", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("beforeunload", onHide);
    };
  }, []);

  // crash recovery: the previous session ended without cleanup.
  // Race-proof: register the hydration listener FIRST, then check
  // hasHydrated() (the event never fires for an already-finished
  // hydration), and keep a timer fallback in case hydration stalls.
  useEffect(() => {
    let ran = false;
    const check = () => {
      if (ran) return;
      ran = true;
      const unclean = wasUncleanExit();
      const backup = readLatestAutosave();
      if (!unclean || !backup) return;
      const current = useStudio.getState();
      const same =
        JSON.stringify(current.designs) === JSON.stringify(backup.designs) &&
        JSON.stringify(current.scenes) === JSON.stringify(backup.scenes);
      if (same) {
        toast({
          title: "শেষবার অ্যাপ হঠাৎ বন্ধ হয়েছিল",
          description: "চিন্তা নেই — আপনার কাজ অক্ষত আছে ✅",
        });
      } else {
        setRecoverAt(backup.savedAt);
      }
    };
    const off = useStudio.persist.onFinishHydration(check);
    if (useStudio.persist.hasHydrated()) {
      off();
      check();
      return;
    }
    const fallback = setTimeout(() => {
      off();
      check();
    }, 1500);
    return () => {
      off();
      clearTimeout(fallback);
    };
  }, []);

  // guided tour auto-opens once for first-time users
  useEffect(() => {
    if (tourAlreadyDone()) return;
    const t = setTimeout(() => setTourOpen(true), 900);
    return () => clearTimeout(t);
  }, []);

  // audio-aware durations + viseme lip-sync envelopes + timeline data stay in sync
  useEffect(() => {
    const { durMap, envMap, wideMap } = buildAudioMaps(scene);
    const stage = stageRef.current;
    stage?.setDurations(durMap);
    stage?.setEnvelopes(envMap, wideMap);
  }, [scene.beats, audioVersion]);

  // global playback speed
  useEffect(() => {
    rateRef.current = playbackRate;
    stageRef.current?.setPlaybackRate(playbackRate);
  }, [playbackRate]);

  // Sprint 7 — cold cache: rebuild voices from the offline IndexedDB store
  // (previously generated dialogue works again even with zero network)
  // Phase 2 — rebuild for EVERY scene of the episode (episode playback
  // and episode export need voices from scenes you are not editing)
  useEffect(() => {
    let alive = true;
    const run = async () => {
      let changed = false;
      for (const es of scenes) {
        for (const b of es.scene.beats) {
          if (!b.text.trim() || getCachedAudio(b.id)) continue;
          const design = designs.find(
            (d) =>
              d.id === es.scene.characters.find((c) => c.uid === b.actorUid)?.designId,
          );
          const restored = await restoreVoiceAudio(
            b.text.trim(),
            design?.voice ?? "tongtong",
            b.voiceSpeed ?? 1,
            design?.voicePitch ?? 0,
          );
          if (!alive) return;
          if (restored) {
            setCachedAudio(b.id, restored);
            changed = true;
          }
        }
      }
      if (changed && alive) setAudioVersion((v) => v + 1);
    };
    run();
    return () => {
      alive = false;
    };
  }, [scenes, designs]);

  // keep a ref of the selected beat for pointer callbacks
  useEffect(() => {
    selectedBeatIdRef.current = selectedBeatId;
  }, [selectedBeatId]);

  // drag characters + walk-target flag directly on the stage
  useEffect(() => {
    stageRef.current?.setInteractions({
      onPick: (uid) => {
        setSelectedBeatId(null);
        stageRef.current?.setEditBeat(null);
      },
      onDrag: (uid, pct) => updatePlaced(uid, { x: Math.round(pct * 10) / 10 }),
      onDragEnd: (uid, pct) => updatePlaced(uid, { x: Math.round(pct * 10) / 10 }),
      onDragTarget: (pct) => {
        if (selectedBeatIdRef.current) {
          updateBeat(selectedBeatIdRef.current, {
            moveTo: Math.round(pct * 10) / 10,
          });
        }
      },
      onDragTargetEnd: (pct) => {
        if (selectedBeatIdRef.current) {
          updateBeat(selectedBeatIdRef.current, {
            moveTo: Math.round(pct * 10) / 10,
          });
        }
      },
      // Phase 8 — two-finger pinch-zoom: zoom is cumulative from the engine,
      // pan arrives as per-move deltas that we accumulate (clamped later)
      onPinch: (g) => {
        const prev = stageZoomRef.current;
        const next = {
          zoom: g.zoom,
          panX: prev.panX + g.panX,
          panY: prev.panY + g.panY,
        };
        // keep the scaled canvas covering its frame: max pan ≈ (z-1)/2z of view
        const maxX = ((next.zoom - 1) * 1280) / (2 * next.zoom);
        const maxY = ((next.zoom - 1) * 720) / (2 * next.zoom);
        next.panX = Math.max(-maxX, Math.min(maxX, next.panX));
        next.panY = Math.max(-maxY, Math.min(maxY, next.panY));
        stageZoomRef.current = next;
        setStageZoom(next);
      },
    });
  }, [updatePlaced, updateBeat]);

  /** Phase 8 — floating chip: return the stage to fit-view (১:১) */
  const resetStageZoom = () => {
    stageRef.current?.resetStageZoom();
    stageZoomRef.current = { zoom: 1, panX: 0, panY: 0 };
    setStageZoom({ zoom: 1, panX: 0, panY: 0 });
  };

  // keyboard shortcuts: Space play/pause • Ctrl+Z undo • Ctrl+Shift+Z / Ctrl+Y redo
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing =
        !!el &&
        (el.tagName === "INPUT" ||
          el.tagName === "TEXTAREA" ||
          el.tagName === "SELECT" ||
          el.isContentEditable);
      if (e.code === "Space" && !typing) {
        e.preventDefault();
        handlePlay();
        return;
      }
      if (typing) return;
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (key === "y") {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [playing, scene.beats, undo, redo]);

  const stopBeatAudio = (beatId: string) => {
    const el = playingAudioRef.current.get(beatId);
    if (el) {
      el.pause();
      el.onended = null;
      playingAudioRef.current.delete(beatId);
    }
  };

  const stopAllAudio = () => {
    for (const el of playingAudioRef.current.values()) {
      el.pause();
      el.onended = null;
    }
    playingAudioRef.current.clear();
  };

  // ---------- Phase 4 — সাউন্ড স্টুডিও: realtime soundtrack ----------
  // (only refs + module imports inside — safe to close over from the
  //  one-time stage callbacks above)

  /** route a media element into the realtime-export recorder graph */
  const hookExportAudio = (el: HTMLAudioElement) => {
    if (!exportingRef.current || !audioCtxRef.current || !destRef.current) return;
    if (el.dataset.exportHooked) return;
    el.dataset.exportHooked = "1";
    try {
      const src = audioCtxRef.current.createMediaElementSource(el);
      src.connect(destRef.current);
      src.connect(audioCtxRef.current.destination);
    } catch {
      /* already hooked or unsupported — ignore */
    }
  };

  const playSfx = async (sfxId: string, volume: number) => {
    try {
      const url = await sfxUrl(sfxId as SfxId);
      if (!url) return;
      const el = new Audio(url);
      el.volume = Math.max(0, Math.min(1, volume));
      hookExportAudio(el);
      el.play().catch(() => {});
    } catch {
      /* one failed SFX never breaks playback */
    }
  };

  const stopSceneMusic = () => {
    if (musicElRef.current) {
      musicElRef.current.pause();
      musicElRef.current = null;
    }
  };

  /** audio-aware length of a scene (mirrors the timeline's total) */
  const sceneLengthOf = (sc: Scene) => {
    let total = 0;
    for (const b of sc.beats) {
      const st = typeof b.start === "number" && b.start >= 0 ? b.start : 0;
      const a = getCachedAudio(b.id);
      const dur = Math.max(0.3, a ? Math.max(b.duration, a.duration + 0.3) : b.duration);
      total = Math.max(total, st + dur);
    }
    return Math.max(total, 1.2);
  };

  /**
   * Start the scene's background music (looping) + arm its SFX
   * events. Events at/before `fromT` are marked fired (they are in
   * the past — a seek must not replay them).
   */
  const startSceneAudio = (sc: Scene) => {
    stopSceneMusic();
    const events = sc.audio?.sfx ?? [];
    sfxFiredRef.current = new Set(
      events.filter((e) => e.at <= lastSceneTRef.current + 0.001).map((e) => e.id),
    );
    const musicId = sc.audio?.music;
    if (!musicId || musicId === "none") return;
    const vol = Math.max(0, Math.min(1, sc.audio?.musicVolume ?? 0.55));
    musicUrl(musicId as MusicTrackId, sceneLengthOf(sc))
      .then((url) => {
        if (!url) return;
        const el = new Audio(url);
        el.loop = true;
        el.volume = vol;
        hookExportAudio(el);
        musicElRef.current = el;
        el.play().catch(() => {});
      })
      .catch(() => {});
  };

  /**
   * অটো-সিঙ্ক bookkeeping: when a beat is added/edited, replace its
   * auto SFX with the one matching its CURRENT action.
   */
  const syncAutoSfxForBeat = (beat: SceneBeat) => {
    const desired = AUTO_SFX_OF(beat.action);
    const st = useStudio.getState();
    const cur = st.scenes.find((es) => es.id === st.activeSceneId);
    if (!cur) return;
    const events = cur.scene.audio?.sfx ?? [];
    const stale = events.filter((e) => e.auto && e.beatId === beat.id && e.sfx !== desired);
    const hasDesired = desired != null && events.some((e) => e.beatId === beat.id && e.sfx === desired);
    if (stale.length === 0 && (desired == null || hasDesired)) return;
    const next = events.filter((e) => !(e.auto && e.beatId === beat.id && e.sfx !== desired));
    if (desired != null && !hasDesired) {
      next.push({
        id: newId(),
        sfx: desired,
        at: Math.max(0, Math.round((typeof beat.start === "number" && beat.start >= 0 ? beat.start : 0) * 20) / 20),
        volume: 1,
        auto: true,
        beatId: beat.id,
      });
    }
    setSfxEvents(next);
  };

  /** audio-aware durations + lip-sync envelopes for ONE scene (engine maps) */
  const buildAudioMaps = (sc: Scene) => {
    const durMap: Record<string, number> = {};
    const envMap: Record<string, number[]> = {};
    const wideMap: Record<string, number[]> = {};
    for (const b of sc.beats) {
      const a = getCachedAudio(b.id);
      if (a) {
        durMap[b.id] = Math.max(b.duration, a.duration + 0.3);
        const open = a.openEnv?.length ? a.openEnv : a.envelope;
        if (open?.length) {
          envMap[b.id] = open;
          if (a.wideEnv?.length) wideMap[b.id] = a.wideEnv;
        }
      }
    }
    return { durMap, envMap, wideMap };
  };

  const playBeatAudio = (beat: SceneBeat, offset = 0) => {
    const audio = getCachedAudio(beat.id);
    if (!audio) return;
    // during scrubbing (paused) we stay silent — audio only when actually playing
    if (!stageRef.current?.isPlaying()) return;
    stopBeatAudio(beat.id);
    const el = new Audio(audio.url);
    el.playbackRate = rateRef.current;
    try {
      (el as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true;
    } catch {
      /* older browsers */
    }
    if (offset > 0.05) {
      try {
        el.currentTime = offset;
      } catch {
        /* ignore */
      }
    }
    playingAudioRef.current.set(beat.id, el);
    el.onended = () => {
      playingAudioRef.current.delete(beat.id);
    };
    if (exportingRef.current && audioCtxRef.current && destRef.current) {
      try {
        const src = audioCtxRef.current.createMediaElementSource(el);
        src.connect(destRef.current);
        src.connect(audioCtxRef.current.destination);
      } catch {
        /* ignore */
      }
    }
    el.play().catch(() => {});
  };

  // ---------- playback ----------
  /**
   * Phase 2 — when a scene finishes during EPISODE playback, roll straight
   * into the next scene (stage.stop → swap scene → play from 0). Returns
   * true when another scene started; false when the episode is over.
   */
  const advanceEpisode = (): boolean => {
    if (!episodeRef.current) return false;
    const st = useStudio.getState();
    const idx = st.scenes.findIndex((es) => es.id === st.activeSceneId);
    const next = idx >= 0 ? st.scenes[idx + 1] : undefined;
    if (!next) return false;
    const stage = stageRef.current;
    if (!stage) return false;
    stopAllAudio();
    stopSceneMusic();
    setActiveBeatIds(new Set());
    stage.stop();
    // swap the stage synchronously (the [scene] effect re-syncs afterwards — idempotent)
    stage.setScene(next.scene, st.designs);
    setActiveSceneId(next.id);
    lastSceneTRef.current = 0;
    const ok = stage.play();
    if (!ok) {
      // empty scene → skip straight to the following one
      setActiveSceneId(next.id);
      const again = advanceEpisodeRef.current();
      if (!again) {
        setPlaying(false);
        if (exportingRef.current) {
          recorderRef.current?.stop();
          recorderRef.current = null;
        }
      }
      return again;
    }
    startSceneAudio(next.scene);
    return true;
  };
  advanceEpisodeRef.current = advanceEpisode;

  const handlePlay = () => {
    const stage = stageRef.current;
    if (!stage) return;
    if (playing) {
      episodeRef.current = false;
      stage.pause();
      stopAllAudio();
      stopSceneMusic();
      setPlaying(false);
      return;
    }
    const st = useStudio.getState();
    const multiScene = st.scenes.length > 1;
    episodeRef.current = episodePlay && multiScene;
    const hasAnyBeats = st.scenes.some((es) => es.scene.beats.length > 0);
    if (!hasAnyBeats) {
      toast({
        title: "কোনো দৃশ্য নেই",
        description: "আগে টাইমলাইনের নিচে ফর্ম থেকে অন্তত একটি দৃশ্য (বিট) যোগ করুন।",
        variant: "destructive",
      });
      return;
    }
    // playing an EPISODE always starts from scene 1; single-scene play
    // resumes from the playhead like before
    if (episodeRef.current) {
      const first = st.scenes[0];
      stage.stop();
      if (first.id !== st.activeSceneId) setActiveSceneId(first.id);
      stage.setScene(first.scene, st.designs);
    }
    const ok = stage.play();
    if (!ok) {
      // active scene empty but episode has content elsewhere → jump forward
      if (episodeRef.current && advanceEpisodeRef.current()) {
        setPlaying(true);
        return;
      }
      toast({
        title: "কোনো দৃশ্য নেই",
        description: "আগে টাইমলাইনের নিচে ফর্ম থেকে অন্তত একটি দৃশ্য (বিট) যোগ করুন।",
        variant: "destructive",
      });
      return;
    }
    // Phase 4 — start this scene's music + arm its SFX events
    lastSceneTRef.current = 0;
    startSceneAudio(episodeRef.current ? st.scenes[0].scene : scene);
    setPlaying(true);
  };

  const handleStop = () => {
    episodeRef.current = false;
    stageRef.current?.stop();
    stopAllAudio();
    stopSceneMusic();
    setPlaying(false);
    setActiveBeatIds(new Set());
    setCurrentTime(0);
    if (exportingRef.current) {
      recorderRef.current?.stop();
      recorderRef.current = null;
    }
  };

  /** stop playback before a scene-structure change (strip / switch) */
  const stopForSceneChange = () => {
    if (!playing && !stageRef.current?.isPlaying()) return;
    episodeRef.current = false;
    stageRef.current?.stop();
    stopAllAudio();
    stopSceneMusic();
    setPlaying(false);
    setActiveBeatIds(new Set());
  };

  // ---------- timeline ----------
  const effectiveDur = (b: SceneBeat) => {
    const a = getCachedAudio(b.id);
    return Math.max(0.3, a ? Math.max(b.duration, a.duration + 0.3) : b.duration);
  };

  const totalDuration = useMemo(() => {
    // multi-track: total = the furthest beat END (not the sum)
    let total = 0;
    for (const b of scene.beats) {
      const st = typeof b.start === "number" && b.start >= 0 ? b.start : 0;
      total = Math.max(total, st + effectiveDur(b));
    }
    return total;
  }, [scene.beats, audioVersion]);

  const timelineActors: TimelineActor[] = useMemo(
    () =>
      scene.characters.map((c) => ({
        uid: c.uid,
        name: designs.find((d) => d.id === c.designId)?.name ?? "অজানা",
        color: actorColorOf(c.uid, scene.characters),
      })),
    [scene.characters, designs],
  );

  const timelineBeats: TimelineBeat[] = useMemo(
    () =>
      scene.beats.map((b) => {
        const a = getCachedAudio(b.id);
        const opt = ACTION_OPTIONS.find((o) => o.id === b.action);
        return {
          id: b.id,
          actorUid: b.actorUid,
          start: typeof b.start === "number" && b.start >= 0 ? b.start : 0,
          actorName:
            designs.find(
              (d) => d.id === scene.characters.find((c) => c.uid === b.actorUid)?.designId,
            )?.name ?? "অজানা",
          actorColor: actorColorOf(b.actorUid, scene.characters),
          action: b.action,
          actionEmoji: opt?.emoji ?? "🎬",
          actionLabel: opt?.label ?? b.action,
          text: b.text,
          duration: effectiveDur(b),
          hasAudio: !!a,
          peaks: a?.peaks ?? null,
        };
      }),
    [scene.beats, scene.characters, designs, audioVersion],
  );

  // ---- Phase 4 — audio timeline rows ----
  const timelineMusic: TimelineMusic | null = useMemo(() => {
    const id = scene.audio?.music;
    if (!id || id === "none") return null;
    const def = musicTrackOf(id);
    if (!def) return null;
    return {
      id,
      name: def.name,
      emoji: def.emoji,
      volume: scene.audio?.musicVolume ?? 0.55,
      peaks: musicPeaksState,
    };
  }, [scene.audio?.music, scene.audio?.musicVolume, musicPeaksState]);

  const timelineSfx: TimelineSfx[] = useMemo(
    () =>
      (scene.audio?.sfx ?? []).map((e) => {
        const def = sfxDefOf(e.sfx);
        return {
          id: e.id,
          sfxId: e.sfx,
          emoji: def?.emoji ?? "🔔",
          label: def?.name ?? e.sfx,
          at: e.at,
          volume: e.volume ?? 1,
          auto: !!e.auto,
        };
      }),
    [scene.audio?.sfx],
  );

  const handleSfxMove = (id: string, at: number) => {
    setSfxEvents(
      (scene.audio?.sfx ?? []).map((e) => (e.id === id ? { ...e, at } : e)),
    );
  };

  const handleSfxRemove = (id: string) => {
    setSfxEvents((scene.audio?.sfx ?? []).filter((e) => e.id !== id));
  };

  // render + cache the waveform of the active scene's music track
  useEffect(() => {
    let alive = true;
    const id = scene.audio?.music;
    if (!id || id === "none") {
      setMusicPeaksState(null);
      return;
    }
    setMusicPeaksState(null);
    musicPeaks(id as MusicTrackId, Math.max(4, totalDuration))
      .then((p) => {
        if (alive) setMusicPeaksState(p);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [scene.audio?.music, totalDuration]);

  const handleSeek = (t: number) => {
    if (exportingRef.current) return;
    stopAllAudio();
    stopSceneMusic();
    lastSceneTRef.current = t;
    stageRef.current?.seek(t);
    setCurrentTime(t);
    // keep the soundtrack running from the new position
    if (stageRef.current?.isPlaying()) startSceneAudio(scene);
  };

  const handleTimelineSelect = (id: string) => {
    setSelectedBeatId(id);
    const b = scene.beats.find((x) => x.id === id);
    if (b) startEditBeat(b);
  };

  const handleTimelineResize = (id: string, newDuration: number) => {
    updateBeat(id, { duration: Math.round(newDuration * 10) / 10 });
  };

  const handleTimelineMove = (id: string, newStart: number, newActorUid?: string) => {
    moveBeatTo(id, newStart, newActorUid);
  };

  // ---------- voice generation ----------
  const genBeatVoice = async (beat: SceneBeat, silent = false) => {
    if (!beat.text.trim()) {
      if (!silent)
        toast({ title: "ডায়ালগ লিখুন আগে", description: "এই দৃশ্যে কোনো সংলাপ নেই।" });
      return;
    }
    const placed = scene.characters.find((c) => c.uid === beat.actorUid);
    const design = designs.find((d) => d.id === placed?.designId);
    setGenBusyId(beat.id);
    try {
      const audio = await generateVoice(
        beat.text,
        design?.voice ?? "tongtong",
        beat.voiceSpeed ?? 1,
        design?.voicePitch ?? 0,
      );
      setCachedAudio(beat.id, audio);
      setAudioVersion((v) => v + 1);
      if (!silent)
        toast({
          title: "ভয়েস রেডি 🔊",
          description: `${audio.duration.toFixed(1)} সেকেন্ডের অডিও তৈরি হয়েছে।`,
        });
    } catch (e: unknown) {
      if (!silent)
        toast({
          title: "ভয়েস তৈরি করা যায়নি",
          description: e instanceof Error ? e.message : "আবার চেষ্টা করুন।",
          variant: "destructive",
        });
    } finally {
      setGenBusyId(null);
    }
  };

  const genAllVoices = async () => {
    // Phase 2 — generate for EVERY scene of the episode (episode export
    // and episode playback need voices everywhere)
    const pending = scenes.flatMap((es) =>
      es.scene.beats.filter((b) => b.text.trim() && !getCachedAudio(b.id)),
    );
    if (pending.length === 0) {
      toast({ title: "সব ভয়েস আগেই রেডি ✅", description: "এখন প্লে করে দেখুন!" });
      return;
    }
    toast({
      title: `${bnNum(pending.length)}টি ভয়েস জেনারেট হচ্ছে...`,
      description: "প্রতিটি সংলাপের বাংলা ভয়েস তৈরি করা হচ্ছে।",
    });
    for (const b of pending) {
      await genBeatVoice(b, true);
    }
    toast({ title: "সব ভয়েস রেডি 🔊", description: "এখন ▶ প্লে চাপুন!" });
  };

  // ---------- export (Sprint 7 — premium MP4) ----------
  const downloadBlob = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 8000);
  };

  const openExportDialog = () => {
    if (playing) {
      toast({ title: "আগে প্লে বন্ধ করুন", variant: "destructive" });
      return;
    }
    const anyBeats = scenes.some((es) => es.scene.beats.length > 0);
    if (!anyBeats) {
      toast({
        title: "কোনো দৃশ্য নেই",
        description: "আগে বিট যোগ করুন, তারপর এক্সপোর্ট করুন।",
        variant: "destructive",
      });
      return;
    }
    setExportScope(scenes.length > 1 ? "episode" : "scene");
    // Phase 14 — prefill the intro card from the episode's own series tag
    setExportIntroSeries(projectSeries.trim());
    setExportOpen(true);
  };

  // ---- Phase 6 — shared deterministic episode frame renderer ----
  // One factory used by BOTH the MP4 (WebCodecs) and GIF export paths:
  // walks the scenes, renders each at its local time, and paints the
  // scene-boundary transitions (fade / circle wipe) exactly like playback.
  const buildEpisodeRenderer = (
    exportScenes: EpisodeScene[],
    episodeDesigns: CharacterDesign[],
    timing: ReturnType<typeof episodeTiming>,
    maps: ReturnType<typeof buildAudioMaps>[],
    hideTags: boolean,
    hideSubs: boolean,
    /** Phase 11 — comic speech bubbles replace the subtitle bar */
    bubbles = false,
    /** Phase 12 — custom channel watermark for the export */
    watermark = "",
  ) => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return null;
    let curIdx = -1;
    const offA = document.createElement("canvas");
    const offB = document.createElement("canvas");
    const TRANS = 0.45;
    const smooth = (x: number) => x * x * (3 - 2 * x);
    return (t: number) => {
      const { index, localT } = locateInEpisode(timing, t);
      if (index !== curIdx) {
        curIdx = index;
        const es = exportScenes[index];
        stage.prepareExportScene(es.scene, episodeDesigns);
        stage.setDurations(maps[index].durMap);
        stage.setEnvelopes(maps[index].envMap, maps[index].wideMap);
      }
      const es = exportScenes[index];
      const dur = timing.scenes[index]?.duration ?? 0;
      const trans = es.transition ?? "cut";
      const hasNext = index < exportScenes.length - 1;
      const prevTrans =
        index > 0 ? (exportScenes[index - 1].transition ?? "cut") : "cut";
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // ---- cartoon circle wipe OUT: reveal the next scene in a growing circle
      if (trans === "circle" && hasNext && localT > dur - TRANS) {
        stage.renderExportFrame(localT, {
          hideNameTags: hideTags || bubbles,
          hideSubs: hideSubs || bubbles,
          speechBubbles: bubbles,
          watermark: watermark || undefined,
        });
        const k = smooth(Math.max(0, Math.min(1, (localT - (dur - TRANS)) / TRANS)));
        offA.width = canvas.width;
        offA.height = canvas.height;
        offA.getContext("2d")?.drawImage(canvas, 0, 0);
        const nxt = exportScenes[index + 1];
        stage.prepareExportScene(nxt.scene, episodeDesigns);
        stage.setDurations(maps[index + 1].durMap);
        stage.setEnvelopes(maps[index + 1].envMap, maps[index + 1].wideMap);
        stage.renderExportFrame(0, {
          hideNameTags: hideTags || bubbles,
          hideSubs: hideSubs || bubbles,
          speechBubbles: bubbles,
          watermark: watermark || undefined,
        });
        offB.width = canvas.width;
        offB.height = canvas.height;
        offB.getContext("2d")?.drawImage(canvas, 0, 0);
        ctx.drawImage(offA, 0, 0);
        ctx.save();
        ctx.beginPath();
        ctx.arc(
          canvas.width / 2,
          canvas.height / 2,
          k * Math.hypot(canvas.width, canvas.height) * 0.5,
          0,
          Math.PI * 2,
        );
        ctx.clip();
        ctx.drawImage(offB, 0, 0);
        ctx.restore();
        // hand the stage back to THIS scene — later frames keep rendering it
        stage.prepareExportScene(es.scene, episodeDesigns);
        stage.setDurations(maps[index].durMap);
        stage.setEnvelopes(maps[index].envMap, maps[index].wideMap);
        return;
      }

      stage.renderExportFrame(localT, {
        hideNameTags: hideTags || bubbles,
        hideSubs: hideSubs || bubbles,
        speechBubbles: bubbles,
        watermark: watermark || undefined,
      });

      // ---- fade through black at the boundary (out on this scene, in on next)
      let black = 0;
      if (trans === "fade" && hasNext && localT > dur - TRANS) {
        black = Math.max(black, (localT - (dur - TRANS)) / TRANS);
      }
      if (prevTrans === "fade" && localT < TRANS) {
        black = Math.max(black, 1 - localT / TRANS);
      }
      if (black > 0.002) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, black);
        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.restore();
      }
    };
  };

  /** Phase 6 — burned subtitle cue list on the episode timeline */
  const buildSubtitleTrack = (
    exportScenes: EpisodeScene[],
    timing: ReturnType<typeof episodeTiming>,
  ): ExportSubtitle[] => {
    const audioOf = (id: string) => getCachedAudio(id);
    const cues: ExportSubtitle[] = [];
    exportScenes.forEach((es, i) => {
      const off = timing.scenes[i]?.offset ?? 0;
      for (const w of sceneBeatWindows(es.scene, audioOf)) {
        const beat = es.scene.beats.find((b) => b.id === w.id);
        if (beat && beat.text.trim()) {
          cues.push({
            start: off + w.start,
            end: off + w.end,
            text: beat.text.trim(),
          });
        }
      }
    });
    return cues;
  };

  /** Phase 6 — one-click social share of the exported MP4 (Web Share API) */
  const shareLastMp4 = async () => {
    const blob = lastMp4Ref.current;
    if (!blob) return;
    const fileName = `thatta-cartoon-${Date.now()}.mp4`;
    try {
      const file = new File([blob], fileName, { type: "video/mp4" });
      const nav = navigator as Navigator & {
        canShare?: (d: { files: File[] }) => boolean;
      };
      if (nav.canShare?.({ files: [file] }) && nav.share) {
        await nav.share({
          files: [file],
          title: "ঠাট্টা স্টুডিও কার্টুন",
          text: "আমার বানানো বাংলা কার্টুন দেখুন! 🎬",
        });
        return;
      }
      toast({
        title: "এই ব্রাউজারে সরাসরি শেয়ার নেই",
        description: "ভিডিওটি ডাউনলোড হয়ে আছে — WhatsApp/YouTube-এ আপলোড করুন।",
      });
    } catch {
      /* user cancelled the share sheet — nothing to do */
    }
  };

  /** Phase 7 — gallery publish payload (serialized project + stage frame) */
  const collectPublishPayload = () => {
    const canvas = canvasRef.current;
    if (!scenes.some((es) => es.scene.beats.length > 0)) return null;
    let thumbnail: string | null = null;
    try {
      if (canvas) {
        const t = document.createElement("canvas");
        t.width = 480;
        t.height = 270;
        const tc = t.getContext("2d");
        if (tc) {
          tc.drawImage(canvas, 0, 0, 480, 270);
          thumbnail = t.toDataURL("image/jpeg", 0.72);
        }
      }
    } catch {
      thumbnail = null; // canvas may be tainted — publish without thumb
    }
    const audioOf = (id: string) => getCachedAudio(id);
    const duration = episodeTiming(scenes, audioOf).total;
    return { data: serializeProject(), thumbnail, duration };
  };

  /** Phase 7 — project file (.json) export for backup/sharing */
  const exportProjectFile = () => {
    const payload = {
      app: "thatta-studio",
      version: 3,
      exportedAt: new Date().toISOString(),
      designs,
      scenes,
      activeSceneId,
      series: projectSeries,
    };
    downloadBlob(
      new Blob([JSON.stringify(payload)], { type: "application/json" }),
      `thatta-project-${Date.now()}.json`,
    );
    toast({
      title: "প্রজেক্ট ফাইল ডাউনলোড হয়েছে 📁",
      description: "যেকোনো ডিভাইসে 'ফাইল থেকে আনুন' দিয়ে খুলতে পারবেন।",
    });
  };

  /** Phase 7 — project file import (from disk) */
  const importProjectFile = async (file: File) => {
    try {
      const raw = await file.text();
      const parsed = JSON.parse(raw) as {
        designs?: unknown;
        scenes?: unknown;
        activeSceneId?: unknown;
        series?: unknown;
      };
      const imported = parseProject(JSON.stringify(parsed));
      if (!imported) throw new Error("invalid");
      loadEpisodes(imported.scenes, imported.designs, imported.activeSceneId);
      setProjectSeries(imported.series ?? "");
      toast({
        title: "প্রজেক্ট ফাইল খোলা হয়েছে 📁",
        description: `${bnNum(imported.scenes.length)}টি দৃশ্য লোড হয়েছে — প্লে করে দেখুন।`,
      });
    } catch {
      toast({
        title: "ফাইল খোলা যায়নি",
        description: "এটি ঠাট্টা স্টুডিওর .json প্রজেক্ট ফাইল নয়।",
        variant: "destructive",
      });
    }
  };

  /** Phase 7 — character pack export (cast only, template-friendly) */
  const exportCharacterPack = () => {
    const payload = { app: "thatta-studio-characters", version: 1, designs };
    downloadBlob(
      new Blob([JSON.stringify(payload)], { type: "application/json" }),
      `thatta-characters-${Date.now()}.json`,
    );
    toast({
      title: "ক্যারেক্টার প্যাক ডাউনলোড হয়েছে 🎭",
      description: `${bnNum(designs.length)}জন ক্যারেক্টার ফাইলে সেভ হয়েছে।`,
    });
  };

  /** Phase 7 — character pack import (adds to the current cast) */
  const importCharacterPack = async (file: File) => {
    try {
      const raw = await file.text();
      const parsed = JSON.parse(raw) as { designs?: unknown };
      const list = Array.isArray(parsed.designs) ? parsed.designs : null;
      if (!list || list.length === 0) throw new Error("empty");
      const imported = list
        .filter((d): d is Partial<CharacterDesign> => !!d && typeof d === "object")
        .map((d) => makeDesign(d));
      if (imported.length === 0) throw new Error("empty");
      setDesigns([...designs, ...imported]);
      toast({
        title: "ক্যারেক্টার যোগ হয়েছে 🎭",
        description: `${bnNum(imported.length)}জন নতুন ক্যারেক্টার কাস্টে ঢুকেছে।`,
      });
    } catch {
      toast({
        title: "ক্যারেক্টার ফাইল খোলা যায়নি",
        description: "এটি ঠাট্টা স্টুডিওর ক্যারেক্টার প্যাক নয়।",
        variant: "destructive",
      });
    }
  };

  /** deterministic frame-by-frame MP4 (WebCodecs) — fast & flawless */
  const runFastExport = async () => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;
    const st = useStudio.getState();
    const isEpisode = exportScope === "episode" && st.scenes.length > 1;
    const exportScenes: EpisodeScene[] = isEpisode
      ? st.scenes
      : [
          {
            id: st.activeSceneId,
            name: st.scenes.find((es) => es.id === st.activeSceneId)?.name ?? "দৃশ্য",
            scene,
          },
        ];
    if (exportScenes.every((es) => es.scene.beats.length === 0)) {
      toast({
        title: "কোনো দৃশ্য নেই",
        description: "আগে বিট যোগ করুন, তারপর এক্সপোর্ট করুন।",
        variant: "destructive",
      });
      return;
    }
    cancelExportRef.current = false;
    setExporting(true);
    setExportProgress({ done: 0, total: 1, phase: "শুরু হচ্ছে" });
    stage.stop();
    try {
      const audioOf = (id: string) => getCachedAudio(id);
      const timing = episodeTiming(exportScenes, audioOf);
      // Phase 4 — full mix: dialogue + per-scene music + SFX events
      const buses: ExportBeatAudio[] = await buildExportAudio(exportScenes, timing, audioOf);
      // per-scene engine maps: correct walk timing + lip-sync while rendering
      const maps = exportScenes.map((es) => buildAudioMaps(es.scene));
      const hi = exportQuality === "1080";
      // Phase 6 — shared renderer (transitions included), used by GIF too
      const renderFrame = buildEpisodeRenderer(
        exportScenes,
        st.designs,
        timing,
        maps,
        !exportTags,
        exportSubs,
        exportBubbles,
        exportWatermark,
      );
      if (!renderFrame) return;
      const result = await exportVideoWebCodecs(
        canvas,
        renderFrame,
        timing.total,
        buses,
        {
          fps: exportFps,
          width: hi ? 1920 : 1280,
          height: hi ? 1080 : 720,
          bitrate: hi ? 9_000_000 : 5_000_000,
          hideNameTags: !exportTags,
          fadeInOut: exportFade,
          titleText: exportTitle,
          // Phase 12 — YouTube end card baked after the last scene
          endCard:
            exportEndCard && exportChannel.trim()
              ? ({
                  channel: exportChannel.trim(),
                  next: exportNext.trim() || undefined,
                } satisfies ExportEndCard)
              : undefined,
          // Phase 14 — animated series intro card baked before the title card
          introCard:
            exportIntro && exportIntroSeries.trim()
              ? {
                  series: exportIntroSeries.trim(),
                  episode:
                    exportIntroEpisode.trim() ||
                    projectName.trim() ||
                    exportTitle.trim() ||
                    undefined,
                }
              : undefined,
          // bubbles replace the burned subtitle bar when enabled
          subtitles:
            exportSubs && !exportBubbles
              ? buildSubtitleTrack(exportScenes, timing)
              : undefined,
          onProgress: (done, total, phase) =>
            setExportProgress({ done, total, phase }),
          cancelled: () => cancelExportRef.current,
        },
      );
      // Phase 6 — keep the blob around for one-click social share
      lastMp4Ref.current = result.blob;
      setCanShareMp4(true);
      downloadBlob(result.blob, `thatta-cartoon-${Date.now()}.mp4`);
      toast({
        title: "MP4 ভিডিও তৈরি! 🎬",
        description: isEpisode
          ? `সম্পূর্ণ এপিসোড (${bnNum(exportScenes.length)}টি দৃশ্য) • ${hi ? "1080p" : "720p"} — এবার YouTube/Facebook এ আপলোড করুন!`
          : `${hi ? "1080p" : "720p"} • ${bnNum(exportFps)}fps — এবার YouTube/Facebook এ আপলোড করুন!`,
      });
      setExportOpen(false);
    } catch (e: unknown) {
      if (e instanceof ExportCancelled) {
        toast({ title: "এক্সপোর্ট বাতিল হয়েছে" });
        setExportOpen(false);
      } else {
        toast({
          title: "দ্রুত এক্সপোর্ট করা যায়নি",
          description:
            e instanceof Error
              ? e.message
              : "রিয়েল-টাইম রেকর্ডিং চেষ্টা করুন।",
          variant: "destructive",
        });
      }
    } finally {
      // hand the stage back to the user's active scene (export walked it
      // through every scene of the episode)
      stage.setScene(scene, designsRef.current);
      const active = buildAudioMaps(scene);
      stage.setDurations(active.durMap);
      stage.setEnvelopes(active.envMap, active.wideMap);
      setExporting(false);
      setExportProgress(null);
    }
  };

  /** Phase 6 — সোশ্যাল মিডিয়া GIF export (480×270 @12fps, ≤10s) */
  const runGifExport = async () => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;
    if (gifBusy) return;
    const st = useStudio.getState();
    const isEpisode = exportScope === "episode" && st.scenes.length > 1;
    const exportScenes: EpisodeScene[] = isEpisode
      ? st.scenes
      : [
          {
            id: st.activeSceneId,
            name: st.scenes.find((es) => es.id === st.activeSceneId)?.name ?? "দৃশ্য",
            scene,
          },
        ];
    if (exportScenes.every((es) => es.scene.beats.length === 0)) {
      toast({ title: "কোনো দৃশ্য নেই", variant: "destructive" });
      return;
    }
    cancelExportRef.current = false;
    setGifBusy(true);
    setExportProgress({ done: 0, total: 1, phase: "শুরু হচ্ছে" });
    stage.stop();
    try {
      const audioOf = (id: string) => getCachedAudio(id);
      const timing = episodeTiming(exportScenes, audioOf);
      const maps = exportScenes.map((es) => buildAudioMaps(es.scene));
      const renderFrame = buildEpisodeRenderer(
        exportScenes,
        st.designs,
        timing,
        maps,
        true,
        true,
        false,
        exportWatermark,
      );
      if (!renderFrame) return;
      const MAXS = 10;
      const blob = await exportGif(canvas, renderFrame, timing.total, {
        fps: 12,
        width: 480,
        maxSeconds: MAXS,
        onProgress: (done, total, phase) =>
          setExportProgress({ done, total, phase }),
        cancelled: () => cancelExportRef.current,
      });
      downloadBlob(blob, `thatta-cartoon-${Date.now()}.gif`);
      toast({
        title: "GIF তৈরি! 🎞️",
        description:
          timing.total > MAXS
            ? `দীর্ঘ এপিসোড — প্রথম ${bnNum(MAXS)} সেকেন্ড GIF হয়েছে (480×270, সোশ্যাল মিডিয়া রেডি)।`
            : "480×270 GIF সেভ হয়েছে — WhatsApp/Facebook-এ পাঠান!",
      });
      setExportOpen(false);
    } catch {
      toast({
        title: "GIF তৈরি করা যায়নি",
        description: "আবার চেষ্টা করুন বা MP4 এক্সপোর্ট ব্যবহার করুন।",
        variant: "destructive",
      });
    } finally {
      stage.setScene(scene, designsRef.current);
      const active = buildAudioMaps(scene);
      stage.setDurations(active.durMap);
      stage.setEnvelopes(active.envMap, active.wideMap);
      setGifBusy(false);
      setExportProgress(null);
    }
  };

  /** Phase 11 — কমিক পেজ এক্সপোর্ট: printable comic page (JPG / PDF) */
  const runComicExport = async (fmt: "jpg" | "pdf") => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;
    if (comicBusy) return;
    const st = useStudio.getState();
    const isEpisode = exportScope === "episode" && st.scenes.length > 1;
    const exportScenes: EpisodeScene[] = isEpisode
      ? st.scenes
      : [
          {
            id: st.activeSceneId,
            name: st.scenes.find((es) => es.id === st.activeSceneId)?.name ?? "দৃশ্য",
            scene,
          },
        ];
    if (exportScenes.every((es) => es.scene.beats.length === 0)) {
      toast({
        title: "কোনো দৃশ্য নেই",
        description: "আগে বিট যোগ করুন, তারপর এক্সপোর্ট করুন।",
        variant: "destructive",
      });
      return;
    }
    // the most dialogue-rich moment of each scene reads best as a panel
    const momentOf = (es: EpisodeScene, durMap: Record<string, number>) => {
      const spoken = es.scene.beats.filter((b) => b.text.trim());
      if (spoken.length === 0) {
        const total = es.scene.beats.reduce(
          (m, b) => Math.max(m, (b.start ?? 0) + (durMap[b.id] ?? b.duration)),
          0,
        );
        return { t: Math.max(0, total / 2), text: "" };
      }
      const best = spoken.reduce((a, b) =>
        (durMap[b.id] ?? b.duration) > (durMap[a.id] ?? a.duration) ? b : a,
      );
      const s0 = best.start ?? 0;
      const bd = durMap[best.id] ?? best.duration;
      return { t: Math.max(0.45, Math.min(s0 + 0.6, s0 + bd - 0.3)), text: best.text };
    };
    cancelExportRef.current = false;
    setComicBusy(true);
    setExportProgress({ done: 0, total: 1, phase: "শুরু হচ্ছে" });
    stage.stop();
    try {
      const maps = exportScenes.map((es) => buildAudioMaps(es.scene));
      const moments = exportScenes.map((es, i) => momentOf(es, maps[i].durMap));
      const renderAt = (
        cv: HTMLCanvasElement,
        sceneIdx: number,
        localT: number,
      ) => {
        const stg = stageRef.current;
        if (!stg || cv !== canvasRef.current) return;
        const es = exportScenes[sceneIdx];
        stg.prepareExportScene(es.scene, st.designs);
        stg.setDurations(maps[sceneIdx].durMap);
        stg.setEnvelopes(maps[sceneIdx].envMap, maps[sceneIdx].wideMap);
        // bubbles ON, name tags off — panels read like a real comic page
        stg.renderExportFrame(localT, {
          hideNameTags: true,
          hideSubs: true,
          speechBubbles: true,
        });
      };
      const jpeg = await buildComicPageJpeg(canvas, {
        title: exportTitle.trim() || "ঠাট্টা কমিক",
        dateLine: `${new Date().toLocaleDateString("bn-BD", {
          year: "numeric",
          month: "long",
          day: "numeric",
        })} • ঠাট্টা স্টুডিও`,
        scenes: exportScenes.map((es, i) => ({
          name: es.name,
          text: moments[i].text,
        })),
        localTimes: moments.map((m) => m.t),
        renderAt,
        onProgress: (done, total, ph) => setExportProgress({ done, total, phase: ph }),
      });
      if (fmt === "jpg") {
        downloadBlob(jpeg, `thatta-comic-${Date.now()}.jpg`);
        toast({
          title: "কমিক পেজ তৈরি! 🖼️",
          description: `${bnNum(Math.min(6, exportScenes.length))}টি প্যানেল সহ কমিক পেজ সেভ হয়েছে — প্রিন্ট বা শেয়ার করুন।`,
        });
      } else {
        const pdf = await jpegToPdfBlob(jpeg, COMIC_W, COMIC_H);
        downloadBlob(pdf, `thatta-comic-${Date.now()}.pdf`);
        toast({
          title: "কমিক PDF তৈরি! 📄",
          description: "প্রিন্ট-রেডি কমিক পেজ সেভ হয়েছে — A4 কাগজে ছাপুন!",
        });
      }
      setExportOpen(false);
    } catch {
      toast({
        title: "কমিক পেজ তৈরি করা যায়নি",
        description: "আবার চেষ্টা করুন।",
        variant: "destructive",
      });
    } finally {
      stage.setScene(scene, designsRef.current);
      const active = buildAudioMaps(scene);
      stage.setDurations(active.durMap);
      stage.setEnvelopes(active.envMap, active.wideMap);
      setComicBusy(false);
      setExportProgress(null);
    }
  };

  /** fallback: realtime MediaRecorder capture (every browser) */
  const exportRealtime = () => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;
    if (playing) {
      toast({ title: "আগে প্লে বন্ধ করুন", variant: "destructive" });
      return;
    }
    const st = useStudio.getState();
    const isEpisode = exportScope === "episode" && st.scenes.length > 1;
    const relevant = isEpisode ? st.scenes : [st.scenes.find((es) => es.id === st.activeSceneId) ?? st.scenes[0]];
    if (relevant.every((es) => es.scene.beats.length === 0)) {
      toast({
        title: "কোনো দৃশ্য নেই",
        description: "আগে বিট যোগ করুন, তারপর এক্সপোর্ট করুন।",
        variant: "destructive",
      });
      return;
    }
    try {
      const { mime, ext } = pickMime();
      const stream = canvas.captureStream(30);
      let audioCtx: AudioContext | null = null;
      try {
        audioCtx = new AudioContext();
        const dest = audioCtx.createMediaStreamDestination();
        audioCtxRef.current = audioCtx;
        destRef.current = dest;
        for (const t of dest.stream.getAudioTracks()) stream.addTrack(t);
      } catch {
        audioCtxRef.current = null;
        destRef.current = null;
      }
      const rec = new MediaRecorder(stream, {
        mimeType: mime || undefined,
        videoBitsPerSecond: 6_000_000,
      });
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      rec.onstop = () => {
        const blob = new Blob(chunks, {
          type: mime ? mime.split(";")[0] : "video/webm",
        });
        stage.setWatermarkText(null);
        downloadBlob(blob, `thatta-cartoon-${Date.now()}.${ext}`);
        setExporting(false);
        exportingRef.current = false;
        audioCtx?.close().catch(() => {});
        audioCtxRef.current = null;
        destRef.current = null;
        toast({
          title: "ভিডিও ডাউনলোড হয়েছে 🎬",
          description: `${ext.toUpperCase()} ফরম্যাটে সেভ হয়েছে — এবার YouTube/Facebook এ আপলোড করুন!`,
        });
      };
      recorderRef.current = rec;
      rec.start(250);
      // Phase 12 — the realtime path records the LIVE stage, so the custom
      // channel watermark is set on the engine itself (restored on stop)
      stage.setWatermarkText(exportWatermark.trim() || null);
      setExporting(true);
      exportingRef.current = true;
      // episode export = play the whole episode (auto scene-advance is on);
      // single-scene export = play just this scene
      episodeRef.current = isEpisode;
      stage.stop();
      if (isEpisode) {
        const first = st.scenes[0];
        if (first.id !== st.activeSceneId) setActiveSceneId(first.id);
        stage.setScene(first.scene, st.designs);
      }
      const ok = stage.play();
      if (!ok) {
        rec.stop();
        return;
      }
      // Phase 4 — realtime capture also records music + SFX
      lastSceneTRef.current = 0;
      startSceneAudio(relevant[0].scene);
      setPlaying(true);
      toast({
        title: "এক্সপোর্ট চলছে 🎥",
        description: isEpisode
          ? `সম্পূর্ণ এপিসোড রেকর্ড হচ্ছে (${bnNum(st.scenes.length)}টি দৃশ্য) — শেষ হলে স্বয়ংক্রিয়ভাবে ডাউনলোড হবে।`
          : "কার্টুন শেষ হলে ভিডিও স্বয়ংক্রিয়ভাবে ডাউনলোড হবে।",
      });
    } catch (e: unknown) {
      setExporting(false);
      exportingRef.current = false;
      toast({
        title: "এক্সপোর্ট করা যায়নি",
        description:
          e instanceof Error
            ? e.message
            : "আপনার ব্রাউজার ভিডিও রেকর্ডিং সাপোর্ট করে না।",
        variant: "destructive",
      });
    }
  };

  // ---------- beat editor ----------
  const resetBeatForm = () => {
    setEditingBeatId(null);
    setSelectedBeatId(null);
    setActorUid("");
    setAction("talk");
    setDuration(3);
    setText("");
    setMoveTo(50);
    setMoveZ(0);
    setBeatSpeed(1);
    setBeatEasing("easeInOut");
    setBeatCustomEasing([0.3, 0.6, 0.7, 0.2]);
    setBeatAction2("_none");
    setBeatPathStyle("straight");
    setBeatPoseOffset(undefined);
    setPoseEditorOpen(false);
    setBeatEmote("_auto");
    setVoiceSpeed(1);
    setBeatStart(null);
    stageRef.current?.setEditBeat(null);
  };

  const submitBeat = () => {
    if (!actorUid) {
      toast({
        title: "ক্যারেক্টার নির্বাচন করুন",
        description: "কোন ক্যারেক্টর এই দৃশ্যে থাকবে সেটা বাছুন।",
        variant: "destructive",
      });
      return;
    }
    const isMove = action === "walk" || action === "run";
    const payload = {
      actorUid,
      action,
      duration,
      text: text.trim(),
      // pinned start only when editing or when the user chose one;
      // new beats otherwise auto-place at the end of the actor's track
      start:
        editingBeatId || beatStart != null
          ? Math.max(0, beatStart ?? 0)
          : undefined,
      moveTo: isMove ? moveTo : undefined,
      // 3D depth path — 0 = stage plane (towards camera when negative)
      moveZ: isMove ? moveZ : undefined,
      speed: beatSpeed !== 1 ? beatSpeed : undefined,
      easing: isMove ? beatEasing : undefined,
      // Phase 3 — custom bezier + path shape (movement only)
      customEasing: isMove && beatEasing === "custom"
        ? sanitizeCustomEasing(beatCustomEasing)
        : undefined,
      pathStyle: isMove && beatPathStyle !== "straight" ? beatPathStyle : undefined,
      // Phase 3 — blended secondary action + pose-editor offsets
      action2:
        beatAction2 !== "_none" && beatAction2 !== action
          ? (beatAction2 as ActionName)
          : undefined,
      poseOffset: sanitizePoseOffset(beatPoseOffset ?? {}),
      // Phase 12 — manual emote ("_auto" → none, automatic face FX only)
      emote: beatEmote !== "_auto" ? beatEmote : undefined,
      voiceSpeed: voiceSpeed !== 1 ? voiceSpeed : undefined,
    };
    if (editingBeatId) {
      updateBeat(editingBeatId, payload);
      syncAutoSfxForBeat({ ...payload, id: editingBeatId } as SceneBeat);
      toast({ title: "দৃশ্য আপডেট হয়েছে ✅" });
    } else {
      addBeat(payload);
      // অটো-সিঙ্ক: slap/laugh/walk… অ্যাকশনে মিলিয়ে শব্দ বসান
      const stNow = useStudio.getState();
      const curBeats =
        stNow.scenes.find((es) => es.id === stNow.activeSceneId)?.scene.beats ?? [];
      const added = curBeats[curBeats.length - 1];
      if (added) syncAutoSfxForBeat(added);
      toast({
        title: "দৃশ্য যোগ হয়েছে 🎬",
        description: `মোট দৃশ্য: ${bnNum(scene.beats.length + 1)}টি`,
      });
    }
    resetBeatForm();
  };

  const startEditBeat = (b: SceneBeat) => {
    setEditingBeatId(b.id);
    setSelectedBeatId(b.id);
    setActorUid(b.actorUid);
    setAction(b.action);
    setDuration(b.duration);
    setText(b.text);
    setMoveTo(b.moveTo ?? 50);
    setMoveZ(b.moveZ ?? scene.characters.find((c) => c.uid === b.actorUid)?.z ?? 0);
    setBeatSpeed(b.speed ?? 1);
    setBeatEasing(b.easing ?? "easeInOut");
    setBeatCustomEasing(b.customEasing ?? [0.3, 0.6, 0.7, 0.2]);
    setBeatAction2(b.action2 ?? "_none");
    setBeatPathStyle(b.pathStyle ?? "straight");
    setBeatPoseOffset(b.poseOffset);
    setBeatEmote(b.emote ?? "_auto");
    setPoseEditorOpen(!!b.poseOffset);
    setVoiceSpeed(b.voiceSpeed ?? 1);
    setBeatStart(b.start ?? 0);
    // walk/run beats show the draggable destination flag on the stage
    stageRef.current?.setEditBeat(
      b.action === "walk" || b.action === "run" ? b.id : null,
    );
    editorCardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  // ---------- projects ----------
  const serializeProject = () =>
    JSON.stringify({ designs, scenes, activeSceneId, series: projectSeries });

  /**
   * Parse a saved project: new shape { designs, scenes, activeSceneId, series? }
   * or legacy { designs, scene } (wrapped into a one-scene episode).
   */
  const parseProject = (
    raw: string,
  ): {
    scenes: EpisodeScene[];
    designs: CharacterDesign[];
    activeSceneId?: string;
    series?: string;
  } | null => {
    const parsed = JSON.parse(raw) as {
      scene?: Scene;
      scenes?: unknown;
      designs?: CharacterDesign[];
      activeSceneId?: string;
      series?: unknown;
    };
    if (!parsed.designs) return null;
    const series =
      typeof parsed.series === "string" && parsed.series.trim()
        ? parsed.series.trim().slice(0, 60)
        : undefined;
    if (Array.isArray(parsed.scenes) && parsed.scenes.length > 0) {
      const normalized = normalizeEpisodes(parsed.scenes, () => scene);
      const activeSceneId = normalized.some((es) => es.id === parsed.activeSceneId)
        ? (parsed.activeSceneId as string)
        : normalized[0].id;
      return { scenes: normalized, designs: parsed.designs, activeSceneId, series };
    }
    if (parsed.scene) {
      return {
        scenes: normalizeEpisodes([{ id: "legacy", name: "দৃশ্য ১", scene: parsed.scene }], () => scene),
        designs: parsed.designs,
        series,
      };
    }
    return null;
  };

  const handleSaveLocal = () => {
    if (!projectName.trim()) {
      toast({ title: "প্রজেক্টের নাম দিন", variant: "destructive" });
      return;
    }
    const meta = saveLocalProject(projectName.trim(), serializeProject(), projectSeries);
    setLocalProjects(listLocalProjects());
    toast({
      title: "ডিভাইসে সেভ হয়েছে 💾",
      description: `"${meta.name}" — সম্পূর্ণ এপিসোড (${bnNum(scenes.length)}টি দৃশ্য) সেভ হয়েছে, অফলাইনেও লোড করা যাবে।`,
    });
    setSaveOpen(false);
    setProjectName("");
  };

  const handleSaveProject = async () => {
    if (!projectName.trim()) {
      toast({ title: "প্রজেক্টের নাম দিন", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: projectName.trim(),
          data: serializeProject(),
          // Phase 14 — series tag travels with the cloud save too
          ...(projectSeries.trim() ? { series: projectSeries.trim() } : {}),
        }),
      });
      if (!res.ok) throw new Error("সেভ করা যায়নি");
      toast({
        title: "সেভ হয়েছে 💾",
        description: `"${projectName}" ক্লাউডে সেভ হয়েছে — সব দৃশ্য সহ।`,
      });
      setSaveOpen(false);
      setProjectName("");
    } catch {
      toast({
        title: "ক্লাউডে সেভ হয়নি",
        description:
          "সার্ভার পাওয়া যায়নি — 'ডিভাইসে সেভ' ব্যবহার করুন, অফলাইনেও থাকবে।",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const openLoad = () => {
    setLoadOpen(true);
    setLibrarySearch("");
    setLocalSeriesFilter(null);
    setCloudSeriesFilter(null);
    setLocalProjects(listLocalProjects());
    setLoadingProjects(true);
    setCloudError(false);
    fetchCloudProjects();
  };

  /** Phase 13 — reusable cloud list refresh (used by openLoad, rename, duplicate) */
  const fetchCloudProjects = () => {
    setLoadingProjects(true);
    setCloudError(false);
    fetch("/api/projects")
      .then((r) => {
        if (!r.ok) throw new Error("cloud unavailable");
        return r.json();
      })
      .then((j) => setProjects(j.projects ?? []))
      .catch(() => {
        setProjects([]);
        setCloudError(true);
      })
      .finally(() => setLoadingProjects(false));
  };

  const loadLocalProject = (id: string) => {
    const p = getLocalProject(id);
    if (!p) return;
    try {
      const parsed = parseProject(p.data);
      if (parsed) {
        stopForSceneChange();
        loadEpisodes(parsed.scenes, parsed.designs, parsed.activeSceneId);
        setProjectSeries(p.series ?? parsed.series ?? "");
        setLoadOpen(false);
        toast({
          title: "প্রজেক্ট লোড হয়েছে 📂",
          description: `${p.name} — ${bnNum(parsed.scenes.length)}টি দৃশ্য${
            p.series ? ` • সিরিজ: ${p.series}` : ""
          }`,
        });
      } else {
        toast({ title: "ফাইল ভাঙা আছে", variant: "destructive" });
      }
    } catch {
      toast({ title: "লোড করা যায়নি", variant: "destructive" });
    }
  };

  const deleteLocalProjectById = (id: string) => {
    deleteLocalProject(id);
    setLocalProjects(listLocalProjects());
    toast({ title: "ডিলিট হয়েছে" });
  };

  const loadProject = async (id: string) => {
    try {
      const res = await fetch(`/api/projects/${id}`);
      const j = await res.json();
      const parsed = parseProject(j.project.data);
      if (parsed) {
        stopForSceneChange();
        loadEpisodes(parsed.scenes, parsed.designs, parsed.activeSceneId);
        setProjectSeries(j.project.series ?? parsed.series ?? "");
        setLoadOpen(false);
        toast({
          title: "প্রজেক্ট লোড হয়েছে 📂",
          description: `${j.project.name} — ${bnNum(parsed.scenes.length)}টি দৃশ্য${
            j.project.series ? ` • সিরিজ: ${j.project.series}` : ""
          }`,
        });
      } else {
        toast({ title: "ফাইল ভাঙা আছে", variant: "destructive" });
      }
    } catch {
      toast({ title: "লোড করা যায়নি", variant: "destructive" });
    }
  };

  const deleteProject = async (id: string) => {
    try {
      await fetch(`/api/projects/${id}`, { method: "DELETE" });
      setProjects((p) => p.filter((x) => x.id !== id));
      toast({ title: "ডিলিট হয়েছে" });
    } catch {
      toast({ title: "ডিলিট করা যায়নি", variant: "destructive" });
    }
  };

  // ---------- Phase 13 (v1.3) — পাবলিশ সহকারী + পর্ব লাইব্রেরি ----------

  /** SRT subtitle download — the exact cue track the burn-in draws */
  const handleSrtExport = () => {
    const exportScenes =
      exportScope === "episode"
        ? scenes
        : scenes.filter((es) => es.id === activeSceneId);
    if (exportScenes.length === 0) return;
    const timing = episodeTiming(exportScenes, (id) => getCachedAudio(id));
    const cues = buildSubtitleTrack(exportScenes, timing);
    if (cues.length === 0) {
      toast({
        title: "সাবটাইটেল নেই",
        description: "সংলাপ যোগ করার পর আবার চেষ্টা করুন।",
        variant: "destructive",
      });
      return;
    }
    downloadTextFile(
      srtFileName(projectName || exportTitle || "thatta-cartoon"),
      cuesToSrt(cues),
      "application/x-subrip",
    );
    toast({
      title: "সাবটাইটেল ডাউনলোড হয়েছে 📝",
      description: `${bnNum(cues.length)}টি লাইন — YouTube আপলোডের সময় ক্যাপশন হিসেবে যোগ করুন।`,
    });
  };

  /** rename confirm (device + cloud) from the library rename dialog */
  const handleRenameConfirm = async () => {
    const t = renameTarget;
    const clean = renameValue.trim().slice(0, 80);
    if (!t || !clean) return;
    if (t.cloud) {
      try {
        const res = await fetch(`/api/projects/${t.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: clean }),
        });
        if (!res.ok) throw new Error();
        setProjects((p) =>
          p.map((x) => (x.id === t.id ? { ...x, name: clean, updatedAt: new Date().toISOString() } : x)),
        );
        toast({ title: "নাম বদলেছে ✏️", description: `"${clean}" নাম রাখা হলো।` });
      } catch {
        toast({
          title: "নাম বদলানো যায়নি",
          description: "ক্লাউড সার্ভার পাওয়া যায়নি।",
          variant: "destructive",
        });
      }
    } else {
      const updated = renameLocalProject(t.id, clean);
      if (updated) {
        setLocalProjects(listLocalProjects());
        toast({ title: "নাম বদলেছে ✏️", description: `"${clean}" নাম রাখা হলো।` });
      } else {
        toast({ title: "নাম বদলানো যায়নি", variant: "destructive" });
      }
    }
    setRenameTarget(null);
  };

  /** Phase 14 — series tag confirm (device + cloud) from the library series dialog */
  const handleSeriesConfirm = async () => {
    const t = seriesTarget;
    if (!t) return;
    const clean = seriesValue.trim().slice(0, 60);
    if (t.cloud) {
      try {
        const res = await fetch(`/api/projects/${t.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ series: clean }),
        });
        if (!res.ok) throw new Error();
        setProjects((p) =>
          p.map((x) =>
            x.id === t.id ? { ...x, series: clean || undefined } : x,
          ),
        );
        toast({
          title: "সিরিজ সেট হয়েছে 🎬",
          description: clean
            ? `"${t.name}" এখন "${clean}" সিরিজে।`
            : `"${t.name}" সিরিজ থেকে সরানো হয়েছে।`,
        });
      } catch {
        toast({
          title: "সিরিজ সেট হয়নি",
          description: "ক্লাউড সার্ভার পাওয়া যায়নি।",
          variant: "destructive",
        });
      }
    } else {
      const updated = setLocalProjectSeries(t.id, clean);
      if (updated) {
        setLocalProjects(listLocalProjects());
        toast({
          title: "সিরিজ সেট হয়েছে 🎬",
          description: clean
            ? `"${t.name}" এখন "${clean}" সিরিজে।`
            : `"${t.name}" সিরিজ থেকে সরানো হয়েছে।`,
        });
      } else {
        toast({ title: "সিরিজ সেট হয়নি", variant: "destructive" });
      }
    }
    setSeriesTarget(null);
  };

  /**
   * Phase 14 — কাস্ট সিঙ্ক: the CURRENT studio cast goes into every
   * device + cloud episode of the chosen series. Scenes, timing and
   * dialogue stay untouched — only the characters' looks update.
   */
  const runCastSync = async () => {
    const target = castSyncSeries.trim();
    if (!target || castSyncBusy) return;
    setCastSyncBusy(true);
    let ok = 0;
    let fail = 0;
    try {
      // device episodes of this series
      for (const meta of listLocalProjects().filter(
        (p) => p.series === target,
      )) {
        const p = getLocalProject(meta.id);
        if (!p) continue;
        const next = applyCastToData(p.data, designs);
        if (!next) {
          fail += 1;
          continue;
        }
        if (upsertLocalProjectRaw({ ...meta, size: next.length }, next)) {
          ok += 1;
        } else {
          fail += 1;
        }
      }
      // cloud episodes of this series (skip gracefully when offline)
      const cloudTargets = projects.filter((p) => p.series === target);
      for (const p of cloudTargets) {
        try {
          const res = await fetch(`/api/projects/${p.id}`);
          if (!res.ok) throw new Error();
          const j = await res.json();
          const next = applyCastToData(j.project.data, designs);
          if (!next) {
            fail += 1;
            continue;
          }
          const put = await fetch(`/api/projects/${p.id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ data: next }),
          });
          if (!put.ok) throw new Error();
          ok += 1;
        } catch {
          fail += 1;
        }
      }
      setLocalProjects(listLocalProjects());
      if (ok > 0) {
        toast({
          title: "কাস্ট সিঙ্ক শেষ 🎭",
          description: `"${target}" সিরিজের ${bnNum(ok)}টি পর্বে বর্তমান ক্যারেক্টার বসেছে${
            fail > 0 ? ` (${bnNum(fail)}টি বাদ — ভাঙা/অফলাইন)` : ""
          }। সংলাপ ও দৃশ্য অপরিবর্তিত।`,
        });
      } else {
        toast({
          title: "কিছু বদলায়নি",
          description: fail > 0
            ? "পর্বগুলোর ফাইল ভাঙা ছিল বা সার্ভার পাওয়া যায়নি।"
            : "সেই সিরিজে কোনো সেভ করা পর্ব পাওয়া যায়নি।",
          variant: "destructive",
        });
      }
      setCastSyncOpen(false);
    } finally {
      setCastSyncBusy(false);
    }
  };

  const handleDuplicateLocal = (id: string) => {
    const meta = duplicateLocalProject(id);
    if (meta) {
      setLocalProjects(listLocalProjects());
      toast({
        title: "কপি তৈরি হয়েছে 📄",
        description: `"${meta.name}" — লোড করে নতুন পর্ব শুরু করুন।`,
      });
    } else {
      toast({
        title: "কপি হয়নি",
        description: "ডিভাইসে জায়গা নেই — পুরনো প্রজেক্ট মুছে আবার চেষ্টা করুন।",
        variant: "destructive",
      });
    }
  };

  const handleDuplicateCloud = async (p: ProjectMeta) => {
    try {
      const res = await fetch(`/api/projects/${p.id}`);
      if (!res.ok) throw new Error();
      const j = await res.json();
      const create = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: `${p.name} (কপি)`,
          data: j.project.data,
          ...(p.series ? { series: p.series } : {}),
        }),
      });
      if (!create.ok) throw new Error();
      fetchCloudProjects();
      toast({ title: "কপি তৈরি হয়েছে 📄", description: `"${p.name} (কপি)" ক্লাউডে সেভ হলো।` });
    } catch {
      toast({
        title: "কপি হয়নি",
        description: "ক্লাউড সার্ভার পাওয়া যায়নি।",
        variant: "destructive",
      });
    }
  };

  /** device library stats, cached by id + updatedAt + size */
  const localStatsCache = useRef<Map<string, { scenes: number; beats: number }>>(new Map());
  const statsOfLocal = (p: LocalProjectMeta) => {
    const key = `${p.id}:${p.updatedAt}:${p.size}`;
    const hit = localStatsCache.current.get(key);
    if (hit) return hit;
    const raw = getLocalProject(p.id);
    const st = raw ? localProjectStats(raw.data) : { scenes: 0, beats: 0 };
    localStatsCache.current.set(key, st);
    return st;
  };

  /** Phase 13 — Bangla-friendly name search for the library lists */
  const libraryQuery = librarySearch.trim().toLowerCase();
  /** Phase 14 — distinct series names per tab (chips for the filter row) */
  const localSeriesNames = useMemo(
    () =>
      Array.from(
        new Set(
          localProjects
            .map((p) => p.series?.trim())
            .filter((s): s is string => !!s),
        ),
      ),
    [localProjects],
  );
  const cloudSeriesNames = useMemo(
    () =>
      Array.from(
        new Set(
          projects
            .map((p) => p.series?.trim())
            .filter((s): s is string => !!s),
        ),
      ),
    [projects],
  );
  const filteredLocalProjects = useMemo(
    () =>
      localProjects.filter(
        (p) =>
          (localSeriesFilter == null || p.series === localSeriesFilter) &&
          (!libraryQuery || p.name.toLowerCase().includes(libraryQuery)),
      ),
    [localProjects, localSeriesFilter, libraryQuery],
  );
  const filteredCloudProjects = useMemo(
    () =>
      projects.filter(
        (p) =>
          (cloudSeriesFilter == null || p.series === cloudSeriesFilter) &&
          (!libraryQuery || p.name.toLowerCase().includes(libraryQuery)),
      ),
    [projects, cloudSeriesFilter, libraryQuery],
  );
  /** Phase 14 — union of all series names (for the cast-sync picker) */
  const allSeriesNames = useMemo(
    () =>
      Array.from(new Set([...localSeriesNames, ...cloudSeriesNames])).sort(),
    [localSeriesNames, cloudSeriesNames],
  );
  const castSyncDeviceCount = useMemo(
    () => localProjects.filter((p) => p.series === castSyncSeries.trim()).length,
    [localProjects, castSyncSeries],
  );
  const castSyncCloudCount = useMemo(
    () => projects.filter((p) => p.series === castSyncSeries.trim()).length,
    [projects, castSyncSeries],
  );

  // ---------- Phase 1: template loading + backup restore ----------
  const handleLoadTemplate = (id: string) => {
    const applied = applyTemplate(designs, id);
    if (!applied) return;
    // two sets in one tick → history coalesces into ONE undo step
    // Phase 2 — a template replaces the ACTIVE scene's content only;
    // the rest of the episode stays untouched
    setDesigns(applied.designs);
    setActiveScene(applied.scene);
    setTemplatesOpen(false);
    toast({
      title: "টেমপ্লেট লোড হয়েছে 🎬",
      description: "বর্তমান দৃশ্যে বসানো হয়েছে — প্লে করে দেখুন, Ctrl+Z দিয়ে ফিরে আসুন।",
    });
  };

  const handleRestoreBackup = () => {
    const backup = readLatestAutosave();
    if (!backup) {
      setRecoverAt(null);
      return;
    }
    stopForSceneChange();
    loadEpisodes(backup.scenes, backup.designs);
    setRecoverAt(null);
    setLastSaved(backup.savedAt);
    toast({
      title: "ব্যাকআপ রিস্টোর হয়েছে 💾",
      description: "আপনার শেষ কাজ ফিরে এসেছে — এখন আবার এডিট করতে পারেন।",
    });
  };

  // ---------- derived ----------
  const designNameOf = (uid: string) => {
    const placed = scene.characters.find((c) => c.uid === uid);
    const d = designs.find((x) => x.id === placed?.designId);
    return d?.name;
  };

  const unplacedDesigns = designs.filter(
    (d) => !scene.characters.some((c) => c.designId === d.id),
  );

  return (
    <div className="space-y-6">
      {/* ---------- Stage ---------- */}
      <Card className="border-amber-200">
        <CardContent className="space-y-4 p-4 sm:p-5">
          {/* Phase 2 — মাল্টি-সিন এপিসোড: scene manager strip */}
          <SceneStrip
            audioVersion={audioVersion}
            onStopPlayback={stopForSceneChange}
          />

          <div
            id="tour-stage"
            className="relative overflow-hidden rounded-xl border border-amber-300 shadow-inner"
          >
            <canvas
              ref={canvasRef}
              className="block w-full bg-amber-100"
              style={{
                aspectRatio: "16 / 9",
                transform:
                  stageZoom.zoom !== 1
                    ? `scale(${stageZoom.zoom}) translate(${stageZoom.panX}px, ${stageZoom.panY}px)`
                    : undefined,
                transformOrigin: "center center",
              }}
              role="img"
              aria-label="কার্টুন স্টেজ — প্রিভিউ ক্যানভাস"
            />
            {/* Phase 8 — zoom reset chip (দুই আঙুলে জুম করার পরে ১:১-এ ফেরা) */}
            {stageZoom.zoom !== 1 && (
              <button
                type="button"
                onClick={resetStageZoom}
                className="absolute right-3 top-3 flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur transition hover:bg-black/75 focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
                aria-label="স্টেজ জুম রিসেট করুন"
              >
                <Maximize2 className="h-3.5 w-3.5" aria-hidden />
                {bnNum(Math.round(stageZoom.zoom * 10) / 10)}× — ১:১ ফিরুন
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              onClick={handlePlay}
              disabled={exporting}
              className="bg-emerald-600 text-white hover:bg-emerald-700"
            >
              {playing ? (
                <>
                  <Pause className="mr-2 h-4 w-4" aria-hidden /> থামান
                </>
              ) : (
                <>
                  <Play className="mr-2 h-4 w-4" aria-hidden /> প্লে করুন
                </>
              )}
            </Button>
            {scenes.length > 1 && (
              <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-white px-2.5 py-1.5">
                <Switch
                  id="episode-play-toggle"
                  checked={episodePlay}
                  onCheckedChange={setEpisodePlay}
                  aria-label="সম্পূর্ণ এপিসোড প্লে করুন"
                />
                <label
                  htmlFor="episode-play-toggle"
                  className="cursor-pointer text-xs font-semibold text-amber-800"
                >
                  সম্পূর্ণ এপিসোড
                </label>
              </div>
            )}
            <Button
              variant="outline"
              onClick={handleStop}
              disabled={!playing && currentTime === 0}
              className="border-amber-300"
            >
              <Square className="mr-2 h-4 w-4" aria-hidden /> রিসেট
            </Button>
            <Button
              variant="outline"
              onClick={undo}
              disabled={!canUndo || exporting}
              title="আগের ধাপে (Ctrl+Z)"
              aria-label="আনডু"
              className="border-amber-300 px-2.5"
            >
              <Undo2 className="h-4 w-4" aria-hidden />
            </Button>
            <Button
              variant="outline"
              onClick={redo}
              disabled={!canRedo || exporting}
              title="পরের ধাপে (Ctrl+Shift+Z)"
              aria-label="রিডু"
              className="border-amber-300 px-2.5"
            >
              <Redo2 className="h-4 w-4" aria-hidden />
            </Button>
            <div className="flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-2.5 py-1">
              <span className="text-xs font-semibold text-amber-800">গতি</span>
              <Select
                value={String(playbackRate)}
                onValueChange={(v) => setPlaybackRate(Number(v))}
              >
                <SelectTrigger className="h-8 w-[86px] border-amber-200 text-xs" aria-label="প্লেব্যাক গতি">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SPEED_OPTIONS.map((s) => (
                    <SelectItem key={s} value={String(s)}>
                      ×{bnNum(s)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {/* Phase 8 — রেন্ডার মান (অটো/উচ্চ/ব্যাটারি) */}
            <QualityPicker />
            {/* Phase 11 — কমিক সংলাপ বাবল চালু/বন্ধ */}
            <Button
              variant="outline"
              onClick={() => setShowBubbles(!showBubbles)}
              title="সংলাপ বাবল — কথা বলা চরিত্রের মাথার উপরে কমিক বাবলে সংলাপ দেখাবে"
              aria-label="সংলাপ বাবল চালু/বন্ধ"
              aria-pressed={showBubbles}
              className={
                showBubbles
                  ? "border-amber-400 bg-amber-100 text-amber-900"
                  : "border-amber-300 text-amber-700"
              }
            >
              <MessageSquare className="h-4 w-4" aria-hidden />
              <span className="ml-1.5 hidden text-xs font-semibold sm:inline">বাবল</span>
            </Button>
            <Button
              id="tour-export"
              onClick={openExportDialog}
              disabled={playing || exporting}
              className="bg-orange-600 text-white hover:bg-orange-700"
            >
              <Download className="mr-2 h-4 w-4" aria-hidden />
              {exporting ? "এক্সপোর্ট হচ্ছে..." : "ভিডিও এক্সপোর্ট"}
            </Button>
            <Button
              id="tour-voice"
              variant="outline"
              onClick={genAllVoices}
              disabled={playing || exporting}
              className="border-teal-300 text-teal-800 hover:bg-teal-50"
            >
              <Volume2 className="mr-2 h-4 w-4" aria-hidden /> সব ভয়েস জেনারেট
            </Button>
            <div className="ml-auto flex items-center gap-2.5">
              <Button
                variant="outline"
                onClick={() => setSoundOpen(true)}
                className="border-teal-300 text-teal-800 hover:bg-teal-50"
                title="মিউজিক, শব্দ-ইফেক্ট, রেকর্ডিং, ভয়েস টিউনিং"
              >
                <AudioLines className="mr-2 h-4 w-4" aria-hidden /> সাউন্ড স্টুডিও
              </Button>
              <Button
                variant="outline"
                onClick={() => setTemplatesOpen(true)}
                className="border-orange-300 text-orange-700 hover:bg-orange-50"
              >
                <LayoutTemplate className="mr-2 h-4 w-4" aria-hidden /> টেমপ্লেট
              </Button>
              {lastSaved != null && (
                <span
                  className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-700 md:flex"
                  title="আপনার কাজ প্রতি ৩ সেকেন্ডে ডিভাইসে ব্যাকআপ হচ্ছে"
                >
                  <BadgeCheck className="h-3.5 w-3.5" aria-hidden />
                  স্বয়ংক্রিয় সেভ{" "}
                  {new Date(lastSaved).toLocaleTimeString("bn-BD", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              )}
              <Button
                variant="outline"
                onClick={() => setTourOpen(true)}
                title="ব্যবহার গাইড (ট্যুর)"
                aria-label="ব্যবহার গাইড দেখুন"
                className="border-amber-300 px-2.5"
              >
                <Compass className="h-4 w-4" aria-hidden />
              </Button>
              <Button
                variant="outline"
                onClick={() => setShortcutsOpen(true)}
                title="কীবোর্ড শর্টকাট"
                aria-label="কীবোর্ড শর্টকাট দেখুন"
                className="border-amber-300 px-2.5"
              >
                <Keyboard className="h-4 w-4" aria-hidden />
              </Button>
              {/* Phase 8 — অফলাইন স্টোরেজ ম্যানেজার */}
              <Button
                variant="outline"
                onClick={() => setStorageOpen(true)}
                title="অফলাইন স্টোরেজ ম্যানেজার — জায়গার হিসাব ও পরিষ্কার"
                aria-label="অফলাইন স্টোরেজ ম্যানেজার খুলুন"
                className="border-amber-300"
              >
                <HardDrive className="mr-2 h-4 w-4" aria-hidden /> স্টোরেজ
              </Button>
              <Button
                variant="outline"
                onClick={() => setSaveOpen(true)}
                className="border-amber-300"
              >
                <Save className="mr-2 h-4 w-4" aria-hidden /> সেভ
              </Button>
              <Button variant="outline" onClick={openLoad} className="border-amber-300">
                <FolderOpen className="mr-2 h-4 w-4" aria-hidden /> লোড
              </Button>
              {/* Phase 6 — থাম্বনেইল ডিজাইনার */}
              <Button
                variant="outline"
                onClick={() => setThumbOpen(true)}
                title="YouTube/Facebook থাম্বনেইল ডিজাইনার"
                className="border-amber-300"
              >
                <Palette className="mr-2 h-4 w-4" aria-hidden /> থাম্বনেইল
              </Button>
              {/* Phase 13 — AI পাবলিশ সহকারী (offline হলে লুকানো) */}
              {online && (
                <Button
                  variant="outline"
                  onClick={() => setAssistantOpen(true)}
                  title="AI ইউটিউব মেটাডেটা — টাইটেল, ডেসক্রিপশন, ট্যাগ"
                  className="border-amber-300"
                >
                  <Megaphone className="mr-2 h-4 w-4" aria-hidden /> পাবলিশ সহায়ক
                </Button>
              )}
              {/* Phase 7 — গ্যালারিতে পাবলিশ */}
              <Button
                onClick={() => setPublishOpen(true)}
                title="কমিউনিটি গ্যালারিতে পাবলিশ করুন"
                className="bg-orange-600 text-white hover:bg-orange-700"
              >
                <Share2 className="mr-2 h-4 w-4" aria-hidden /> পাবলিশ
              </Button>
            </div>
          </div>

          {(playing || exporting) && (
            <p
              className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900"
              aria-live="polite"
            >
              {exporting
                ? "🎥 ভিডিও তৈরি হচ্ছে — শেষ না হওয়া পর্যন্ত অপেক্ষা করুন।"
                : `▶ চলছে${episodeRef.current ? ` — এপিসোড: দৃশ্য ${bnNum(Math.max(1, scenes.findIndex((es) => es.id === activeSceneId) + 1))}/${bnNum(scenes.length)}` : ""} — ${bnNum(currentTime.toFixed(1))} সে. • এখন অভিনয়ে: ${bnNum(activeBeatIds.size)}টি দৃশ্য`}
            </p>
          )}
          {!playing && !exporting && scene.characters.length > 0 && (
            <p className="rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2 text-xs text-amber-700">
              ✋ টিপ: ক্যারেক্টার টেনে সরান • গভীরতা (3D) স্লাইডারে দূরে-কাছে বদলান • হাঁটার দৃশ্যে 🚩 পতাকা টেনে গন্তব্য ঠিক করুন!
            </p>
          )}
        </CardContent>
      </Card>

      {/* ---------- Timeline ---------- */}
      {scene.beats.length === 0 && (
        <div className="rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50/70 p-5 text-center">
          <p className="text-base font-bold text-amber-900">
            🎬 টাইমলাইন খালি — এখানেই আপনার গল্প সাজবে!
          </p>
          <p className="mx-auto mt-1 max-w-xl text-sm text-amber-700">
            নিচের "নতুন দৃশ্য (বিট) যোগ করুন" ফর্মে ক্যারেক্টার + অ্যাকশন + সংলাপ দিন,
            অথবা এক ক্লিকে রেডিমেড টেমপ্লেট লোড করে সাথে সাথে শুরু করুন।
          </p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <Button
              size="sm"
              onClick={() => setTemplatesOpen(true)}
              className="bg-orange-600 text-white hover:bg-orange-700"
            >
              <LayoutTemplate className="mr-1.5 h-4 w-4" aria-hidden /> টেমপ্লেট দেখুন
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="border-amber-300"
              onClick={() =>
                editorCardRef.current?.scrollIntoView({
                  behavior: "smooth",
                  block: "center",
                })
              }
            >
              নিজে দৃশ্য যোগ করুন ↓
            </Button>
          </div>
        </div>
      )}
      <div id="tour-timeline">
        <TimelineEditor
          beats={timelineBeats}
          actors={timelineActors}
          totalDuration={totalDuration}
          currentTime={currentTime}
          selectedBeatId={selectedBeatId}
          playing={playing}
          onSeek={handleSeek}
          onSelectBeat={handleTimelineSelect}
          onResizeBeat={handleTimelineResize}
          onMoveBeat={handleTimelineMove}
          music={timelineMusic}
          sfx={timelineSfx}
          onMusicSelect={() => setSoundOpen(true)}
          onSfxMove={handleSfxMove}
          onSfxSelect={() => setSoundOpen(true)}
          onSfxRemove={handleSfxRemove}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
        {/* ---------- Left: scene setup ---------- */}
        <div className="min-w-0 space-y-6">
          <Card className="border-amber-200">
            <CardHeader className="pb-3">
              <CardTitle className="text-orange-800">🏞️ ব্যাকগ্রাউন্ড</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-1.5">
                {BG_OPTIONS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setBackground(b.id)}
                    aria-pressed={scene.background === b.id}
                    className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 ${
                      scene.background === b.id
                        ? "border-orange-600 bg-orange-600 text-white"
                        : "border-amber-200 bg-white text-amber-900 hover:bg-amber-100"
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>

              {/* ---------- Phase 5 — ব্যাকগ্রাউন্ড এডিটর ---------- */}
              <div className="mt-4 space-y-3 rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                <p className="text-xs font-bold text-orange-800">
                  🎛️ ব্যাকগ্রাউন্ড এডিটর — সময়, আবহাওয়া, রঙ
                </p>
                <div>
                  <p className="mb-1 text-[11px] font-semibold text-amber-700">সময়</p>
                  <div className="flex flex-wrap gap-1.5">
                    {TIME_OF_DAY_OPTIONS.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSceneEnvironment({ timeOfDay: t.id })}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 ${
                          (scene.environment?.timeOfDay ?? "day") === t.id
                            ? "border-orange-600 bg-orange-600 text-white"
                            : "border-amber-200 bg-white text-amber-900 hover:bg-amber-100"
                        }`}
                        aria-pressed={(scene.environment?.timeOfDay ?? "day") === t.id}
                      >
                        {t.emoji} {t.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="mb-1 text-[11px] font-semibold text-amber-700">আবহাওয়া</p>
                  <div className="flex flex-wrap gap-1.5">
                    {WEATHER_OPTIONS.map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => setSceneEnvironment({ weather: w.id })}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 ${
                          (scene.environment?.weather ?? "none") === w.id
                            ? "border-teal-600 bg-teal-600 text-white"
                            : "border-amber-200 bg-white text-amber-900 hover:bg-amber-100"
                        }`}
                        aria-pressed={(scene.environment?.weather ?? "none") === w.id}
                      >
                        {w.emoji} {w.label}
                      </button>
                    ))}
                  </div>
                </div>
                {(scene.environment?.weather ?? "none") !== "none" && (
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <p className="text-[11px] font-semibold text-amber-700">আবহাওয়ার মাত্রা</p>
                      <span className="text-[11px] text-amber-600">
                        {bnNum(Math.round((scene.environment?.intensity ?? 0.6) * 100))}%
                      </span>
                    </div>
                    <Slider
                      value={[(scene.environment?.intensity ?? 0.6) * 100]}
                      min={0}
                      max={100}
                      step={5}
                      onValueChange={(v) =>
                        setSceneEnvironment({ intensity: (v[0] ?? 60) / 100 })
                      }
                      aria-label="আবহাওয়ার মাত্রা"
                    />
                  </div>
                )}
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <p className="text-[11px] font-semibold text-amber-700">রঙের উষ্ণতা</p>
                    <span className="text-[11px] text-amber-600">
                      {(scene.environment?.warmth ?? 0) > 0
                        ? "গরম"
                        : (scene.environment?.warmth ?? 0) < 0
                          ? "ঠান্ডা"
                          : "স্বাভাবিক"}
                    </span>
                  </div>
                  <Slider
                    value={[(scene.environment?.warmth ?? 0) * 100]}
                    min={-100}
                    max={100}
                    step={10}
                    onValueChange={(v) => setSceneEnvironment({ warmth: (v[0] ?? 0) / 100 })}
                    aria-label="রঙের উষ্ণতা"
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* ---------- Phase 5 — ডেকোর লেয়ার ---------- */}
          <Card className="border-amber-200">
            <CardHeader className="pb-3">
              <CardTitle className="text-orange-800">
                🌳 ডেকোর ({bnNum(scene.decor?.length ?? 0)})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {DECOR_OPTIONS.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => addDecor(d.id)}
                    className="rounded-full border border-amber-200 bg-white px-3 py-1.5 text-xs font-medium text-amber-900 transition-colors hover:bg-amber-100 focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
                  >
                    {d.emoji} + {d.label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-amber-600">
                গাছ, রিকশা, চেয়ার, মেলার দোকান — যেখানে খুশি বসান। &quot;দূরত্ব&quot;
                কমালে সামনে আসবে (ক্যারেক্টারের আগে আঁকা হবে)।
              </p>
              {(scene.decor?.length ?? 0) === 0 ? (
                <div className="rounded-lg border border-dashed border-amber-300 p-3 text-center text-xs text-amber-700">
                  এখনো কোনো ডেকোর নেই — উপরের বোতাম থেকে যোগ করুন।
                </div>
              ) : (
                <div className="thatta-scroll max-h-80 space-y-3 overflow-y-auto pr-1">
                  {(scene.decor ?? []).map((d) => {
                    const meta = DECOR_OPTIONS.find((o) => o.id === d.decorId);
                    return (
                      <div
                        key={d.uid}
                        className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/60 p-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-semibold text-amber-950">
                            {meta?.emoji} {meta?.label}
                          </span>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 border-rose-200 px-2 text-rose-600 hover:bg-rose-50"
                            onClick={() => removeDecor(d.uid)}
                            aria-label="ডেকোর মুছুন"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden />
                          </Button>
                        </div>
                        <div>
                          <div className="mb-0.5 flex items-center justify-between">
                            <span className="text-[11px] font-medium text-amber-700">জায়গা</span>
                            <span className="text-[11px] text-amber-600">{bnNum(Math.round(d.x))}%</span>
                          </div>
                          <Slider
                            value={[d.x]}
                            min={0}
                            max={100}
                            step={1}
                            onValueChange={(v) => updateDecor(d.uid, { x: v[0] ?? 50 })}
                            aria-label="ডেকোরের জায়গা"
                          />
                        </div>
                        <div>
                          <div className="mb-0.5 flex items-center justify-between">
                            <span className="text-[11px] font-medium text-amber-700">সাইজ</span>
                            <span className="text-[11px] text-amber-600">
                              {bnNum(d.scale.toFixed(1))}×
                            </span>
                          </div>
                          <Slider
                            value={[d.scale]}
                            min={0.4}
                            max={2.5}
                            step={0.1}
                            onValueChange={(v) => updateDecor(d.uid, { scale: v[0] ?? 1 })}
                            aria-label="ডেকোরের সাইজ"
                          />
                        </div>
                        <div>
                          <div className="mb-0.5 flex items-center justify-between">
                            <span className="text-[11px] font-medium text-amber-700">দূরত্ব (3D)</span>
                            <span className="text-[11px] text-amber-600">
                              {(d.z ?? 0) > 0 ? "দূরে" : (d.z ?? 0) < 0 ? "সামনে" : "মঞ্চে"}
                            </span>
                          </div>
                          <Slider
                            value={[d.z ?? 0]}
                            min={-120}
                            max={480}
                            step={10}
                            onValueChange={(v) => updateDecor(d.uid, { z: v[0] ?? 0 })}
                            aria-label="ডেকোরের দূরত্ব"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="border-amber-200">
            <CardHeader className="pb-3">
              <CardTitle className="text-orange-800">
                👥 ক্যারেক্টার ({bnNum(scene.characters.length)})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {scene.characters.length === 0 && (
                <div className="rounded-lg border border-dashed border-amber-300 p-4 text-center text-sm text-amber-700">
                  স্টেজে কোনো ক্যারেক্টার নেই — প্যালেট থেকে যোগ করুন বা টেমপ্লেট দিয়ে শুরু করুন।
                  <div className="mt-2 flex flex-wrap justify-center gap-2">
                    {onOpenCreator && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={onOpenCreator}
                        className="border-orange-300 text-orange-700"
                      >
                        <UserPlus className="mr-1.5 h-3.5 w-3.5" aria-hidden /> ক্যারেক্টার তৈরি করুন
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setTemplatesOpen(true)}
                      className="border-orange-300 text-orange-700"
                    >
                      <LayoutTemplate className="mr-1.5 h-3.5 w-3.5" aria-hidden /> টেমপ্লেট দেখুন
                    </Button>
                  </div>
                </div>
              )}
              <div className="thatta-scroll max-h-72 space-y-3 overflow-y-auto pr-1">
                {scene.characters.map((c) => {
                  const d = designs.find((x) => x.id === c.designId);
                  return (
                    <div
                      key={c.uid}
                      className="rounded-xl border border-amber-200 bg-white p-3"
                    >
                      <div className="mb-2 flex items-center justify-between">
                        <p className="text-sm font-bold text-amber-950">
                          {d?.name ?? "❓ অজানা"}
                        </p>
                        <div className="flex gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-xs"
                            onClick={() => updatePlaced(c.uid, { flip: !c.flip })}
                            aria-label="মুখ ঘোরান"
                          >
                            ⇄
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 border-rose-200 px-2 text-rose-700 hover:bg-rose-50"
                            onClick={() => removePlaced(c.uid)}
                            aria-label="ক্যারেক্টার সরান"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden />
                          </Button>
                        </div>
                      </div>
                      <div className="space-y-2.5">
                        <div>
                          <div className="mb-1 flex justify-between text-xs text-amber-800">
                            <span>অবস্থান (X)</span>
                            <span>{bnNum(Math.round(c.x))}%</span>
                          </div>
                          <Slider
                            value={[c.x]}
                            min={5}
                            max={95}
                            step={1}
                            onValueChange={(v) => updatePlaced(c.uid, { x: v[0] })}
                            aria-label="ক্যারেক্টারের অবস্থান (X)"
                          />
                        </div>
                        <div>
                          <div className="mb-1 flex justify-between text-xs text-amber-800">
                            <span>সাইজ</span>
                            <span>×{c.scale.toFixed(1)}</span>
                          </div>
                          <Slider
                            value={[c.scale]}
                            min={0.8}
                            max={1.8}
                            step={0.05}
                            onValueChange={(v) => updatePlaced(c.uid, { scale: v[0] })}
                            aria-label="ক্যারেক্টারের সাইজ"
                          />
                        </div>
                        <div>
                          <div className="mb-1 flex justify-between text-xs text-amber-800">
                            <span>গভীরতা (3D)</span>
                            <span>{bnNum(Math.round(c.z ?? 0))}</span>
                          </div>
                          <Slider
                            value={[c.z ?? 0]}
                            min={-120}
                            max={480}
                            step={10}
                            onValueChange={(v) => updatePlaced(c.uid, { z: v[0] })}
                            aria-label="ক্যারেক্টারের গভীরতা (3D)"
                          />
                          <p className="mt-1 text-[11px] leading-snug text-amber-600">
                            বাড়ালে ক্যারেক্টার দূরে ছোট হবে, কমালে ক্যামেরার কাছে বড় — সত্যিকারের 3D অনুভূতি!
                          </p>
                        </div>
                        <div>
                          <div className="mb-1 flex justify-between text-xs text-amber-800">
                            <span>হাতের জিনিস</span>
                            <span>
                              {
                                PROP_OPTIONS.find((o) => o.id === (c.prop ?? "none"))
                                  ?.emoji
                              }
                            </span>
                          </div>
                          <Select
                            value={c.prop ?? "none"}
                            onValueChange={(v) =>
                              updatePlaced(c.uid, { prop: v as PropName })
                            }
                          >
                            <SelectTrigger
                              className="h-8 w-full border-amber-200 text-xs"
                              aria-label="হাতের জিনিস"
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {PROP_OPTIONS.map((o) => (
                                <SelectItem key={o.id} value={o.id}>
                                  {o.emoji} {o.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              {unplacedDesigns.length > 0 && (
                <div className="flex gap-2 border-t border-amber-100 pt-3">
                  <Select
                    value={undefined}
                    onValueChange={(v) => addPlaced(v)}
                  >
                    <SelectTrigger className="border-amber-300" aria-label="যোগ করার জন্য ক্যারেক্টার বাছুন">
                      <SelectValue placeholder="ক্যারেক্টার বাছুন..." />
                    </SelectTrigger>
                    <SelectContent>
                      {unplacedDesigns.map((d) => (
                        <SelectItem key={d.id} value={d.id}>
                          {d.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <span className="self-center text-xs text-amber-700">যোগ করুন</span>
                </div>
              )}
              {designs.length === 0 && (
                <p className="text-xs text-amber-700">
                  আগে ক্যারেক্টার তৈরি করুন —{' '}
                  {onOpenCreator && (
                    <button
                      onClick={onOpenCreator}
                      className="font-bold text-orange-700 underline"
                    >
                      ক্যারেক্টার তৈরি ট্যাব
                    </button>
                  )}
                </p>
              )}
            </CardContent>
          </Card>

          {/* Sprint 6 — cinematic camera */}
          <Card className="border-amber-200">
            <CardHeader className="pb-3">
              <CardTitle className="text-orange-800">🎥 সিনেমাটিক ক্যামেরা</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-amber-900">ইমপ্যাক্ট শেক</p>
                  <p className="text-xs text-amber-700">
                    থাপ্পড়/লাফ/পড়ে যাওয়ায় ক্যামেরা কেঁপে উঠবে — কমেডি ইমপ্যাক্ট!
                  </p>
                </div>
                <Switch
                  checked={scene.camera?.shake !== false}
                  onCheckedChange={setCameraShake}
                  aria-label="ইমপ্যাক্ট শেক চালু/বন্ধ"
                />
              </div>

              {(scene.camera?.shots ?? []).length === 0 ? (
                <p className="rounded-lg border border-dashed border-amber-300 p-3 text-xs text-amber-700">
                  শট যোগ করলে নির্দিষ্ট সময়ে ক্যামেরা ক্যারেক্টারের উপর মসৃণভাবে জুম করবে —
                  সিনেমার মতো ফোকাস, প্রিমিয়াম ফিনিশিং!
                </p>
              ) : (
                <div className="thatta-scroll max-h-80 space-y-3 overflow-y-auto pr-1">
                  {(scene.camera?.shots ?? []).map((shot) => (
                    <div
                      key={shot.id}
                      className="space-y-2.5 rounded-xl border border-amber-200 bg-white p-3"
                    >
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-bold text-amber-950">
                          🎯 {bnNum(shot.start)}–{bnNum(shot.end)} সে.
                        </p>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 border-rose-200 px-2 text-rose-700 hover:bg-rose-50"
                          onClick={() => removeCameraShot(shot.id)}
                          aria-label="শট মুছুন"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden />
                        </Button>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <Label className="text-xs text-amber-800">শুরু (সে.)</Label>
                          <Input
                            type="number"
                            min={0}
                            step={0.5}
                            value={shot.start}
                            onChange={(e) =>
                              updateCameraShot(shot.id, {
                                start: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="h-8 border-amber-200 text-xs"
                            aria-label="শটের শুরু (সেকেন্ড)"
                          />
                        </div>
                        <div>
                          <Label className="text-xs text-amber-800">শেষ (সে.)</Label>
                          <Input
                            type="number"
                            min={0.5}
                            step={0.5}
                            value={shot.end}
                            onChange={(e) =>
                              updateCameraShot(shot.id, {
                                end: Math.max(0.5, Number(e.target.value) || 0.5),
                              })
                            }
                            className="h-8 border-amber-200 text-xs"
                            aria-label="শটের শেষ (সেকেন্ড)"
                          />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between text-xs text-amber-800">
                          <span>জুম</span>
                          <span>×{bnNum(shot.zoom.toFixed(1))}</span>
                        </div>
                        <Slider
                          value={[shot.zoom]}
                          min={1}
                          max={2.4}
                          step={0.1}
                          onValueChange={(v) => updateCameraShot(shot.id, { zoom: v[0] })}
                          aria-label="শটের জুম"
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-amber-800">কার উপর ফোকাস</Label>
                        <Select
                          value={shot.focusUid ?? "__pan"}
                          onValueChange={(v) =>
                            updateCameraShot(shot.id, {
                              focusUid: v === "__pan" ? null : v,
                              panX: v === "__pan" ? (shot.panX ?? 50) : undefined,
                            })
                          }
                        >
                          <SelectTrigger
                            className="h-8 border-amber-200 text-xs"
                            aria-label="কার উপর ফোকাস"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="__pan">নির্দিষ্ট জায়গায় প্যান</SelectItem>
                            {scene.characters.map((c) => (
                              <SelectItem key={c.uid} value={c.uid}>
                                {designNameOf(c.uid) ?? "অজানা"}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      {shot.focusUid == null && (
                        <div>
                          <div className="flex justify-between text-xs text-amber-800">
                            <span>প্যান অবস্থান</span>
                            <span>{bnNum(Math.round(shot.panX ?? 50))}%</span>
                          </div>
                          <Slider
                            value={[shot.panX ?? 50]}
                            min={10}
                            max={90}
                            step={5}
                            onValueChange={(v) =>
                              updateCameraShot(shot.id, { panX: v[0] })
                            }
                            aria-label="প্যান অবস্থান"
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
              <Button
                variant="outline"
                className="w-full border-orange-300 text-orange-700 hover:bg-orange-50"
                onClick={() =>
                  addCameraShot({
                    start: 0,
                    end: 3,
                    zoom: 1.4,
                    focusUid: scene.characters[0]?.uid ?? null,
                    easing: "easeInOut",
                  })
                }
                disabled={scene.characters.length === 0}
              >
                <Video className="mr-2 h-4 w-4" aria-hidden /> ক্যামেরা শট যোগ করুন
              </Button>
            </CardContent>
          </Card>

          {/* Phase 2 — character-voice mapping for the whole episode */}
          <VoiceMapping onAudioChanged={() => setAudioVersion((v) => v + 1)} />
        </div>

        {/* ---------- Right: beats ---------- */}
        <div className="min-w-0 space-y-6">
          <Card className="min-w-0 border-amber-200">
            <CardHeader className="pb-3">
              <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-orange-800">
                🎬 দৃশ্য তালিকা ({bnNum(scene.beats.length)}টি বিট)
                <span className="flex flex-wrap gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setScriptOpen(true)}
                    className="border-orange-300 text-xs text-orange-700 hover:bg-orange-50"
                    title="বাংলা সংলাপ পেস্ট করে অটো দৃশ্য বানান"
                  >
                    <FileText className="mr-1.5 h-3.5 w-3.5" aria-hidden /> স্ক্রিপ্ট পেস্ট
                  </Button>
                  {online && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setAiOpen(true)}
                      className="border-orange-400 bg-orange-50 text-xs font-semibold text-orange-700 hover:bg-orange-100"
                      title="AI আইডিয়া, স্টোরিবোর্ড ও সংলাপ পাঞ্চ-আপ"
                    >
                      <Bot className="mr-1.5 h-3.5 w-3.5" aria-hidden /> AI সহকারী
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setInteractionsOpen(true)}
                    className="border-orange-300 text-xs text-orange-700 hover:bg-orange-50"
                    title="দুই ক্যারেক্টারের রেডিমেড ইন্টারঅ্যাকশন"
                  >
                    <Theater className="mr-1.5 h-3.5 w-3.5" aria-hidden /> দুই-জনের দৃশ্য
                  </Button>
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="thatta-scroll max-h-80 space-y-2.5 overflow-y-auto pr-1">
                {scene.beats.map((b, i) => {
                  const aOpt = ACTION_OPTIONS.find((a) => a.id === b.action);
                  const hasVoice = !!getCachedAudio(b.id);
                  return (
                    <div
                      key={b.id}
                      className={`rounded-xl border p-3 ${
                        activeBeatIds.has(b.id)
                          ? "border-emerald-500 bg-emerald-50"
                          : "border-amber-200 bg-white"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="min-w-0 flex-1 truncate text-sm font-semibold text-amber-950">
                          <span className="mr-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-orange-600 text-xs text-white">
                            {bnNum(i + 1)}
                          </span>
                          {aOpt?.emoji} {designNameOf(b.actorUid) ?? "❓"} — {aOpt?.label}
                          <span className="ml-1 text-xs text-amber-600">
                            ({bnNum(b.duration)} সে.)
                          </span>
                        </p>
                        <div className="flex shrink-0 gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 w-7 px-0"
                            onClick={() => moveBeat(b.id, -1)}
                            disabled={i === 0}
                            aria-label="বিট উপরে সরান"
                          >
                            <ArrowUp className="h-3.5 w-3.5" aria-hidden />
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 w-7 px-0"
                            onClick={() => moveBeat(b.id, 1)}
                            disabled={i === scene.beats.length - 1}
                            aria-label="বিট নিচে সরান"
                          >
                            <ArrowDown className="h-3.5 w-3.5" aria-hidden />
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 w-7 px-0"
                            onClick={() => startEditBeat(b)}
                            aria-label="বিট সম্পাদনা করুন"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden />
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 w-7 border-rose-200 px-0 text-rose-700 hover:bg-rose-50"
                            onClick={() => removeBeat(b.id)}
                            aria-label="বিট মুছুন"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden />
                          </Button>
                        </div>
                      </div>
                      {b.text && (
                        <p className="mt-1.5 truncate text-xs text-amber-800">
                          💬 {b.text}
                        </p>
                      )}
                      <div className="mt-2 flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          className={`h-7 text-xs ${
                            hasVoice
                              ? "border-emerald-300 text-emerald-700"
                              : "border-teal-300 text-teal-800"
                          }`}
                          onClick={() => genBeatVoice(b)}
                          disabled={genBusyId === b.id || !b.text.trim()}
                        >
                          <Mic className="mr-1 h-3 w-3" aria-hidden />
                          {genBusyId === b.id
                            ? "জেনারেট হচ্ছে..."
                            : hasVoice
                              ? "ভয়েস আছে 🔊"
                              : "ভয়েস বানান"}
                        </Button>
                        {b.moveTo != null && (
                          <span className="text-xs text-amber-600">
                            🚶 হাঁটবে {bnNum(Math.round(b.moveTo))}% পর্যন্ত
                          </span>
                        )}
                        {b.pathStyle && b.pathStyle !== "straight" && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                            🛤 {PATH_STYLE_OPTIONS.find((o) => o.id === b.pathStyle)?.label}
                          </span>
                        )}
                        {b.action2 && (
                          <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-medium text-violet-800">
                            ✚ {ACTION_OPTIONS.find((a) => a.id === b.action2)?.label}
                          </span>
                        )}
                        {b.emote && (
                          <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-medium text-rose-800">
                            {EMOTE_META.find((m) => m.id === b.emote)?.emoji}{" "}
                            {EMOTE_META.find((m) => m.id === b.emote)?.label}
                          </span>
                        )}
                        {b.poseOffset && (
                          <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-medium text-orange-800">
                            🦴 পোজ টিউন
                          </span>
                        )}
                        {b.easing === "custom" && (
                          <span className="rounded-full bg-teal-100 px-2 py-0.5 text-xs font-medium text-teal-800">
                            📈 কাস্টম কার্ভ
                          </span>
                        )}
                        {(b.moveZ ?? 0) !== 0 && (
                          <span className="text-xs text-amber-600">
                            🎥 গভীরে {bnNum(Math.round(b.moveZ ?? 0))} পর্যন্ত
                          </span>
                        )}
                        {b.voiceSpeed != null && b.voiceSpeed !== 1 && (
                          <span className="rounded-full bg-teal-100 px-2 py-0.5 text-xs font-medium text-teal-800">
                            🗣 ×{bnNum(b.voiceSpeed)}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
                {scene.beats.length === 0 && (
                  <p className="rounded-lg border border-dashed border-amber-300 p-6 text-center text-sm text-amber-700">
                    এখনো কোনো দৃশ্য নেই। নিচের ফর্ম থেকে প্রথম দৃশ্য যোগ করুন — ক্যারেক্টর
                    বাছুন, অ্যাকশন দিন, সংলাপ লিখুন! 👇
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

          <Card className="border-amber-200" ref={editorCardRef as never}>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center justify-between text-orange-800">
                {editingBeatId ? "✏️ দৃশ্য সম্পাদনা" : "➕ নতুন দৃশ্য (বিট) যোগ করুন"}
                {editingBeatId && (
                  <Button size="sm" variant="ghost" onClick={resetBeatForm}>
                    <X className="mr-1 h-3.5 w-3.5" aria-hidden /> বাতিল
                  </Button>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {scene.beats.length === 0 && !editingBeatId && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800">
                  শুরু করা সহজ: ১) ক্যারেক্টার বাছুন → ২) অ্যাকশন বাছুন → ৩) সংলাপ লিখুন →{" "}
                  ৪) দৃশ্য যোগ করুন চাপুন। প্রতিটি দৃশ্য টাইমলাইনে রঙিন ব্লক হয়ে বসবে!
                </p>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label className="text-sm font-semibold text-amber-900">ক্যারেক্টার</Label>
                  <Select value={actorUid} onValueChange={setActorUid}>
                    <SelectTrigger className="border-amber-300" aria-label="ক্যারেক্টার বাছুন">
                      <SelectValue placeholder="কে অভিনয় করবে?" />
                    </SelectTrigger>
                    <SelectContent>
                      {scene.characters.map((c) => (
                        <SelectItem key={c.uid} value={c.uid}>
                          {designNameOf(c.uid) ?? "অজানা"}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label className="text-sm font-semibold text-amber-900">অ্যাকশন</Label>
                  <Select value={action} onValueChange={(v) => setAction(v as ActionName)}>
                    <SelectTrigger className="border-amber-300" aria-label="অ্যাকশন বাছুন">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ACTION_OPTIONS.map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.emoji} {a.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Phase 3 — two-action blending */}
              <div className="space-y-2 rounded-xl border border-violet-200 bg-violet-50/50 p-3">
                <Label className="text-sm font-semibold text-violet-900">
                  ✚ মিক্সড অ্যাকশন (ঐচ্ছিক) — দুটো অ্যাকশন একসাথে
                </Label>
                <p className="text-xs text-violet-700">
                  হাঁটার সাথে হাত নাড়া, দৌড়ের সাথে ইশারা — শরীর দুটো অ্যাকশন
                  মিশিয়ে অভিনয় করবে, মুখ ও অভিব্যক্তি মূল অ্যাকশনের নিয়ন্ত্রণে।
                </p>
                <Select
                  value={beatAction2}
                  onValueChange={(v) => setBeatAction2(v as ActionName | "_none")}
                >
                  <SelectTrigger className="border-violet-300" aria-label="মিক্সড অ্যাকশন বাছুন">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="_none">কিছু না (শুধু মূল অ্যাকশন)</SelectItem>
                    {SECONDARY_ACTIONS.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.emoji} {a.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-end gap-2 rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                <div className="flex-1 space-y-1.5">
                  <Label className="text-sm font-semibold text-amber-900">
                    শুরুর সময় (সেকেন্ড)
                  </Label>
                  <Input
                    type="number"
                    min={0}
                    step={0.1}
                    value={beatStart ?? ""}
                    onChange={(e) => {
                      const v = e.target.value;
                      setBeatStart(v === "" ? null : Math.max(0, Number(v)));
                    }}
                    placeholder="স্বয়ংক্রিয় — ক্যারেক্টরের শেষ দৃশ্যের পরে"
                    className="h-9 border-amber-300"
                    aria-label="শুরুর সময় (সেকেন্ড)"
                  />
                  <p className="text-xs text-amber-600">
                    টাইমলাইনে ব্লক টেনেও সময় বদলানো যায়। একই সময় দিলে একাধিক ক্যারেক্টর একসাথে অভিনয় করবে!
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="h-9 shrink-0 border-amber-300 text-xs"
                  onClick={() => setBeatStart(Math.round(currentTime * 10) / 10)}
                >
                  প্লেহেডে বসান
                </Button>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between">
                  <Label className="text-sm font-semibold text-amber-900">সময়</Label>
                  <span className="text-sm text-amber-700">{bnNum(duration)} সেকেন্ড</span>
                </div>
                <Slider
                  value={[duration]}
                  min={1}
                  max={15}
                  step={0.5}
                  onValueChange={(v) => setDuration(v[0])}
                  aria-label="দৃশ্যের সময় (সেকেন্ড)"
                />
              </div>

              <div className="space-y-2">
                <Label className="text-sm font-semibold text-amber-900">
                  সংলাপ (ডায়ালগ) — বাংলায় লিখুন
                </Label>
                <Textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="যেমন: কী রে গোপাল, আবার কী জগাখিচুড়ি শুরু করেছিস?"
                  rows={2}
                  className="border-amber-300 focus-visible:ring-orange-400"
                  aria-label="সংলাপ (ডায়ালগ) — বাংলায় লিখুন"
                />
                <p className="text-xs text-amber-600">
                  সংলাপ সাবটাইটেল হিসেবে দেখাবে আর 🎙 বাটনে চাপলে বাংলা ভয়েস তৈরি হবে।
                </p>
              </div>

              {/* Sprint 5 — per-line voice speaking rate */}
              <div className="flex items-center gap-2.5 rounded-xl border border-teal-200 bg-teal-50/60 p-3">
                <Volume2 className="h-4 w-4 shrink-0 text-teal-700" aria-hidden />
                <div className="flex-1 space-y-1">
                  <Label className="text-sm font-semibold text-teal-900">
                    ভয়েসের কথার গতি
                  </Label>
                  <p className="text-xs text-teal-700">
                    ধীরে = নাটকীয় ভাব, দ্রুত = ঝকঝকে কমেডি। বদলালে আবার 🎙 ভয়েস বানান।
                  </p>
                </div>
                <Select
                  value={String(voiceSpeed)}
                  onValueChange={(v) => setVoiceSpeed(Number(v))}
                >
                  <SelectTrigger
                    className="h-9 w-[92px] shrink-0 border-teal-300 text-sm"
                    aria-label="ভয়েসের কথার গতি"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {VOICE_SPEED_OPTIONS.map((s) => (
                      <SelectItem key={s} value={String(s)}>
                        ×{bnNum(s)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Phase 3 — custom pose editor (joint fine-tuning) */}
              <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                <button
                  type="button"
                  className="flex w-full items-center justify-between focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 rounded-lg"
                  onClick={() => setPoseEditorOpen((o) => !o)}
                  aria-expanded={poseEditorOpen}
                >
                  <span className="text-sm font-semibold text-amber-900">
                    🦴 পোজ এডিটর — জয়েন্ট নিখুঁত করুন (ঐচ্ছিক)
                    {beatPoseOffset && (
                      <span className="ml-2 rounded-full bg-orange-600 px-2 py-0.5 text-[10px] font-bold text-white">
                        টিউনড
                      </span>
                    )}
                  </span>
                  <span className="text-xs font-bold text-orange-700">
                    {poseEditorOpen ? "− লুকান" : "+ খুলুন"}
                  </span>
                </button>
                {poseEditorOpen && (
                  <PoseEditor
                    design={designs.find(
                      (d) =>
                        d.id ===
                        scene.characters.find((c) => c.uid === actorUid)?.designId,
                    )}
                    action={action}
                    value={beatPoseOffset}
                    onChange={setBeatPoseOffset}
                  />
                )}
              </div>

              {action === "walk" || action === "run" ? (
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <Label className="text-sm font-semibold text-amber-900">
                      কোথা পর্যন্ত যাবে (X)
                    </Label>
                    <span className="text-sm text-amber-700">{bnNum(moveTo)}%</span>
                  </div>
                  <Slider
                    value={[moveTo]}
                    min={5}
                    max={95}
                    step={1}
                    onValueChange={(v) => setMoveTo(v[0])}
                    aria-label="কোথা পর্যন্ত যাবে (X)"
                  />
                  <div className="space-y-2 pt-1">
                    <Label className="text-sm font-semibold text-amber-900">
                      গতিপথের আকৃতি (motion path)
                    </Label>
                    <div className="flex flex-wrap gap-1.5">
                      {PATH_STYLE_OPTIONS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setBeatPathStyle(p.id)}
                          aria-pressed={beatPathStyle === p.id}
                          className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 ${
                            beatPathStyle === p.id
                              ? "border-orange-600 bg-orange-600 text-white"
                              : "border-amber-200 bg-white text-amber-900 hover:bg-amber-100"
                          }`}
                        >
                          {p.emoji} {p.label}
                        </button>
                      ))}
                    </div>
                    {beatPathStyle !== "straight" && (
                      <p className="text-[11px] text-amber-600">
                        {beatPathStyle === "arc"
                          ? "🌊 মাঝপথে একটু দূরে ঘুরে যাবে — বাঁকা রাস্তার মতো"
                          : "〰️ কাছে-দূরে-কাছে জোয়ালের মতো ঘুরে হাঁটবে — মজার স্ট্রল"}
                      </p>
                    )}
                  </div>

                  <EasingCurvePicker
                    value={beatEasing}
                    custom={beatCustomEasing}
                    onChange={(easing, custom) => {
                      setBeatEasing(easing);
                      setBeatCustomEasing(custom);
                    }}
                  />
                  <div className="space-y-2 rounded-xl border border-teal-200 bg-teal-50/50 p-3">
                    <div className="flex justify-between">
                      <Label className="text-sm font-semibold text-teal-900">
                        গভীরে যাবে (3D ডেপথ)
                      </Label>
                      <span className="text-sm font-semibold text-teal-800">
                        {bnNum(Math.round(moveZ))}
                      </span>
                    </div>
                    <Slider
                      value={[moveZ]}
                      min={-120}
                      max={480}
                      step={10}
                      onValueChange={(v) => setMoveZ(v[0])}
                      aria-label="গভীরে যাবে (3D ডেপথ)"
                    />
                    <p className="text-xs text-teal-700">
                      বাড়ালে ক্যারেক্টার হাঁটতে হাঁটতে দূরে ছোট হয়ে যাবে, কমালে ক্যামেরার দিকে বড় হয়ে আসবে — সিনেমার 3D মুভমেন্ট!
                    </p>
                  </div>
                </div>
              ) : null}

              {/* Phase 12 — এমোট: মনের ভাব মাথার উপরে */}
              <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50/50 p-3">
                <Label className="text-sm font-semibold text-rose-900">
                  এমোট — মনের ভাব মাথার উপরে (ঐচ্ছিক)
                </Label>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setBeatEmote("_auto")}
                    aria-pressed={beatEmote === "_auto"}
                    className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 ${
                      beatEmote === "_auto"
                        ? "border-rose-600 bg-rose-600 text-white"
                        : "border-amber-200 bg-white text-amber-900 hover:bg-amber-100"
                    }`}
                  >
                    অটো (ছাড়ুন)
                  </button>
                  {EMOTE_META.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setBeatEmote(m.id)}
                      aria-pressed={beatEmote === m.id}
                      className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 ${
                        beatEmote === m.id
                          ? "border-rose-600 bg-rose-600 text-white"
                          : "border-amber-200 bg-white text-amber-900 hover:bg-amber-100"
                      }`}
                    >
                      {m.emoji} {m.label}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-rose-700">
                  {beatEmote === "_auto"
                    ? "বিট চলাকালীন ক্যারেক্টারের মাথার পাশে ছোট কার্টুন-আইকন ভাসবে — রাগ, ঘাম, ভালোবাসা, ঘুম… ভিডিও/কমিক এক্সপোর্টেও আসবে!"
                    : `${EMOTE_META.find((m) => m.id === beatEmote)?.emoji} ${EMOTE_META.find((m) => m.id === beatEmote)?.label} — প্লে করে দেখুন!`}
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between">
                  <Label className="text-sm font-semibold text-amber-900">
                    অ্যানিমেশন স্পিড (এই দৃশ্যের)
                  </Label>
                  <span className="text-sm font-semibold text-orange-700">
                    ×{bnNum(beatSpeed.toFixed(2).replace(/\.?0+$/, ""))}
                  </span>
                </div>
                <Slider
                  value={[beatSpeed]}
                  min={0.5}
                  max={2}
                  step={0.05}
                  onValueChange={(v) => setBeatSpeed(v[0])}
                  aria-label="অ্যানিমেশন স্পিড (এই দৃশ্যের)"
                />
                <p className="text-xs text-amber-600">
                  কম = ধীর ও নাটকীয়, বেশি = দ্রুত ও কৌতুকপূর্ণ। ভয়েসের গতি বদলাবে না।
                </p>
              </div>

              <Button
                onClick={submitBeat}
                className="w-full bg-orange-600 text-white hover:bg-orange-700 sm:w-auto"
              >
                {editingBeatId ? "আপডেট করুন" : "দৃশ্য যোগ করুন"}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* ---------- Save dialog ---------- */}
      <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-orange-800">প্রজেক্ট সেভ করুন</DialogTitle>
            <DialogDescription>
              সিন, ক্যারেক্টার ও দৃশ্যগুলো সেভ হবে — ডিভাইসে সেভ অফলাইনেও কাজ করে।
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Input
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="প্রজেক্টের নাম: যেমন — গোপাল ও পুলিশ"
              className="border-amber-300"
              aria-label="প্রজেক্টের নাম"
            />
            {/* Phase 14 — সিরিজ নাম: episodes of one series group together */}
            <div className="space-y-1.5">
              <Input
                value={projectSeries}
                onChange={(e) => setProjectSeries(e.target.value)}
                placeholder="সিরিজের নাম (ঐচ্ছিক): যেমন — গোপাল ভাঁড় মজা"
                className="border-teal-300"
                aria-label="সিরিজের নাম"
                list="thatta-series-suggestions"
              />
              <datalist id="thatta-series-suggestions">
                {Array.from(
                  new Set([
                    ...localProjects.map((p) => p.series).filter(Boolean),
                    ...projects.map((p) => p.series).filter(Boolean),
                    ...(projectSeries.trim() ? [projectSeries.trim()] : []),
                  ]),
                ).map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
              <p className="text-[11px] text-teal-700">
                {projectSeries.trim()
                  ? `🎬 এই পর্বটি "${projectSeries.trim()}" সিরিজে গোছানো হবে — লাইব্রেরিতে একসাথে পাবেন।`
                  : "সিরিজ নাম দিলে একই ধরনের পর্বগুলো লাইব্রেরিতে একসাথে গোছানো থাকবে।"}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <Button
                onClick={handleSaveLocal}
                variant="outline"
                className="border-emerald-300 text-emerald-800 hover:bg-emerald-50"
              >
                <HardDrive className="mr-2 h-4 w-4" aria-hidden /> ডিভাইসে সেভ
              </Button>
              <Button
                onClick={handleSaveProject}
                disabled={saving}
                className="bg-orange-600 text-white hover:bg-orange-700"
              >
                <Cloud className="mr-2 h-4 w-4" aria-hidden />
                {saving ? "সেভ হচ্ছে..." : "ক্লাউডে সেভ"}
              </Button>
            </div>
            <p className="text-center text-xs text-amber-600">
              ডিভাইসে সেভ = ইন্টারনেট ছাড়াই (PWA অফলাইন মোড) • ক্লাউডে সেভ = সার্ভারে নিরাপদ
            </p>

            {/* ---------- Phase 7 — ফাইল ব্যাকআপ ও টেমপ্লেট বিনিময় ---------- */}
            <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/60 p-3">
              <p className="text-xs font-bold text-orange-800">📁 ফাইল ব্যাকআপ ও বিনিময়</p>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  onClick={exportProjectFile}
                  className="border-amber-300 text-amber-900 hover:bg-amber-100"
                >
                  <FileDown className="mr-1.5 h-4 w-4" aria-hidden /> ফাইলে নিন
                </Button>
                <Button
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                  className="border-amber-300 text-amber-900 hover:bg-amber-100"
                >
                  <FileUp className="mr-1.5 h-4 w-4" aria-hidden /> ফাইল থেকে আনুন
                </Button>
                <Button
                  variant="outline"
                  onClick={exportCharacterPack}
                  className="border-amber-300 text-amber-900 hover:bg-amber-100"
                >
                  <UserPlus className="mr-1.5 h-4 w-4" aria-hidden /> ক্যারেক্টার নিন
                </Button>
                <Button
                  variant="outline"
                  onClick={() => charInputRef.current?.click()}
                  className="border-amber-300 text-amber-900 hover:bg-amber-100"
                >
                  <UserPlus className="mr-1.5 h-4 w-4" aria-hidden /> ক্যারেক্টার আনুন
                </Button>
              </div>
              <p className="text-[11px] text-amber-600">
                .json ফাইল — বন্ধুকে পাঠালে সে-ও নিজের ডিভাইসে খুলতে পারবে (টেমপ্লেট বিনিময়)।
              </p>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ---------- Load dialog (Phase 13 — পর্ব লাইব্রেরি) ---------- */}
      <Dialog open={loadOpen} onOpenChange={setLoadOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-orange-800">পর্ব লাইব্রেরি</DialogTitle>
            <DialogDescription>
              ডিভাইসে বা ক্লাউডে সেভ করা পর্ব খুঁজুন, নাম বদলান, কপি বানান বা লোড করুন।
            </DialogDescription>
          </DialogHeader>
          {/* Phase 13 — search across both tabs */}
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-amber-400"
              aria-hidden
            />
            <Input
              value={librarySearch}
              onChange={(e) => setLibrarySearch(e.target.value)}
              placeholder="নাম দিয়ে খুঁজুন..."
              className="border-amber-300 pl-9"
              aria-label="পর্ব খুঁজুন"
            />
          </div>
          {/* Phase 14 — কাস্ট সিঙ্ক: এক ক্লিকে বর্তমান ক্যারেক্টার সিরিজের সব পর্বে */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setCastSyncSeries(projectSeries.trim());
              setCastSyncOpen(true);
            }}
            className="w-full border-teal-300 text-teal-800 hover:bg-teal-50"
          >
            <Users className="mr-2 h-4 w-4" aria-hidden /> কাস্ট সিঙ্ক — এই ক্যারেক্টার সিরিজের সব পর্বে বসান
          </Button>
          <Tabs value={loadTab} onValueChange={setLoadTab}>
            <TabsList className="grid h-auto w-full grid-cols-2">
              <TabsTrigger value="device" className="gap-1.5 py-2 text-sm">
                <HardDrive className="h-4 w-4" aria-hidden /> ডিভাইসে ({bnNum(localProjects.length)})
              </TabsTrigger>
              <TabsTrigger value="cloud" className="gap-1.5 py-2 text-sm">
                <Cloud className="h-4 w-4" aria-hidden /> ক্লাউড ({bnNum(projects.length)})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="device" className="mt-3">
              {/* Phase 14 — সিরিজ ফিল্টার চিপ */}
              {localSeriesNames.length > 0 && (
                <div
                  className="mb-2 flex flex-wrap gap-1.5"
                  role="group"
                  aria-label="সিরিজ ফিল্টার"
                >
                  <button
                    type="button"
                    aria-pressed={localSeriesFilter == null}
                    onClick={() => setLocalSeriesFilter(null)}
                    className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-600 ${
                      localSeriesFilter == null
                        ? "border-teal-600 bg-teal-600 text-white"
                        : "border-amber-300 bg-white text-amber-800 hover:bg-amber-50"
                    }`}
                  >
                    সব ({bnNum(localProjects.length)})
                  </button>
                  {localSeriesNames.map((s) => (
                    <button
                      key={s}
                      type="button"
                      aria-pressed={localSeriesFilter === s}
                      onClick={() =>
                        setLocalSeriesFilter(localSeriesFilter === s ? null : s)
                      }
                      className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-600 ${
                        localSeriesFilter === s
                          ? "border-teal-600 bg-teal-600 text-white"
                          : "border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100"
                      }`}
                    >
                      🎬 {s} ({bnNum(localProjects.filter((p) => p.series === s).length)})
                    </button>
                  ))}
                </div>
              )}
              <div className="thatta-scroll max-h-72 space-y-2 overflow-y-auto pr-1">
                {localProjects.length === 0 && (
                  <p className="py-6 text-center text-sm text-amber-700">
                    ডিভাইসে কোনো প্রজেক্ট নেই — সেভ ডায়ালগ থেকে &quot;ডিভাইসে সেভ&quot; করুন।
                  </p>
                )}
                {localProjects.length > 0 &&
                  filteredLocalProjects.length === 0 && (
                    <p className="py-6 text-center text-sm text-amber-700">
                      এই নামে কোনো প্রজেক্ট মেলেনি।
                    </p>
                  )}
                {filteredLocalProjects.map((p) => {
                  const st = statsOfLocal(p);
                  return (
                    <div
                      key={p.id}
                      className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-amber-950">
                            {p.series ? (
                              <span
                                className="mr-1.5 inline-block max-w-[10rem] truncate rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 align-middle text-[10px] font-bold text-teal-800"
                                title={`সিরিজ: ${p.series}`}
                              >
                                🎬 {p.series}
                              </span>
                            ) : null}
                            {p.name}
                          </p>
                          <p className="text-xs text-amber-600">
                            💾 অফলাইন • {bnNum(st.scenes)} দৃশ্য • {bnNum(st.beats)} বিট •{" "}
                            {new Date(p.updatedAt).toLocaleDateString("bn-BD")}
                          </p>
                        </div>
                        <div className="flex shrink-0 gap-1.5">
                          <Button
                            size="sm"
                            className="h-8 bg-emerald-600 text-white hover:bg-emerald-700"
                            onClick={() => loadLocalProject(p.id)}
                          >
                            লোড
                          </Button>
                        </div>
                      </div>
                      <div className="mt-2 flex justify-end gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 border-teal-300 px-2 text-teal-800 hover:bg-teal-50"
                          onClick={() => {
                            setSeriesValue(p.series ?? "");
                            setSeriesTarget({
                              id: p.id,
                              name: p.name,
                              cloud: false,
                              series: p.series ?? "",
                            });
                          }}
                          aria-label={`${p.name} পর্বের সিরিজ সেট করুন`}
                        >
                          🎬
                          <span className="ml-1 text-[11px]">
                            {p.series ? "সিরিজ বদল" : "সিরিজ"}
                          </span>
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 border-amber-300 px-2 text-amber-800 hover:bg-amber-50"
                          onClick={() => {
                            setRenameValue(p.name);
                            setRenameTarget({ id: p.id, name: p.name, cloud: false });
                          }}
                          aria-label={`${p.name} প্রজেক্টের নাম বদলান`}
                        >
                          <Pencil className="h-3 w-3" aria-hidden />
                          <span className="ml-1 text-[11px]">নাম</span>
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 border-amber-300 px-2 text-amber-800 hover:bg-amber-50"
                          onClick={() => handleDuplicateLocal(p.id)}
                          aria-label={`${p.name} প্রজেক্টের কপি বানান`}
                        >
                          <Copy className="h-3 w-3" aria-hidden />
                          <span className="ml-1 text-[11px]">কপি</span>
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 border-rose-200 text-rose-700 hover:bg-rose-50"
                          onClick={() => deleteLocalProjectById(p.id)}
                          aria-label={`${p.name} প্রজেক্ট ডিলিট করুন`}
                        >
                          <Trash2 className="h-3 w-3" aria-hidden />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </TabsContent>

            <TabsContent value="cloud" className="mt-3">
              {/* Phase 14 — সিরিজ ফিল্টার চিপ (ক্লাউড) */}
              {cloudSeriesNames.length > 0 && (
                <div
                  className="mb-2 flex flex-wrap gap-1.5"
                  role="group"
                  aria-label="সিরিজ ফিল্টার (ক্লাউড)"
                >
                  <button
                    type="button"
                    aria-pressed={cloudSeriesFilter == null}
                    onClick={() => setCloudSeriesFilter(null)}
                    className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-600 ${
                      cloudSeriesFilter == null
                        ? "border-teal-600 bg-teal-600 text-white"
                        : "border-amber-300 bg-white text-amber-800 hover:bg-amber-50"
                    }`}
                  >
                    সব ({bnNum(projects.length)})
                  </button>
                  {cloudSeriesNames.map((s) => (
                    <button
                      key={s}
                      type="button"
                      aria-pressed={cloudSeriesFilter === s}
                      onClick={() =>
                        setCloudSeriesFilter(cloudSeriesFilter === s ? null : s)
                      }
                      className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-600 ${
                        cloudSeriesFilter === s
                          ? "border-teal-600 bg-teal-600 text-white"
                          : "border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100"
                      }`}
                    >
                      🎬 {s} ({bnNum(projects.filter((p) => p.series === s).length)})
                    </button>
                  ))}
                </div>
              )}
              <div className="thatta-scroll max-h-72 space-y-2 overflow-y-auto pr-1">
                {loadingProjects && (
                  <p className="py-6 text-center text-sm text-amber-700">লোড হচ্ছে...</p>
                )}
                {cloudError && (
                  <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-center text-xs text-amber-800">
                    ☁️ ক্লাউড সার্ভার পাওয়া যায়নি — &quot;ডিভাইসে&quot; ট্যাব ব্যবহার করুন,
                    ইন্টারনেট ছাড়াই কাজ করে।
                  </p>
                )}
                {!loadingProjects && !cloudError && projects.length === 0 && (
                  <p className="py-6 text-center text-sm text-amber-700">
                    ক্লাউডে কোনো সেভ করা প্রজেক্ট নেই।
                  </p>
                )}
                {!loadingProjects &&
                  !cloudError &&
                  projects.length > 0 &&
                  filteredCloudProjects.length === 0 && (
                    <p className="py-6 text-center text-sm text-amber-700">
                      এই নামে কোনো প্রজেক্ট মেলেনি।
                    </p>
                  )}
                {filteredCloudProjects.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-lg border border-amber-200 p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-amber-950">
                          {p.series ? (
                            <span
                              className="mr-1.5 inline-block max-w-[10rem] truncate rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 align-middle text-[10px] font-bold text-teal-800"
                              title={`সিরিজ: ${p.series}`}
                            >
                              🎬 {p.series}
                            </span>
                          ) : null}
                          {p.name}
                        </p>
                        <p className="text-xs text-amber-600">
                          ☁️ {new Date(p.updatedAt).toLocaleDateString("bn-BD")}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-1.5">
                        <Button
                          size="sm"
                          className="h-8 bg-emerald-600 text-white hover:bg-emerald-700"
                          onClick={() => loadProject(p.id)}
                        >
                          লোড
                        </Button>
                      </div>
                    </div>
                    <div className="mt-2 flex justify-end gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 border-teal-300 px-2 text-teal-800 hover:bg-teal-50"
                        onClick={() => {
                          setSeriesValue(p.series ?? "");
                          setSeriesTarget({
                            id: p.id,
                            name: p.name,
                            cloud: true,
                            series: p.series ?? "",
                          });
                        }}
                        aria-label={`${p.name} পর্বের সিরিজ সেট করুন`}
                      >
                        🎬
                        <span className="ml-1 text-[11px]">
                          {p.series ? "সিরিজ বদল" : "সিরিজ"}
                        </span>
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 border-amber-300 px-2 text-amber-800 hover:bg-amber-50"
                        onClick={() => {
                          setRenameValue(p.name);
                          setRenameTarget({ id: p.id, name: p.name, cloud: true });
                        }}
                        aria-label={`${p.name} প্রজেক্টের নাম বদলান`}
                      >
                        <Pencil className="h-3 w-3" aria-hidden />
                        <span className="ml-1 text-[11px]">নাম</span>
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 border-amber-300 px-2 text-amber-800 hover:bg-amber-50"
                        onClick={() => void handleDuplicateCloud(p)}
                        aria-label={`${p.name} প্রজেক্টের কপি বানান`}
                      >
                        <Copy className="h-3 w-3" aria-hidden />
                        <span className="ml-1 text-[11px]">কপি</span>
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 border-rose-200 text-rose-700 hover:bg-rose-50"
                        onClick={() => deleteProject(p.id)}
                        aria-label={`${p.name} প্রজেক্ট ডিলিট করুন`}
                      >
                        <Trash2 className="h-3 w-3" aria-hidden />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>

      {/* ---------- Phase 13 — rename dialog ---------- */}
      <Dialog
        open={renameTarget !== null}
        onOpenChange={(o) => {
          if (!o) setRenameTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-orange-800">পর্বের নাম বদলান</DialogTitle>
            <DialogDescription>
              {renameTarget?.cloud
                ? "ক্লাউডে সেভ করা পর্বের নাম বদলানো হবে।"
                : "ডিভাইসে সেভ করা পর্বের নাম বদলানো হবে।"}
            </DialogDescription>
          </DialogHeader>
          <Input
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            placeholder="নতুন নাম"
            className="border-amber-300"
            aria-label="পর্বের নতুন নাম"
            onKeyDown={(e) => {
              if (e.key === "Enter" && renameValue.trim()) void handleRenameConfirm();
            }}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRenameTarget(null)}>
              বাতিল
            </Button>
            <Button
              onClick={() => void handleRenameConfirm()}
              disabled={!renameValue.trim()}
              className="bg-orange-600 text-white hover:bg-orange-700"
            >
              নাম রাখুন
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ---------- Phase 14 — সিরিজ সেট করার ডায়ালগ ---------- */}
      <Dialog
        open={seriesTarget !== null}
        onOpenChange={(o) => {
          if (!o) setSeriesTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-orange-800">সিরিজ ঠিক করুন</DialogTitle>
            <DialogDescription>
              {seriesTarget?.cloud
                ? `"${seriesTarget?.name}" ক্লাউড পর্বটি কোন সিরিজে থাকবে? খালি রাখলে সিরিজ-বাইরে যাবে।`
                : `"${seriesTarget?.name}" পর্বটি কোন সিরিজে থাকবে? খালি রাখলে সিরিজ-বাইরে যাবে।`}
            </DialogDescription>
          </DialogHeader>
          <Input
            value={seriesValue}
            onChange={(e) => setSeriesValue(e.target.value)}
            placeholder="সিরিজের নাম — যেমন: গোপাল ভাঁড় মজা"
            className="border-teal-300"
            aria-label="সিরিজের নাম"
            list="thatta-series-suggestions-edit"
            onKeyDown={(e) => {
              if (e.key === "Enter") void handleSeriesConfirm();
            }}
          />
          <datalist id="thatta-series-suggestions-edit">
            {allSeriesNames.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setSeriesTarget(null)}>
              বাতিল
            </Button>
            <Button
              onClick={() => void handleSeriesConfirm()}
              className="bg-teal-700 text-white hover:bg-teal-800"
            >
              সিরিজ রাখুন
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ---------- Phase 14 — কাস্ট সিঙ্ক কনফার্ম ডায়ালগ ---------- */}
      <Dialog
        open={castSyncOpen}
        onOpenChange={(o) => {
          if (!castSyncBusy) setCastSyncOpen(o);
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-teal-900">🎭 কাস্ট সিঙ্ক — সিরিজের সব পর্বে</DialogTitle>
            <DialogDescription>
              স্টুডিওর বর্তমান ক্যারেক্টারের চেহারা ({bnNum(designs.length)}জন) বাছাই করা
              সিরিজের সব সেভ করা পর্বে বসে যাবে। সংলাপ, দৃশ্য ও টাইমিং — কিছুই বদলাবে না।
            </DialogDescription>
          </DialogHeader>
          {allSeriesNames.length === 0 ? (
            <p className="rounded-lg border border-dashed border-teal-300 p-4 text-center text-sm text-teal-800">
              এখনো কোনো সিরিজ নেই — আগে প্রজেক্ট সেভ করার সময় সিরিজের নাম দিন বা
              লাইব্রেরির 🎬 বাটনে সিরিজ সেট করুন।
            </p>
          ) : (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-teal-900">
                  কোন সিরিজে বসানো হবে?
                </Label>
                <Select
                  value={castSyncSeries}
                  onValueChange={setCastSyncSeries}
                >
                  <SelectTrigger
                    className="border-teal-300"
                    aria-label="কাস্ট সিঙ্কের সিরিজ বাছুন"
                  >
                    <SelectValue placeholder="সিরিজ বাছুন..." />
                  </SelectTrigger>
                  <SelectContent>
                    {allSeriesNames.map((s) => (
                      <SelectItem key={s} value={s}>
                        🎬 {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {castSyncSeries.trim() && (
                <p className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-medium text-teal-800">
                  পাওয়া গেছে: ডিভাইসে {bnNum(castSyncDeviceCount)}টি + ক্লাউডে{" "}
                  {bnNum(castSyncCloudCount)}টি পর্ব
                </p>
              )}
              <div className="flex justify-end gap-2">
                <Button
                  variant="outline"
                  onClick={() => setCastSyncOpen(false)}
                  disabled={castSyncBusy}
                >
                  বাতিল
                </Button>
                <Button
                  onClick={() => void runCastSync()}
                  disabled={
                    castSyncBusy ||
                    !castSyncSeries.trim() ||
                    castSyncDeviceCount + castSyncCloudCount === 0
                  }
                  className="bg-teal-700 text-white hover:bg-teal-800"
                >
                  {castSyncBusy ? "সিঙ্ক হচ্ছে..." : "সিঙ্ক শুরু করুন"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ---------- Export dialog (Sprint 7 — premium MP4) ---------- */}
      <Dialog
        open={exportOpen}
        onOpenChange={(o) => {
          if (!exportProgress) setExportOpen(o);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-orange-800">ভিডিও এক্সপোর্ট — প্রিমিয়াম MP4</DialogTitle>
            <DialogDescription>
              প্রতিটি ফ্রেম নিখুঁতভাবে রেন্ডার হয় — ভিডিও ঝকঝকে, ভয়েস পারফেক্ট সিঙ্কে।
            </DialogDescription>
          </DialogHeader>
          {exportProgress ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-sm font-semibold text-amber-900">
                <span>⚙️ {exportProgress.phase}</span>
                <span>
                  {bnNum(
                    exportProgress.total > 0
                      ? Math.round((exportProgress.done / exportProgress.total) * 100)
                      : 0,
                  )}
                  %
                </span>
              </div>
              <Progress
                value={
                  exportProgress.total > 0
                    ? (exportProgress.done / exportProgress.total) * 100
                    : 0
                }
                className="h-3"
              />
              <p className="text-xs text-amber-700">
                ফ্রেম {bnNum(exportProgress.done)} / {bnNum(exportProgress.total)}
              </p>
              <Button
                variant="outline"
                className="w-full border-rose-200 text-rose-700 hover:bg-rose-50"
                onClick={() => {
                  cancelExportRef.current = true;
                }}
                disabled={cancelExportRef.current}
              >
                বাতিল করুন
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-amber-900">রেজোলিউশন</Label>
                  <Select
                    value={exportQuality}
                    onValueChange={(v) => setExportQuality(v as "720" | "1080")}
                  >
                    <SelectTrigger className="border-amber-300" aria-label="ভিডিওর রেজোলিউশন">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="720">720p HD</SelectItem>
                      <SelectItem value="1080">1080p Full HD</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-amber-900">ফ্রেমরেট</Label>
                  <Select
                    value={String(exportFps)}
                    onValueChange={(v) => setExportFps(Number(v))}
                  >
                    <SelectTrigger className="border-amber-300" aria-label="ভিডিওর ফ্রেমরেট">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="24">২৪fps (সিনেমা)</SelectItem>
                      <SelectItem value="30">৩০fps (স্মুথ)</SelectItem>
                      <SelectItem value="60">৬০fps (অতি-মসৃণ)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-amber-900">
                  কী এক্সপোর্ট হবে?
                </Label>
                {scenes.length > 1 ? (
                  <RadioGroup
                    value={exportScope}
                    onValueChange={(v) => setExportScope(v as "episode" | "scene")}
                    className="grid grid-cols-2 gap-2"
                  >
                    <label
                      htmlFor="scope-episode"
                      className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                        exportScope === "episode"
                          ? "border-orange-600 bg-orange-50 text-orange-800"
                          : "border-amber-200 bg-white text-amber-900 hover:bg-amber-50"
                      }`}
                    >
                      <RadioGroupItem value="episode" id="scope-episode" />
                      🎞️ সম্পূর্ণ এপিসোড ({bnNum(scenes.length)} দৃশ্য)
                    </label>
                    <label
                      htmlFor="scope-scene"
                      className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                        exportScope === "scene"
                          ? "border-orange-600 bg-orange-50 text-orange-800"
                          : "border-amber-200 bg-white text-amber-900 hover:bg-amber-50"
                      }`}
                    >
                      <RadioGroupItem value="scene" id="scope-scene" />
                      🎬 শুধু এই দৃশ্যটি
                    </label>
                  </RadioGroup>
                ) : (
                  <p className="rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2 text-xs text-amber-700">
                    🎬 শুধু বর্তমান দৃশ্যটি এক্সপোর্ট হবে। একাধিক দৃশ্য বানালে সম্পূর্ণ এপিসোড এক ভিডিওতে আসবে!
                  </p>
                )}
                {exportScope === "episode" && scenes.length > 1 && (
                  <p className="text-xs text-amber-600">
                    দৃশ্যগুলো ক্রমানুসারে এক ভিডিওতে আসবে — দৃশ্য বদলে ছোট ফেড, মোট ~{bnNum(episodeTiming(scenes, (id) => getCachedAudio(id)).total.toFixed(1))} সেকেন্ড।
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-amber-900">কথার নাম-ট্যাগ</p>
                  <p className="text-xs text-amber-700">কে বলছে সেটা ভিডিওতে দেখাবে</p>
                </div>
                <Switch
                  checked={exportTags}
                  onCheckedChange={setExportTags}
                  aria-label="নাম-ট্যাগ চালু/বন্ধ"
                />
              </div>

              <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-amber-900">ফেড-ইন / ফেড-আউট</p>
                  <p className="text-xs text-amber-700">শুরু ও শেষে সিনেমার মতো পলিশড ফেড</p>
                </div>
                <Switch
                  checked={exportFade}
                  onCheckedChange={setExportFade}
                  aria-label="ফেড চালু/বন্ধ"
                />
              </div>

              {/* Phase 6 — বাংলা সাবটাইটেল বার্ন-ইন */}
              <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-amber-900">বাংলা সাবটাইটেল বার্ন-ইন</p>
                  <p className="text-xs text-amber-700">
                    সিনেমা-স্টাইল সাবটাইটেল বার ভিডিওতে বসবে (ইউটিউব-রেডি)
                  </p>
                </div>
                <Switch
                  checked={exportSubs}
                  onCheckedChange={setExportSubs}
                  aria-label="সাবটাইটেল বার্ন-ইন চালু/বন্ধ"
                />
              </div>

              {/* Phase 11 — কমিক সংলাপ বাবল */}
              <div className="flex items-center justify-between rounded-xl border border-orange-200 bg-orange-50/60 p-3">
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-orange-900">💬 সংলাপ বাবল (কমিক স্টাইল)</p>
                  <p className="text-xs text-orange-700">
                    চরিত্রের মাথার উপরে বাবলে সংলাপ — সাবটাইটেল বারের বদলে
                  </p>
                </div>
                <Switch
                  checked={exportBubbles}
                  onCheckedChange={setExportBubbles}
                  aria-label="সংলাপ বাবল চালু/বন্ধ"
                />
              </div>

              {/* Phase 14 — সিরিজ ইন্ট্রো কার্ড */}
              <div className="space-y-2 rounded-xl border border-teal-200 bg-teal-50/60 p-3">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-teal-900">🎬 সিরিজ ইন্ট্রো কার্ড</p>
                    <p className="text-xs text-teal-700">
                      ভিডিওর শুরুতে ৩ সেকেন্ডের অ্যানিমেটেড ওপেনিং — সিরিজের নাম + পর্ব
                    </p>
                  </div>
                  <Switch
                    checked={exportIntro}
                    onCheckedChange={setExportIntro}
                    aria-label="সিরিজ ইন্ট্রো কার্ড চালু/বন্ধ"
                  />
                </div>
                {exportIntro && (
                  <div className="space-y-2 pt-1">
                    <Input
                      value={exportIntroSeries}
                      onChange={(e) => setExportIntroSeries(e.target.value)}
                      placeholder="সিরিজের নাম — যেমন: গোপাল ভাঁড় মজা"
                      className="border-teal-300 bg-white"
                      aria-label="ইন্ট্রো কার্ডের সিরিজ নাম"
                    />
                    <Input
                      value={exportIntroEpisode}
                      onChange={(e) => setExportIntroEpisode(e.target.value)}
                      placeholder="পর্বের নাম (ঐচ্ছিক) — যেমন: মিথ্যে সাক্ষী"
                      className="border-teal-200 bg-white"
                      aria-label="ইন্ট্রো কার্ডের পর্বের নাম"
                    />
                    {exportIntroSeries.trim().length === 0 && (
                      <p className="text-xs text-teal-700">
                        ইন্ট্রো আসতে সিরিজের নাম লিখুন।
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Phase 12 — ইউটিউব এন্ড-কার্ড */}
              <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50/60 p-3">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-rose-900">🔔 ইউটিউব এন্ড-কার্ড</p>
                    <p className="text-xs text-rose-700">
                      ভিডিওর শেষে ৩.৫ সেকেন্ডের সাবস্ক্রাইব রিমাইন্ডার কার্ড (শুধু MP4-তে)
                    </p>
                  </div>
                  <Switch
                    checked={exportEndCard}
                    onCheckedChange={setExportEndCard}
                    aria-label="এন্ড-কার্ড চালু/বন্ধ"
                  />
                </div>
                {exportEndCard && (
                  <div className="space-y-2 pt-1">
                    <Input
                      value={exportChannel}
                      onChange={(e) => setExportChannel(e.target.value)}
                      placeholder="আপনার চ্যানেলের নাম — যেমন: গোপাল ফ্যান টিভি"
                      className="border-rose-300 bg-white"
                      aria-label="চ্যানেলের নাম (এন্ড-কার্ড)"
                    />
                    <Input
                      value={exportNext}
                      onChange={(e) => setExportNext(e.target.value)}
                      placeholder="পরের পর্বের ঘোষণা (ঐচ্ছিক) — যেমন: মামার বিয়ে বাড়ি"
                      className="border-rose-200 bg-white"
                      aria-label="পরের পর্বের ঘোষণা"
                    />
                    {exportChannel.trim().length === 0 && (
                      <p className="text-xs text-rose-600">
                        এন্ড-কার্ড আসতে চ্যানেলের নাম লিখুন।
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Phase 12 — চ্যানেল ওয়াটারমার্ক */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-amber-900">
                  চ্যানেল ওয়াটারমার্ক (ঐচ্ছিক)
                </Label>
                <Input
                  value={exportWatermark}
                  onChange={(e) => setExportWatermark(e.target.value)}
                  placeholder="যেমন: গোপাল ফ্যান টিভি — খালি রাখলে স্টুডিওর ব্যাজ থাকবে"
                  className="border-amber-300"
                  aria-label="চ্যানেল ওয়াটারমার্ক"
                />
                <p className="text-xs text-amber-600">
                  লিখলে ভিডিওর কোণে 📺 আপনার চ্যানেলের নাম দেখা যাবে — সব এক্সপোর্টে (MP4/GIF)।
                </p>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-amber-900">
                  টাইটেল কার্ড (ঐচ্ছিক)
                </Label>
                <Input
                  value={exportTitle}
                  onChange={(e) => setExportTitle(e.target.value)}
                  placeholder="যেমন: গোপাল ভাঁড় ও মিথ্যে সাক্ষী"
                  className="border-amber-300"
                  aria-label="টাইটেল কার্ড"
                />
                <p className="text-xs text-amber-600">
                  লিখলে ভিডিওর শুরুতে ২ সেকেন্ডের সুন্দর টাইটেল কার্ড আসবে।
                </p>
              </div>

              {/* Phase 13 — SRT সাবটাইটেল সাইডকার (অফলাইনেও, সাথে সাথে) */}
              <Button
                variant="outline"
                onClick={handleSrtExport}
                className="w-full border-teal-300 text-teal-800 hover:bg-teal-50"
              >
                <Captions className="mr-2 h-4 w-4" aria-hidden /> সাবটাইটেল (.srt) ডাউনলোড — YouTube ক্যাপশন
              </Button>

              <div
                className={`rounded-lg border px-3 py-2 text-xs ${
                  fastExport
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-amber-300 bg-amber-50 text-amber-800"
                }`}
              >
                {fastExport
                  ? "⚡ দ্রুত এক্সপোর্ট ইঞ্জিন রেডি — রিয়েল-টাইমের চেয়ে অনেক কম সময়ে MP4 (H.264) তৈরি হবে।"
                  : "ℹ️ এই ব্রাউজারে দ্রুত ইঞ্জিন নেই — রিয়েল-টাইম রেকর্ডিং হবে (কার্টুনের সমান সময় লাগবে)। Chrome ব্যবহার করলে দ্রুত MP4 পাবেন।"}
              </div>

              {fastExport ? (
                <div className="space-y-2">
                  <Button
                    onClick={runFastExport}
                    className="w-full bg-orange-600 text-white hover:bg-orange-700"
                  >
                    <Film className="mr-2 h-4 w-4" aria-hidden /> MP4 এক্সপোর্ট শুরু করুন
                  </Button>
                  <div className="grid grid-cols-2 gap-2">
                    {/* Phase 6 — সোশ্যাল মিডিয়া GIF */}
                    <Button
                      variant="outline"
                      onClick={runGifExport}
                      disabled={gifBusy || exporting}
                      className="border-teal-300 text-teal-800 hover:bg-teal-50"
                    >
                      <ImageIcon className="mr-2 h-4 w-4" aria-hidden />
                      {gifBusy ? "GIF হচ্ছে..." : "GIF (সোশ্যাল)"}
                    </Button>
                    {/* Phase 6 — এক ক্লিকে শেয়ার */}
                    <Button
                      variant="outline"
                      onClick={() => void shareLastMp4()}
                      disabled={!canShareMp4 || exporting}
                      className="border-emerald-300 text-emerald-800 hover:bg-emerald-50"
                      title={canShareMp4 ? "এক্সপোর্ট করা ভিডিও শেয়ার করুন" : "আগে MP4 এক্সপোর্ট করুন"}
                    >
                      <Share2 className="mr-2 h-4 w-4" aria-hidden /> শেয়ার
                    </Button>
                  </div>
                  {/* Phase 11 — কমিক পেজ এক্সপোর্ট */}
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant="outline"
                      onClick={() => void runComicExport("jpg")}
                      disabled={comicBusy || exporting || gifBusy}
                      className="border-orange-300 text-orange-800 hover:bg-orange-50"
                    >
                      <ImageIcon className="mr-2 h-4 w-4" aria-hidden />
                      {comicBusy ? "কমিক হচ্ছে..." : "কমিক ছবি (JPG)"}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => void runComicExport("pdf")}
                      disabled={comicBusy || exporting || gifBusy}
                      className="border-orange-300 text-orange-800 hover:bg-orange-50"
                    >
                      <FileDown className="mr-2 h-4 w-4" aria-hidden />
                      {comicBusy ? "কমিক হচ্ছে..." : "কমিক PDF (প্রিন্ট)"}
                    </Button>
                  </div>
                  <p className="text-center text-[11px] text-amber-600">
                    GIF = 480×270 • প্রথম ১০ সেকেন্ড • এক্সপোর্টের পর "শেয়ার" চাপলে সরাসরি WhatsApp ইত্যাদিতে যাবে
                  </p>
                </div>
              ) : (
                <Button
                  onClick={() => {
                    setExportOpen(false);
                    exportRealtime();
                  }}
                  className="w-full bg-orange-600 text-white hover:bg-orange-700"
                >
                  <Film className="mr-2 h-4 w-4" aria-hidden /> রিয়েল-টাইম রেকর্ডিং শুরু করুন
                </Button>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ---------- Template picker (Phase 1) ---------- */}
      <Dialog open={templatesOpen} onOpenChange={setTemplatesOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-orange-800">রেডিমেড টেমপ্লেট</DialogTitle>
            <DialogDescription>
              এক ক্লিকে সাজানো মজার দৃশ্য — প্লে করে দেখুন, তারপর নিজের মতো বদলে ফেলুন।
              বর্তমান দৃশ্য বদলে যাবে, তবে Ctrl+Z দিয়ে সবসময় ফিরে আসা যায়।
            </DialogDescription>
          </DialogHeader>
          <div className="thatta-scroll max-h-80 space-y-2.5 overflow-y-auto pr-1">
            {TEMPLATES.map((t) => (
              <div
                key={t.id}
                className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50/60 p-3"
              >
                <span className="text-3xl" aria-hidden>
                  {t.emoji}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-amber-950">{t.name}</p>
                  <p className="text-xs leading-snug text-amber-700">{t.desc}</p>
                </div>
                <Button
                  size="sm"
                  onClick={() => handleLoadTemplate(t.id)}
                  className="shrink-0 bg-orange-600 text-white hover:bg-orange-700"
                >
                  লোড করুন
                </Button>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* ---------- Crash recovery dialog (Phase 1) ---------- */}
      <Dialog
        open={recoverAt != null}
        onOpenChange={(o) => {
          if (!o) setRecoverAt(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-orange-800">
              শেষবার অ্যাপ হঠাৎ বন্ধ হয়েছিল
            </DialogTitle>
            <DialogDescription>
              {recoverAt != null && (
                <>
                  আপনার কাজের স্বয়ংক্রিয় ব্যাকআপ পাওয়া গেছে (সময়:{" "}
                  {new Date(recoverAt).toLocaleTimeString("bn-BD", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                  )। বর্তমান অবস্থাও রক্ষা পেয়েছে — দরকার হলে ব্যাকআপ থেকে ফিরিয়ে আনুন।
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              onClick={handleRestoreBackup}
              className="flex-1 bg-emerald-600 text-white hover:bg-emerald-700"
            >
              💾 ব্যাকআপ রিস্টোর করুন
            </Button>
            <Button
              variant="outline"
              onClick={() => setRecoverAt(null)}
              className="flex-1 border-amber-300"
            >
              বর্তমান অবস্থা রাখুন
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ---------- Keyboard shortcuts cheat-sheet ---------- */}
      <Dialog open={shortcutsOpen} onOpenChange={setShortcutsOpen}>
        <DialogContent className="max-w-md rounded-2xl border-amber-200">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-orange-900">
              <Keyboard className="h-5 w-5 text-amber-600" aria-hidden /> কীবোর্ড শর্টকাট
            </DialogTitle>
            <DialogDescription>
              দ্রুত কাজ করার জন্য এই চাবিগুলো মনে রাখুন — টাইপ করার সময় চলবে না।
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            {SHORTCUTS.map((s) => (
              <div
                key={s.keys}
                className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/60 px-3 py-2"
              >
                <span className="text-sm text-amber-900">{s.label}</span>
                <kbd className="rounded-md border border-amber-300 bg-white px-2 py-0.5 font-mono text-xs font-semibold text-orange-800 shadow-sm">
                  {s.keys}
                </kbd>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* ---------- Phase 2: script importer (Phase 9: AI draft handoff) ---------- */}
      <ScriptDialog
        open={scriptOpen}
        onOpenChange={(o) => {
          setScriptOpen(o);
          if (!o) setAiScriptDraft(""); // AI draft has been consumed — reset
        }}
        initialText={aiScriptDraft || undefined}
      />

      {/* ---------- Phase 9: AI সহকারী ---------- */}
      <AiCopilot
        open={aiOpen}
        onOpenChange={setAiOpen}
        onSendToScript={(script) => {
          setAiScriptDraft(script);
          setScriptOpen(true);
        }}
      />

      {/* ---------- Phase 3: two-character interactions ---------- */}
      {/* ---------- Phase 4: সাউন্ড স্টুডিও ---------- */}
      <SoundStudio
        open={soundOpen}
        onOpenChange={setSoundOpen}
        onAudioChanged={() => setAudioVersion((v) => v + 1)}
        playhead={currentTime}
        sceneDuration={Math.max(2, totalDuration)}
      />

      <InteractionDialog open={interactionsOpen} onOpenChange={setInteractionsOpen} />
      {/* Phase 8 — অফলাইন স্টোরেজ ম্যানেজার */}
      <StorageManager open={storageOpen} onOpenChange={setStorageOpen} />

      {/* ---------- Phase 7 — hidden file inputs (project / character packs) ---------- */}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void importProjectFile(f);
          e.target.value = "";
        }}
        aria-hidden
      />
      <input
        ref={charInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void importCharacterPack(f);
          e.target.value = "";
        }}
        aria-hidden
      />

      {/* ---------- Phase 7 — গ্যালারিতে পাবলিশ ---------- */}
      <PublishDialog
        open={publishOpen}
        onOpenChange={setPublishOpen}
        collectPayload={collectPublishPayload}
      />

      {/* ---------- Phase 13 — AI পাবলিশ সহকারী ---------- */}
      <PublishAssistant
        open={assistantOpen}
        onOpenChange={setAssistantOpen}
        projectName={projectName}
      />

      {/* ---------- Phase 6 — থাম্বনেইল ডিজাইনার ---------- */}
      <ThumbnailDialog
        open={thumbOpen}
        onOpenChange={setThumbOpen}
        defaultTitle={projectName || ""}
        getStageFrame={() => {
          const canvas = canvasRef.current;
          if (!canvas) return null;
          try {
            return canvas.toDataURL("image/jpeg", 0.8);
          } catch {
            return null;
          }
        }}
      />

      {/* ---------- Guided tour (Phase 1) ---------- */}
      <GuidedTour
        steps={TOUR_STEPS}
        open={tourOpen}
        onClose={() => {
          markTourDone();
          setTourOpen(false);
        }}
      />
    </div>
  );
}
