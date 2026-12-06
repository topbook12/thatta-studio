// ============================================================
// ঠাট্টা স্টুডিও — Phase 14: ফুল ব্যাকআপ আর্কাইভ
//
// One JSON file with EVERY device-saved project (payloads + names +
// series tags + timestamps). The mission is "ভুল করলেও ভয় নেই" —
// device loss or quota eviction can no longer delete a career's work:
// download the archive, restore it on any device, fully offline.
// ============================================================

import {
  deleteLocalProject,
  listLocalProjects,
  getLocalProject,
  upsertLocalProjectRaw,
  type LocalProjectMeta,
} from './local-projects';

export interface BackupEntry {
  id: string;
  name: string;
  series?: string;
  updatedAt: number;
  size: number;
  /** serialized project payload ({ designs, scenes, activeSceneId }) */
  data: string;
}

export interface BackupFile {
  app: 'thatta-studio-backup';
  version: 1;
  exportedAt: string;
  projects: BackupEntry[];
}

export type RestoreMode = 'merge' | 'replace';

export interface RestoreResult {
  restored: number;
  skipped: number;
  failed: number;
}

/** Collect every device project into one backup JSON string. */
export function buildDeviceBackup(): { json: string; count: number; bytes: number } {
  const metas = listLocalProjects();
  const projects: BackupEntry[] = [];
  for (const m of metas) {
    const p = getLocalProject(m.id);
    if (!p || !p.data) continue;
    projects.push({
      id: p.id,
      name: p.name,
      ...(p.series ? { series: p.series } : {}),
      updatedAt: p.updatedAt,
      size: p.size,
      data: p.data,
    });
  }
  const file: BackupFile = {
    app: 'thatta-studio-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    projects,
  };
  const json = JSON.stringify(file);
  return { json, count: projects.length, bytes: json.length };
}

/** Backup archive download filename: thatta-backup-YYYY-MM-DD.json */
export function backupFileName(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `thatta-backup-${y}-${m}-${day}.json`;
}

/**
 * Validate a backup file string → entries. Returns null when the file
 * is not a ঠাট্টা স্টুডিও backup (wrong app tag / shape / nothing usable).
 */
export function parseBackup(raw: string): BackupEntry[] | null {
  try {
    const parsed = JSON.parse(raw) as Partial<BackupFile>;
    if (parsed.app !== 'thatta-studio-backup' || !Array.isArray(parsed.projects)) {
      return null;
    }
    const entries: BackupEntry[] = [];
    for (const e of parsed.projects) {
      if (!e || typeof e !== 'object') continue;
      if (typeof e.id !== 'string' || !e.id) continue;
      if (typeof e.data !== 'string' || !e.data) continue;
      entries.push({
        id: e.id,
        name: typeof e.name === 'string' && e.name ? e.name : 'প্রজেক্ট',
        ...(typeof e.series === 'string' && e.series ? { series: e.series } : {}),
        updatedAt: Number(e.updatedAt) || Date.now(),
        size: Number(e.size) || e.data.length,
        data: e.data,
      });
    }
    return entries.length > 0 ? entries : null;
  } catch {
    return null;
  }
}

/** A backup meta view for the restore preview UI. */
export type BackupEntryMeta = Omit<BackupEntry, 'data'>;

/**
 * Restore backup entries onto this device.
 * - merge (default): skips entries whose id OR name already exists —
 *   nothing the user made since the backup is ever overwritten.
 * - replace: wipes every device project first, then writes the archive.
 */
export function restoreBackup(
  entries: BackupEntry[],
  mode: RestoreMode,
): RestoreResult {
  const result: RestoreResult = { restored: 0, skipped: 0, failed: 0 };

  if (mode === 'replace') {
    for (const p of listLocalProjects()) deleteLocalProject(p.id);
  } else {
    const existing = listLocalProjects();
    const ids = new Set(existing.map((p) => p.id));
    const names = new Set(existing.map((p) => p.name));
    entries = entries.filter((e) => {
      if (ids.has(e.id) || names.has(e.name)) {
        result.skipped += 1;
        return false;
      }
      return true;
    });
  }

  for (const e of entries) {
    const meta: LocalProjectMeta = {
      id: e.id,
      name: e.name,
      updatedAt: e.updatedAt,
      size: e.size,
      ...(e.series ? { series: e.series } : {}),
    };
    if (upsertLocalProjectRaw(meta, e.data)) {
      result.restored += 1;
    } else {
      result.failed += 1;
    }
  }
  return result;
}

/**
 * Phase 14 — swap the cast inside a serialized project payload while
 * keeping scenes/timing/camera untouched. Returns the new payload, or
 * null when the payload is corrupted / has no episode shape.
 */
export function applyCastToData(
  data: string,
  designs: unknown[],
): string | null {
  try {
    const parsed = JSON.parse(data) as {
      designs?: unknown;
      scenes?: unknown;
      scene?: unknown;
      activeSceneId?: unknown;
      series?: unknown;
    };
    if (!Array.isArray(parsed.scenes) && !parsed.scene) return null;
    const next = { ...parsed, designs };
    return JSON.stringify(next);
  } catch {
    return null;
  }
}
