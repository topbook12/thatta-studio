// ============================================================
// ঠাট্টা স্টুডিও — Phase 11: কমিক পেজ এক্সপোর্ট (Comic page export)
//
// Turns the current episode into a printable comic page:
//   • one panel per scene (up to 6, 2-column grid) rendered at the
//     scene's most dialogue-rich moment — speech bubbles baked in
//   • comic chrome: cream halftone paper, bold title header,
//     caption boxes under every panel, studio footer
//   • output: JPEG (share/print) or a real single-page PDF built
//     from the JPEG without any external dependency
//
// The frames come from the SAME deterministic engine the MP4 export
// uses → the comic always matches what the video shows.
// ============================================================

// A4 portrait at 150 dpi — crisp in print, light in memory
export const COMIC_W = 1240;
export const COMIC_H = 1754;

export interface ComicSceneInfo {
  /** panel caption (scene name) */
  name: string;
  /** dialogue line to print under the panel ('' = none) */
  text: string;
}

export interface ComicPageOptions {
  title: string;
  /** rendered date line in the footer (Bangla) */
  dateLine: string;
  /** scenes in play order (max 6 panels are drawn) */
  scenes: ComicSceneInfo[];
  /**
   * Render scene `sceneIdx` into the given canvas at local time
   * `localT` — studio-tab builds this from the shared episode renderer
   * so panels match playback exactly (bubbles included).
   */
  renderAt: (canvas: HTMLCanvasElement, sceneIdx: number, localT: number) => void;
  /** local time of the chosen moment per scene (seconds) */
  localTimes: number[];
  onProgress?: (done: number, total: number, phase: string) => void;
}

/** deterministic pseudo-random for the halftone paper */
function rnd(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function ellipsize(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1);
  return s + '…';
}

/** Draw one panel's comic chrome (border + caption box) around a frame. */
function drawPanel(
  page: CanvasRenderingContext2D,
  frame: HTMLCanvasElement,
  x: number,
  y: number,
  w: number,
  h: number,
  info: ComicSceneInfo,
) {
  // paper shadow + white mat
  page.save();
  page.shadowColor = 'rgba(64, 34, 8, 0.28)';
  page.shadowBlur = 14;
  page.shadowOffsetY = 6;
  page.fillStyle = '#fffdf8';
  page.beginPath();
  page.roundRect(x, y, w, h, 10);
  page.fill();
  page.restore();

  // the frame itself (stage canvas is 16:9 — cover-fit into the panel)
  page.save();
  page.beginPath();
  page.roundRect(x, y, w, h, 10);
  page.clip();
  const iw = frame.width;
  const ih = frame.height;
  const s = Math.max(w / iw, h / ih);
  const dw = iw * s;
  const dh = ih * s;
  page.drawImage(frame, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  page.restore();

  // bold comic border
  page.strokeStyle = '#26170b';
  page.lineWidth = 5;
  page.beginPath();
  page.roundRect(x, y, w, h, 10);
  page.stroke();

  // ---- caption box ----
  const capH = info.text.trim() ? 58 : 34;
  const capY = y + h + 8;
  page.fillStyle = '#fff7e0';
  page.strokeStyle = '#26170b';
  page.lineWidth = 3;
  page.beginPath();
  page.roundRect(x + 6, capY, w - 12, capH, 8);
  page.fill();
  page.stroke();

  page.textBaseline = 'middle';
  page.textAlign = 'left';
  page.fillStyle = '#9a3412';
  page.font = '700 22px "Hind Siliguri", sans-serif';
  page.fillText(
    ellipsize(page, info.name, w - 40),
    x + 20,
    capY + (info.text.trim() ? 19 : capH / 2),
  );
  if (info.text.trim()) {
    page.fillStyle = '#1c1917';
    page.font = '500 19px "Hind Siliguri", sans-serif';
    page.fillText(ellipsize(page, info.text, w - 40), x + 20, capY + 42);
  }
}

/**
 * Render the full comic page and return it as a JPEG Blob.
 * `canvas` is the live stage canvas (used as the frame source).
 */
export function buildComicPageJpeg(
  canvas: HTMLCanvasElement,
  opts: ComicPageOptions,
): Promise<Blob> {
  const total = opts.scenes.length;
  const page = document.createElement('canvas');
  page.width = COMIC_W;
  page.height = COMIC_H;
  const g = page.getContext('2d');
  if (!g) throw new Error('Canvas 2D unavailable');

  // ---- 1. cream halftone paper ----
  g.fillStyle = '#f7ecd8';
  g.fillRect(0, 0, COMIC_W, COMIC_H);
  g.fillStyle = 'rgba(154, 52, 18, 0.05)';
  for (let i = 0; i < 2600; i++) {
    const dx = rnd(i) * COMIC_W;
    const dy = rnd(i + 9000) * COMIC_H;
    g.beginPath();
    g.arc(dx, dy, 1.5, 0, Math.PI * 2);
    g.fill();
  }

  // ---- 2. double comic page border ----
  g.strokeStyle = '#26170b';
  g.lineWidth = 7;
  g.strokeRect(18, 18, COMIC_W - 36, COMIC_H - 36);
  g.lineWidth = 2.5;
  g.strokeRect(30, 30, COMIC_W - 60, COMIC_H - 60);

  // ---- 3. header: title block ----
  const title = opts.title.trim() || 'ঠাট্টা কমিক';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  // amber banner behind the title
  g.fillStyle = '#fb923c';
  g.beginPath();
  g.roundRect(210, 52, COMIC_W - 420, 96, 16);
  g.fill();
  g.strokeStyle = '#26170b';
  g.lineWidth = 4;
  g.stroke();
  g.fillStyle = '#26170b';
  g.font = '700 52px "Hind Siliguri", sans-serif';
  g.fillText(ellipsize(g, title, COMIC_W - 500), COMIC_W / 2, 102);
  g.fillStyle = '#7c2d12';
  g.font = '600 24px "Hind Siliguri", sans-serif';
  g.fillText('🎬 ঠাট্টা স্টুডিও দিয়ে বানানো কমিক পেজ', COMIC_W / 2, 168);

  // ---- 4. panels (2-col grid, max 6) ----
  const shown = Math.min(6, total);
  const marginX = 52;
  const gapX = 28;
  const gapY = 78; // caption box + breathing room
  const panelW = (COMIC_W - marginX * 2 - gapX) / 2; // 554
  const panelH = Math.round((panelW * 9) / 16); // 312
  const rows = Math.ceil(shown / 2);
  const startY = 200;
  for (let i = 0; i < shown; i++) {
    if (opts.onProgress) {
      opts.onProgress(i, shown + 1, 'কমিক প্যানেল আঁকা হচ্ছে');
    }
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = marginX + col * (panelW + gapX);
    const y = startY + row * (panelH + gapY);
    // render the scene frame at its chosen moment (bubbles included)
    opts.renderAt(canvas, i, opts.localTimes[i] ?? 0);
    drawPanel(g, canvas, x, y, panelW, panelH, opts.scenes[i]);
  }

  // ---- 5. footer ----
  const footY = startY + rows * (panelH + gapY) + 8;
  g.textAlign = 'center';
  g.fillStyle = '#7c2d12';
  g.font = '600 22px "Hind Siliguri", sans-serif';
  const more =
    total > shown ? ` • আরও ${total - shown}টি দৃশ্য ভিডিওতে দেখুন` : '';
  g.fillText(
    `${opts.dateLine}${more}`,
    COMIC_W / 2,
    Math.min(footY, COMIC_H - 56),
  );
  if (opts.onProgress) opts.onProgress(shown + 1, shown + 1, 'চূড়ান্ত প্যাকেজিং');

  return new Promise<Blob>((resolve, reject) => {
    page.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('JPEG encode failed'))),
      'image/jpeg',
      0.92,
    );
  });
}

// ---------------- minimal JPEG → PDF writer ----------------
//
// Builds a valid single-page PDF 1.4 wrapping the JPEG with DCTDecode —
// no external dependency, works fully offline. All strings are pure
// ASCII (the Bangla content lives inside the image itself).

export async function jpegToPdfBlob(
  jpeg: Blob,
  widthPx: number,
  heightPx: number,
): Promise<Blob> {
  const jpg = new Uint8Array(await jpeg.arrayBuffer());
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let len = 0;
  const push = (b: Uint8Array) => {
    chunks.push(b);
    len += b.length;
  };
  const str = (s: string) => push(enc.encode(s));

  const offsets: number[] = [];
  const obj = (n: number, body: string, stream?: Uint8Array) => {
    offsets[n] = len;
    str(`${n} 0 obj\n${body}\n`);
    if (stream) {
      str('stream\n');
      push(stream);
      str('\nendstream\n');
    }
    str('endobj\n');
  };

  str('%PDF-1.4\n%\u00E2\u00E3\u00CF\u00D3\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(
    3,
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${widthPx} ${heightPx}] ` +
      `/Resources << /XObject << /Im0 4 0 R >> /ProcSet [/PDF /ImageC] >> ` +
      `/Contents 5 0 R >>`,
  );
  obj(
    4,
    `<< /Type /XObject /Subtype /Image /Width ${widthPx} /Height ${heightPx} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode ` +
      `/Length ${jpg.length} >>`,
    jpg,
  );
  const content = `q ${widthPx} 0 0 ${heightPx} 0 0 cm /Im0 Do Q\n`;
  obj(5, `<< /Length ${content.length} >>`, enc.encode(content));

  const xref = len;
  let xrefStr = `xref\n0 6\n0000000000 65535 f \n`;
  for (let i = 1; i <= 5; i++) {
    xrefStr += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  xrefStr += `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  str(xrefStr);

  return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
}
