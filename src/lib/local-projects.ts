// ============================================================
// ঠাট্টা স্টুডিও — Sprint 7: offline project store (localStorage)
//
// "ডিভাইসে সেভ" keeps the serialized scene + cast on the device so
// projects reload with ZERO network — the heart of the full-offline
// PWA promise. The API is synchronous (call sites rely on it), so we
// back it with localStorage: a small JSON index plus one key per
// project. If the ~5 MB quota fills up, the OLDEST project is evicted
// automatically after a warning toast-worthy flag on the meta.
// ============================================================

export interface LocalProjectMeta {
  id: string;
  name: string;
  /** epoch ms of the last save */
  updatedAt: number;
  /** serialized project JSON byte size (for future UI) */
  size: number;
  /** Phase 14 — সিরিজ (optional series name, groups episodes in the library) */
  series?: string;
}

export interface LocalProject extends LocalProjectMeta {
  data: string;
}

const INDEX_KEY = 'thatta.projects.index';
const PROJECT_KEY = (id: string) => `thatta.project.${id}`;
const MAX_PROJECTS = 40;

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function readIndex(): LocalProjectMeta[] {
  if (typeof window === 'undefined') return [];
  return safeParse<LocalProjectMeta[]>(window.localStorage.getItem(INDEX_KEY), []);
}

function writeIndex(list: LocalProjectMeta[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(INDEX_KEY, JSON.stringify(list));
  } catch {
    /* index is tiny — ignore write failures */
  }
}

function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/** All device-saved projects, newest first. */
export function listLocalProjects(): LocalProjectMeta[] {
  return readIndex().sort((a, b) => b.updatedAt - a.updatedAt);
}

/**
 * Save (or overwrite, when a project with the same name exists) the
 * serialized project on this device. Returns the fresh metadata.
 * `series` (Phase 14) tags the episode with a series name — an empty
 * string clears it, undefined keeps the existing value.
 */
export function saveLocalProject(
  name: string,
  data: string,
  series?: string,
): LocalProjectMeta {
  const index = readIndex();
  const existing = index.find((p) => p.name === name);

  const cleanSeries =
    series === undefined
      ? existing?.series
      : series.trim().slice(0, 60) || undefined;

  const meta: LocalProjectMeta = existing
    ? { ...existing, updatedAt: Date.now(), size: data.length, series: cleanSeries }
    : { id: newId(), name, updatedAt: Date.now(), size: data.length, series: cleanSeries };

  // persist the payload first — if the quota is full, evict the oldest
  // OTHER project and retry once before giving up
  const put = (): boolean => {
    try {
      window.localStorage.setItem(PROJECT_KEY(meta.id), JSON.stringify(meta) + '\u0000' + data);
      return true;
    } catch {
      return false;
    }
  };

  let ok = put();
  if (!ok) {
    const oldest = [...index]
      .filter((p) => p.id !== meta.id)
      .sort((a, b) => a.updatedAt - b.updatedAt)[0];
    if (oldest) {
      deleteLocalProject(oldest.id);
      ok = put();
    }
  }
  if (!ok) {
    throw new Error('ডিভাইসে জায়গা নেই — পুরনো প্রজেক্ট ডিলিট করুন');
  }

  writeIndex([...index.filter((p) => p.id !== meta.id), meta].slice(-MAX_PROJECTS));
  return meta;
}

/** Load one device project (with its serialized data), or null. */
export function getLocalProject(id: string): LocalProject | null {
  if (typeof window === 'undefined') return null;
  const raw = window.localStorage.getItem(PROJECT_KEY(id));
  if (!raw) return null;

  const sep = raw.indexOf('\u0000');
  const meta = safeParse<LocalProjectMeta | null>(
    sep === -1 ? raw : raw.slice(0, sep),
    null,
  );
  const data = sep === -1 ? '' : raw.slice(sep + 1);
  if (!meta) return null;
  return { ...meta, data };
}

/** Remove a device project permanently. */
export function deleteLocalProject(id: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(PROJECT_KEY(id));
  } catch {
    /* nothing to undo */
  }
  writeIndex(readIndex().filter((p) => p.id !== id));
}

/**
 * Phase 13 — rename a device project (index + stored meta).
 * Returns the updated metadata, or null when the id is unknown.
 */
export function renameLocalProject(id: string, name: string): LocalProjectMeta | null {
  if (typeof window === 'undefined') return null;
  const clean = name.trim().slice(0, 80);
  if (!clean) return null;

  const index = readIndex();
  const meta = index.find((p) => p.id === id);
  if (!meta) return null;

  const updated: LocalProjectMeta = { ...meta, name: clean, updatedAt: Date.now() };

  // stored payload is `meta\0data` — swap the meta prefix in place
  const raw = window.localStorage.getItem(PROJECT_KEY(id));
  if (raw) {
    const sep = raw.indexOf('\u0000');
    const data = sep === -1 ? '' : raw.slice(sep + 1);
    try {
      window.localStorage.setItem(
        PROJECT_KEY(id),
        JSON.stringify(updated) + '\u0000' + data,
      );
    } catch {
      return null; // quota hit — do not half-rename
    }
  }
  writeIndex(index.map((p) => (p.id === id ? updated : p)));
  return updated;
}

/**
 * Phase 13 — duplicate a device project under a new id.
 * The copy keeps the serialized payload untouched. Returns the new
 * metadata, or null when the source is missing / quota is full.
 */
export function duplicateLocalProject(id: string): LocalProjectMeta | null {
  const src = getLocalProject(id);
  if (!src) return null;

  const index = readIndex();
  // "Copy of" suffix stays unique-ish; the save dialog dedupes by exact name
  let name = `${src.name} (কপি)`;
  const names = new Set(index.map((p) => p.name));
  let n = 2;
  while (names.has(name)) {
    name = `${src.name} (কপি ${n})`;
    n += 1;
  }

  const meta: LocalProjectMeta = {
    id: newId(),
    name,
    updatedAt: Date.now(),
    size: src.size,
    series: src.series,
  };
  try {
    window.localStorage.setItem(PROJECT_KEY(meta.id), JSON.stringify(meta) + '\u0000' + src.data);
  } catch {
    return null; // quota full — fail cleanly, caller shows a toast
  }
  writeIndex([...index, meta].slice(-MAX_PROJECTS));
  return meta;
}

/**
 * Phase 14 — set (or clear, with an empty string) a device project's
 * series tag without touching its payload. Returns the updated meta.
 */
export function setLocalProjectSeries(id: string, series: string): LocalProjectMeta | null {
  if (typeof window === 'undefined') return null;
  const clean = series.trim().slice(0, 60);
  const index = readIndex();
  const meta = index.find((p) => p.id === id);
  if (!meta) return null;

  const updated: LocalProjectMeta = { ...meta, series: clean || undefined };
  const raw = window.localStorage.getItem(PROJECT_KEY(id));
  if (raw) {
    const sep = raw.indexOf('\u0000');
    const data = sep === -1 ? '' : raw.slice(sep + 1);
    try {
      window.localStorage.setItem(
        PROJECT_KEY(id),
        JSON.stringify(updated) + '\u0000' + data,
      );
    } catch {
      return null; // quota hit — do not half-write
    }
  }
  writeIndex(index.map((p) => (p.id === id ? updated : p)));
  return updated;
}

/**
 * Phase 14 — restore-time raw writer: upsert a project with its ORIGINAL
 * id, name, series and updatedAt preserved (used by the backup archive).
 * Returns false when the quota is full.
 */
export function upsertLocalProjectRaw(
  meta: LocalProjectMeta,
  data: string,
): boolean {
  if (typeof window === 'undefined') return false;
  const clean: LocalProjectMeta = {
    id: meta.id,
    name: String(meta.name ?? 'প্রজেক্ট').slice(0, 80),
    updatedAt: Number(meta.updatedAt) || Date.now(),
    size: data.length,
    ...(meta.series ? { series: String(meta.series).slice(0, 60) } : {}),
  };
  try {
    window.localStorage.setItem(
      PROJECT_KEY(clean.id),
      JSON.stringify(clean) + '\u0000' + data,
    );
  } catch {
    return false;
  }
  const index = readIndex().filter((p) => p.id !== clean.id);
  writeIndex([...index, clean].slice(-MAX_PROJECTS));
  return true;
}

/** Phase 13 — lightweight episode stats for the library list. */
export interface ProjectStats {
  scenes: number;
  beats: number;
}

/**
 * Count scenes/beats without normalizing — legacy single-scene
 * projects count as one scene. Never throws.
 */
export function localProjectStats(data: string): ProjectStats {
  try {
    const parsed = JSON.parse(data) as {
      scenes?: unknown;
      scene?: { beats?: unknown };
    };
    if (Array.isArray(parsed.scenes)) {
      let beats = 0;
      for (const s of parsed.scenes) {
        const arr = (s as { scene?: { beats?: unknown } })?.scene?.beats;
        if (Array.isArray(arr)) beats += arr.length;
      }
      return { scenes: parsed.scenes.length, beats };
    }
    if (parsed.scene) {
      const beats = Array.isArray(parsed.scene.beats) ? parsed.scene.beats.length : 0;
      return { scenes: 1, beats };
    }
  } catch {
    /* corrupted entry — show zeros rather than crash the list */
  }
  return { scenes: 0, beats: 0 };
}
