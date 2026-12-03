"use client";

// ============================================================
// ঠাট্টা স্টুডিও — Phase 13 (v1.3): AI পাবলিশ সহকারী ডায়ালগ
//
// One-click YouTube upload kit from the current episode:
//  • ৩টি ক্লিক-বান্ধব টাইটেল (pick one → copy)
//  • রেডি ডেসক্রিপশন + হ্যাশট্যাগ (editable → copy)
//  • ৮–১২টি সার্চ ট্যাগ (copy comma-joined for the tags box)
//
// Input: project title + every spoken dialogue line of the episode
// (speaker-prefixed). Offline: parent hides the button entirely —
// core studio never depends on AI (Phase 9 degradation rule).
// ============================================================

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { aiPost } from "@/lib/ai-client";
import { useStudio } from "@/lib/store";
import { cn } from "@/lib/utils";
import { BadgeCheck, Copy, Loader2, Megaphone, RefreshCw, Sparkles } from "lucide-react";

interface Meta {
  titles: string[];
  description: string;
  tags: string[];
}

export default function PublishAssistant({
  open,
  onOpenChange,
  projectName,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** current project title (local studio state) — the metadata hook */
  projectName: string;
}) {
  const scenes = useStudio((s) => s.scenes);
  const designs = useStudio((s) => s.designs);

  const [meta, setMeta] = useState<Meta | null>(null);
  const [loading, setLoading] = useState(false);
  const [pickedTitle, setPickedTitle] = useState<number | null>(null);
  const [descDraft, setDescDraft] = useState("");
  const [tagsDraft, setTagsDraft] = useState<string[]>([]);

  const designName = useMemo(
    () => (id: string) => designs.find((d) => d.id === id)?.name ?? "কণ্ঠ",
    [designs],
  );

  /** all spoken dialogue lines of the episode, speaker-prefixed */
  const scriptLines = useMemo(() => {
    const lines: string[] = [];
    for (const es of scenes) {
      if (es.name) lines.push(`[দৃশ্য: ${es.name}]`);
      for (const b of es.scene.beats) {
        if (!b.text.trim()) continue;
        const who = designName(b.actorUid);
        lines.push(`${who}: ${b.text.trim()}`);
      }
    }
    return lines.slice(0, 40);
  }, [scenes, designName]);

  const generate = async () => {
    setLoading(true);
    try {
      const out = await aiPost<Meta>("/api/ai/video-metadata", {
        title: projectName || undefined,
        scriptLines,
      });
      setMeta(out);
      setPickedTitle(0);
      setDescDraft(out.description);
      setTagsDraft(out.tags);
      toast({ title: "পাবলিশ কিট তৈরি ✨", description: "টাইটেল, ডেসক্রিপশন ও ট্যাগ কপি করে নিন।" });
    } catch (e) {
      toast({
        title: "তৈরি করা যায়নি",
        description: e instanceof Error ? e.message : "একটু পরে চেষ্টা করুন",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: `${what} কপি হয়েছে 📋` });
    } catch {
      toast({ title: "কপি করা যায়নি", description: "টেক্সট সিলেক্ট করে ম্যানুয়ালি কপি করুন।", variant: "destructive" });
    }
  };

  const pickedTitleText =
    meta && pickedTitle !== null ? meta.titles[pickedTitle] ?? meta.titles[0] : "";
  const tagsJoined = tagsDraft.join(",");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[86vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-orange-800">
            <Megaphone className="h-5 w-5" aria-hidden /> AI পাবলিশ সহকারী
          </DialogTitle>
          <DialogDescription>
            এপিসোডের সংলাপ থেকে ইউটিউব টাইটেল, ডেসক্রিপশন ও ট্যাগ — এক ক্লিকে তৈরি, কপি করে আপলোড পাতায় বসিয়ে দিন।
          </DialogDescription>
        </DialogHeader>

        {!meta ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-xs text-amber-800">
              <p className="font-semibold">পাবলিশ কিটে যা যা থাকবে:</p>
              <ul className="mt-1.5 list-inside list-disc space-y-1 text-amber-700">
                <li>৩টি ক্লিক-বান্ধব ইউটিউব টাইটেল</li>
                <li>হ্যাশট্যাগসহ রেডি ডেসক্রিপশন (নিজে এডিটও করা যাবে)</li>
                <li>সার্চ ট্যাগ — কমা-জোড়া কপি, ট্যাগ বক্সে সরাসরি পেস্ট</li>
              </ul>
              <p className="mt-2 text-amber-600">
                ভিত্তি: {projectName ? `"${projectName}"` : "প্রজেক্টের বর্তমান সংলাপ"} •{" "}
                {scriptLines.length}টি লাইন পাঠানো হবে
              </p>
            </div>
            <Button
              onClick={() => void generate()}
              disabled={loading || (scriptLines.length === 0 && !projectName)}
              className="w-full bg-orange-600 text-white hover:bg-orange-700"
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> তৈরি হচ্ছে...
                </>
              ) : (
                <>
                  <Sparkles className="mr-2 h-4 w-4" aria-hidden /> পাবলিশ কিট তৈরি করুন
                </>
              )}
            </Button>
            {scriptLines.length === 0 && !projectName && (
              <p className="text-center text-xs text-amber-700">
                আগে সংলাপ যোগ করুন বা প্রজেক্টের নাম দিন — তারপর আবার চেষ্টা করুন।
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {/* ---- titles ---- */}
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-amber-900">১. টাইটেল বাছুন (৩টি অপশন)</p>
              {meta.titles.map((t, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setPickedTitle(i)}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors",
                    pickedTitle === i
                      ? "border-orange-600 bg-orange-50 font-semibold text-orange-900"
                      : "border-amber-200 bg-white text-amber-900 hover:bg-amber-50",
                  )}
                  aria-pressed={pickedTitle === i}
                >
                  <span className="min-w-0 flex-1">{t}</span>
                  {pickedTitle === i && (
                    <BadgeCheck className="h-4 w-4 shrink-0 text-orange-600" aria-hidden />
                  )}
                </button>
              ))}
              <Button
                variant="outline"
                size="sm"
                className="w-full border-emerald-300 text-emerald-800 hover:bg-emerald-50"
                onClick={() => void copy(pickedTitleText, "টাইটেল")}
                disabled={!pickedTitleText}
              >
                <Copy className="mr-2 h-3.5 w-3.5" aria-hidden /> টাইটেল কপি করুন
              </Button>
            </div>

            {/* ---- description ---- */}
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-amber-900">
                ২. ডেসক্রিপশন (এডিট করা যাবে)
              </p>
              <Textarea
                value={descDraft}
                onChange={(e) => setDescDraft(e.target.value)}
                rows={6}
                className="border-amber-300 text-sm"
                aria-label="ইউটিউব ডেসক্রিপশন"
              />
              <Button
                variant="outline"
                size="sm"
                className="w-full border-emerald-300 text-emerald-800 hover:bg-emerald-50"
                onClick={() => void copy(descDraft, "ডেসক্রিপশন")}
              >
                <Copy className="mr-2 h-3.5 w-3.5" aria-hidden /> ডেসক্রিপশন কপি করুন
              </Button>
            </div>

            {/* ---- tags ---- */}
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-amber-900">
                ৩. সার্চ ট্যাগ ({tagsDraft.length}টি)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {tagsDraft.map((t, i) => (
                  <span
                    key={`${t}-${i}`}
                    className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs text-amber-900"
                  >
                    {t}
                    <button
                      type="button"
                      onClick={() => setTagsDraft((arr) => arr.filter((_, j) => j !== i))}
                      className="text-amber-500 hover:text-rose-600"
                      aria-label={`${t} ট্যাগ বাদ দিন`}
                    >
                      ×
                    </button>
                  </span>
                ))}
                {tagsDraft.length === 0 && (
                  <p className="text-xs text-amber-600">সব ট্যাগ বাদ দেওয়া হয়েছে।</p>
                )}
              </div>
              <Button
                variant="outline"
                size="sm"
                className="w-full border-emerald-300 text-emerald-800 hover:bg-emerald-50"
                onClick={() => void copy(tagsJoined, "ট্যাগ")}
                disabled={tagsDraft.length === 0}
              >
                <Copy className="mr-2 h-3.5 w-3.5" aria-hidden /> ট্যাগ কপি (কমা-জোড়া)
              </Button>
            </div>

            <Button
              variant="outline"
              onClick={() => void generate()}
              disabled={loading}
              className="w-full border-orange-300 text-orange-800 hover:bg-orange-50"
            >
              <RefreshCw
                className={cn("mr-2 h-4 w-4", loading && "animate-spin")}
                aria-hidden
              />
              {loading ? "তৈরি হচ্ছে..." : "নতুন করে তৈরি করুন"}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
