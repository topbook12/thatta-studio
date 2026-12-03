// ============================================================
// ঠাট্টা স্টুডিও — Phase 13 (v1.3): SRT সাবটাইটেল এক্সপোর্ট
//
// Turns the same deterministic subtitle cue list that burns into
// the MP4 into a standard WebVTT-free SubRip (.srt) file that
// YouTube/Facebook accept as a caption sidecar. Pure function of
// the cues → identical file every run, works fully offline.
//
// SRT timing format:  HH:MM:SS,mmm --> HH:MM:SS,mmm
// (comma milliseconds — NOT the dot WebVTT uses)
// ============================================================

export interface SrtCue {
  /** start on the episode timeline (seconds) */
  start: number;
  /** end (exclusive) */
  end: number;
  text: string;
}

/** Seconds → "HH:MM:SS,mmm" with clamped, zero-padded fields. */
export function srtTimestamp(seconds: number): string {
  const t = Math.max(0, seconds);
  const totalMs = Math.round(t * 1000);
  const ms = totalMs % 1000;
  const totalSec = Math.floor(totalMs / 1000);
  const s = totalSec % 60;
  const m = Math.floor(totalSec / 60) % 60;
  const h = Math.floor(totalSec / 3600);
  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms, 3)}`;
}

/** Sanitize one cue line: strip control chars, cap length. */
function sanitizeLine(text: string): string {
  return text
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .trim()
    .slice(0, 220);
}

/**
 * Build an .srt file body from subtitle cues.
 * - skips empty cues
 * - clamps end > start (min 300 ms so players never choke)
 * - overlaps with the previous cue are trimmed (YouTube's caption
 *   editor flags overlaps as warnings — keep the file clean)
 * - number prefix starts at 1
 */
export function cuesToSrt(cues: SrtCue[]): string {
  const blocks: string[] = [];
  let lastEnd = -1;
  let n = 1;
  for (const cue of cues) {
    const text = sanitizeLine(cue.text ?? "");
    if (!text) continue;
    const start = Math.max(0, cue.start, lastEnd);
    const end = Math.max(start + 0.3, cue.end);
    lastEnd = end;
    blocks.push(`${n}\n${srtTimestamp(start)} --> ${srtTimestamp(end)}\n${text}`);
    n += 1;
  }
  return blocks.length ? blocks.join("\n\n") + "\n" : "";
}

/** Trigger a browser download for a small text file. */
export function downloadTextFile(fileName: string, content: string, mime = "text/plain"): void {
  const blob = new Blob(["\uFEFF" + content], {
    type: `${mime};charset=utf-8`,
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/** File name from a project title — safe chars, .srt suffix. */
export function srtFileName(projectTitle: string): string {
  const base =
    projectTitle
      .trim()
      .replace(/[\\/:*?"<>|]+/g, "")
      .replace(/\s+/g, "-")
      .slice(0, 60) || "thatta-cartoon";
  return `${base}.srt`;
}
