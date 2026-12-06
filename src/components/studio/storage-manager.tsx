'use client';

// ============================================================
// ঠাট্টা স্টুডিও — Phase 8: অফলাইন স্টোরেজ ম্যানেজার
// ডিভাইসে কত জায়গা ব্যবহৃত হচ্ছে (কোটা মিটার), প্রতিটি প্রজেক্টের
// সাইজ, এক ট্যাপে প্রজেক্ট ডিলিট ও পুরনোগুলো পরিষ্কার + ভয়েস ক্যাশ
// মোছার বাটন — সব অফলাইনে কাজ করে।
// ============================================================

import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  Database,
  HardDrive,
  Mic2,
  Trash2,
  Eraser,
  FileDown,
  FileUp,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  listLocalProjects,
  deleteLocalProject,
  type LocalProjectMeta,
} from '@/lib/local-projects';
import {
  buildDeviceBackup,
  backupFileName,
  parseBackup,
  restoreBackup,
  type BackupEntry,
  type RestoreMode,
} from '@/lib/backup';
import {
  voiceStoreUsage,
  clearVoiceStore,
} from '@/lib/audio-store';

function bn(n: number): string {
  return n.toLocaleString('bn-BD');
}

function fmtBytes(b: number): string {
  if (b >= 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(1)} মেবাইট`;
  if (b >= 1024) return `${Math.round(b / 1024)} কেবি`;
  return `${bn(b)} বাইট`;
}

function fmtWhen(ms: number): string {
  const d = new Date(ms);
  return d.toLocaleString('bn-BD', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 8000);
}

interface Usage {
  usage: number;
  quota: number;
}

export function StorageManager({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const [projects, setProjects] = useState<LocalProjectMeta[]>([]);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [voices, setVoices] = useState<{ bytes: number; count: number } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  // Phase 14 — full backup archive
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const [restoreEntries, setRestoreEntries] = useState<BackupEntry[] | null>(null);
  const [restoreMode, setRestoreMode] = useState<RestoreMode>('merge');

  const refresh = useCallback(() => {
    setProjects(listLocalProjects());
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      navigator.storage
        .estimate()
        .then((e) =>
          setUsage({ usage: e.usage ?? 0, quota: e.quota ?? 0 }),
        )
        .catch(() => setUsage(null));
    } else {
      setUsage(null);
    }
    void voiceStoreUsage().then(setVoices);
  }, []);

  useEffect(() => {
    if (!open) return;
    // defer one tick — storage APIs are async anyway and this keeps the
    // effect body free of direct setState calls
    const id = window.setTimeout(refresh, 0);
    return () => window.clearTimeout(id);
  }, [open, refresh]);

  const removeProject = (p: LocalProjectMeta) => {
    deleteLocalProject(p.id);
    toast.success(`"${p.name}" ডিলিট হয়েছে`);
    refresh();
  };

  // ---------- Phase 14 — ফুল ব্যাকআপ আর্কাইভ ----------

  /** one tap: every device project → one .json archive file */
  const downloadBackup = () => {
    const { json, count, bytes } = buildDeviceBackup();
    if (count === 0) {
      toast.info('ব্যাকআপ করার মতো কোনো প্রজেক্ট নেই — আগে প্রজেক্ট সেভ করুন।');
      return;
    }
    downloadBlob(
      new Blob([json], { type: 'application/json' }),
      backupFileName(),
    );
    toast.success(
      `ব্যাকআপ ডাউনলোড হয়েছে 💾 — ${bn(count)}টি প্রজেক্ট (${fmtBytes(bytes)}) একটি ফাইলে। ফাইলটি নিরাপদে রাখুন — নতুন ফোনেও ফেরানো যাবে।`,
    );
  };

  const onRestoreFilePicked = async (file: File) => {
    const raw = await file.text();
    const entries = parseBackup(raw);
    if (!entries) {
      toast.error(
        'এটি ঠাট্টা স্টুডিওর ব্যাকআপ ফাইল নয় — ব্যাকআপ ডাউনলোড করা .json ফাইল দিন।',
      );
      return;
    }
    setRestoreMode('merge');
    setRestoreEntries(entries);
  };

  const runRestore = () => {
    if (!restoreEntries) return;
    const { restored, skipped, failed } = restoreBackup(restoreEntries, restoreMode);
    setRestoreEntries(null);
    refresh();
    if (restored > 0) {
      toast.success(
        `ব্যাকআপ ফেরানো হয়েছে ✅ — ${bn(restored)}টি প্রজেক্ট যোগ হয়েছে${
          skipped > 0 ? `, ${bn(skipped)}টি আগেই ছিল (বাদ)` : ''
        }${failed > 0 ? `, ${bn(failed)}টি জায়গার কারণে বাদ` : ''}।`,
      );
    } else if (skipped > 0) {
      toast.info(
        `সব প্রজেক্ট আগেই এই ডিভাইসে আছে (${bn(skipped)}টি) — নতুন কিছু যোগ হয়নি।`,
      );
    } else {
      toast.error('ব্যাকআপ ফেরানো যায়নি — ডিভাইসে জায়গা নেই হতে পারে।');
    }
  };

  /** one tap: keep the 5 newest projects, delete the rest */
  const cleanupOld = () => {
    const victims = projects.slice(5);
    if (victims.length === 0) {
      toast.info('পরিষ্কার করার মতো পুরনো প্রজেক্ট নেই — সব ঠিক আছে!');
      return;
    }
    for (const p of victims) deleteLocalProject(p.id);
    toast.success(
      `${bn(victims.length)}টি পুরনো প্রজেক্ট মুছে ফেলা হয়েছে — সর্বশেষ ৫টি রাখা হয়েছে`,
    );
    refresh();
  };

  const wipeVoices = async () => {
    setBusy(true);
    const ok = await clearVoiceStore();
    setBusy(false);
    if (ok) {
      toast.success('ভয়েস ক্যাশ খালি — পরের ভয়েস আবার তৈরি হবে');
    } else {
      toast.error('ভয়েস ক্যাশ মোছা যায়নি');
    }
    refresh();
  };

  const projectsBytes = projects.reduce((s, p) => s + p.size, 0);
  const pct =
    usage && usage.quota > 0
      ? Math.min(100, Math.round((usage.usage / usage.quota) * 100))
      : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-orange-800">
            <Database className="h-5 w-5" aria-hidden /> অফলাইন স্টোরেজ
            ম্যানেজার
          </DialogTitle>
          <DialogDescription>
            এই ফোনে কী কত জায়গা নিচ্ছে দেখুন — দরকার হলে এক ট্যাপে পরিষ্কার
            করুন। অ্যাপ ইন্টারনেট ছাড়াই কাজ করে তাই ডিলিট করা প্রজেক্ট আর
            ফেরত আসবে না।
          </DialogDescription>
        </DialogHeader>

        {/* quota meter */}
        <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
          <div className="mb-2 flex items-center justify-between text-sm font-semibold text-amber-900">
            <span className="inline-flex items-center gap-1.5">
              <HardDrive className="h-4 w-4" aria-hidden /> ব্রাউজারের জায়গা
            </span>
            <span>
              {usage
                ? `${fmtBytes(usage.usage)} / ${
                    usage.quota > 0 ? fmtBytes(usage.quota) : '?'
                  }`
                : 'মাপা যায়নি'}
            </span>
          </div>
          {pct != null && (
            <>
              <Progress value={pct} className="h-2.5" aria-label={`ব্যবহৃত ${pct}%`} />
              <p className="mt-1.5 text-xs text-amber-700">
                {bn(pct)}% ব্যবহৃত — {pct > 80
                  ? 'জায়গা প্রায় ভরে গেছে, পরিষ্কার করুন!'
                  : 'এখনো নিরাপদ'}
              </p>
            </>
          )}
        </div>

        {/* ---------- Phase 14 — ফুল ব্যাকআপ আর্কাইভ ---------- */}
        <div className="space-y-3 rounded-xl border border-teal-200 bg-teal-50/50 p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-teal-900">
              🗄 ফুল ব্যাকআপ (সব প্রজেক্ট এক ফাইলে)
            </p>
            {projects.length > 0 && (
              <span className="text-xs font-medium text-teal-700">
                {bn(projects.length)}টি প্রজেক্ট
              </span>
            )}
          </div>
          <p className="text-xs text-teal-700">
            ফোন হারালে বা জায়গা শেষ হলেও কাজ বাঁচবে — সব প্রজেক্ট একটি .json
            ফাইলে ডাউনলোড করে রাখুন, যেকোনো ডিভাইসে ফেরত আনুন (অফলাইনেও চলে)।
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button
              size="sm"
              onClick={downloadBackup}
              className="bg-teal-700 text-white hover:bg-teal-800"
            >
              <FileDown className="mr-1.5 h-4 w-4" aria-hidden /> ব্যাকআপ নিন
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => restoreInputRef.current?.click()}
              className="border-teal-300 text-teal-800 hover:bg-teal-100"
            >
              <FileUp className="mr-1.5 h-4 w-4" aria-hidden /> ব্যাকআপ ফেরান
            </Button>
          </div>
          <input
            ref={restoreInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            aria-label="ব্যাকআপ ফাইল বাছুন"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void onRestoreFilePicked(f);
            }}
          />

          {/* restore preview + mode pick */}
          {restoreEntries && (
            <div className="space-y-3 rounded-lg border border-teal-300 bg-white p-3">
              <p className="text-sm font-semibold text-teal-900">
                ব্যাকআপে {bn(restoreEntries.length)}টি প্রজেক্ট পাওয়া গেছে
                <span className="block text-xs font-normal text-teal-700">
                  সর্বশেষ সম্পাদনা:{' '}
                  {fmtWhen(
                    Math.max(...restoreEntries.map((e) => e.updatedAt || 0)),
                  )}
                </span>
              </p>
              <RadioGroup
                value={restoreMode}
                onValueChange={(v) => setRestoreMode(v as RestoreMode)}
                className="gap-2"
              >
                <div className="flex items-start gap-2">
                  <RadioGroupItem value="merge" id="restore-merge" className="mt-0.5" />
                  <Label
                    htmlFor="restore-merge"
                    className="cursor-pointer text-sm font-medium text-teal-900"
                  >
                    মিলিয়ে ফেরান (নিরাপদ)
                    <span className="block text-xs font-normal text-teal-600">
                      আগে থেকে থাকা প্রজেক্ট কিছুই বদলাবে না — শুধু নতুনগুলো যোগ হবে
                    </span>
                  </Label>
                </div>
                <div className="flex items-start gap-2">
                  <RadioGroupItem value="replace" id="restore-replace" className="mt-0.5" />
                  <Label
                    htmlFor="restore-replace"
                    className="cursor-pointer text-sm font-medium text-teal-900"
                  >
                    সব মুছে ফেরান
                    <span className="block text-xs font-normal text-rose-600">
                      এই ডিভাইসের সব প্রজেক্ট মুছে ব্যাকআপেরটাই থাকবে — সাবধান!
                    </span>
                  </Label>
                </div>
              </RadioGroup>
              <div className="flex justify-end gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setRestoreEntries(null)}
                  className="text-teal-700"
                >
                  বাতিল
                </Button>
                <Button
                  size="sm"
                  onClick={runRestore}
                  className="bg-teal-700 text-white hover:bg-teal-800"
                >
                  ফেরান শুরু করুন
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* voice cache */}
        <div className="flex items-center justify-between rounded-xl border border-amber-200 p-3">
          <div className="flex items-center gap-2 text-sm">
            <Mic2 className="h-4 w-4 text-amber-700" aria-hidden />
            <div>
              <p className="font-semibold text-amber-900">ভয়েস ক্যাশ (অফলাইন কথা)</p>
              <p className="text-xs text-amber-700">
                {voices
                  ? `${bn(voices.count)} লাইন — ${fmtBytes(voices.bytes)}`
                  : 'মাপা হচ্ছে…'}
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={wipeVoices}
            disabled={busy || !voices || voices.count === 0}
            className="border-amber-300 text-amber-800 hover:bg-amber-100"
          >
            <Eraser className="mr-1 h-3.5 w-3.5" aria-hidden /> খালি করুন
          </Button>
        </div>

        {/* device projects */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-semibold text-amber-900">
              ডিভাইসে সেভ করা প্রজেক্ট ({bn(projects.length)}টি —{' '}
              {fmtBytes(projectsBytes)})
            </p>
            {projects.length > 5 && (
              <Button
                size="sm"
                variant="outline"
                onClick={cleanupOld}
                className="border-amber-300 text-amber-800 hover:bg-amber-100"
              >
                পুরনোগুলো মুছুন
              </Button>
            )}
          </div>
          {projects.length === 0 ? (
            <p className="rounded-lg border border-dashed border-amber-300 p-4 text-center text-sm text-amber-700">
              এখনো কোনো প্রজেক্ট ডিভাইসে সেভ করা হয়নি — "সেভ" বাটন দিয়ে শুরু
              করুন।
            </p>
          ) : (
            <ul className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
              {projects.map((p) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-amber-200 p-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-amber-900">
                      {p.name}
                    </p>
                    <p className="text-xs text-amber-700">
                      {fmtBytes(p.size)} • {fmtWhen(p.updatedAt)}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`${p.name} ডিলিট করুন`}
                    onClick={() => removeProject(p)}
                    className="shrink-0 text-red-600 hover:bg-red-50 hover:text-red-700"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
