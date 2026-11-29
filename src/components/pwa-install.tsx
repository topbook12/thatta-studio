'use client';

import { useEffect, useState } from 'react';
import { Download, HelpCircle, MonitorSmartphone, Share2, XCircle } from 'lucide-react';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { toast } from '@/hooks/use-toast';

/**
 * v1.0 install prompt polish (Phase 10):
 * - captures `beforeinstallprompt` so Android/desktop Chrome users get a
 *   one-tap "অ্যাপ ইনস্টল করুন" button in the header (Chrome no longer
 *   auto-prompts);
 * - iOS Safari has no programmatic install → falls back to a Bangla
 *   step-by-step "Add to Home Screen" guide dialog;
 * - hides itself once the app is running as an installed PWA
 *   (`display-mode: standalone`) or after a successful install.
 * Renders nothing until an install is actually offerable.
 */

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function detectStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function PwaInstall() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [hidden, setHidden] = useState(true);
  const [guideOpen, setGuideOpen] = useState(false);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
      setHidden(false);
    };
    const onInstalled = () => {
      setDeferred(null);
      setHidden(true);
      toast({
        title: 'অ্যাপ ইনস্টল হয়ে গেছে 🎉',
        description: 'হোম স্ক্রিন থেকে ঠাট্টা স্টুডিও খুলুন — অফলাইনেও চলবে!',
      });
    };

    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);

    // defer detection off the effect body (lint: set-state-in-effect)
    const timer = window.setTimeout(() => {
      // already installed? → never show the button
      if (detectStandalone()) {
        setHidden(true);
        return;
      }
      // iOS Safari never fires beforeinstallprompt → offer the guide flow
      const ua = window.navigator.userAgent;
      const isIos =
        /iphone|ipad|ipod/i.test(ua) ||
        (/macintosh/i.test(ua) && 'ontouchend' in document);
      setIos(isIos);
    }, 0);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const onInstallClick = async () => {
    if (deferred) {
      try {
        await deferred.prompt();
        const { outcome } = await deferred.userChoice;
        if (outcome === 'accepted') {
          toast({
            title: 'ইনস্টল শুরু হয়েছে ⬇️',
            description: 'হোম স্ক্রিনে ঠাট্টা স্টুডিওর আইকন দেখতে পাবেন।',
          });
        }
        setDeferred(null);
        setHidden(true);
      } catch {
        // prompt cancelled by browser → stay visible quietly
      }
      return;
    }
    // no programmatic prompt (iOS / unsupported browser) → guide dialog
    setGuideOpen(true);
  };

  if (hidden) return null;

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={onInstallClick}
        className="gap-1.5 rounded-full border-amber-300 bg-white/70 px-3 text-xs font-semibold text-orange-800 hover:bg-amber-100"
        aria-label="ঠাট্টা স্টুডিও অ্যাপ ইনস্টল করুন"
      >
        <Download className="h-3.5 w-3.5 text-amber-600" aria-hidden />
        <span>অ্যাপ ইনস্টল</span>
      </Button>

      <Dialog open={guideOpen} onOpenChange={setGuideOpen}>
        <DialogContent className="max-w-md rounded-2xl border-amber-200">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-orange-900">
              <MonitorSmartphone className="h-5 w-5 text-amber-600" aria-hidden />
              অ্যাপ হিসেবে ইনস্টল করুন
            </DialogTitle>
            <DialogDescription>
              ঠাট্টা স্টুডিওকে হোম স্ক্রিনে আইকন বানিয়ে ফেলুন — তাহলে ফোনের অ্যাপের মতোই এক ট্যাপে
              খুলবে, ইন্টারনেট ছাড়াও চলবে।
            </DialogDescription>
          </DialogHeader>

          {ios ? (
            <ol className="space-y-3 text-sm text-foreground/90">
              <li className="flex items-start gap-3">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-amber-100 text-xs font-bold text-amber-700">
                  ১
                </span>
                <span className="flex items-center gap-1.5">
                  সাফারি ব্রাউজারের নিচে <Share2 className="inline size-4 text-orange-600" aria-hidden />{' '}
                  <strong>Share</strong> বাটনে চাপ দিন।
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-amber-100 text-xs font-bold text-amber-700">
                  ২
                </span>
                <span>
                  লিস্টে খুঁজুন <strong>“Add to Home Screen”</strong> (হোম স্ক্রিনে যোগ করুন)।
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-amber-100 text-xs font-bold text-amber-700">
                  ৩
                </span>
                <span>
                  <strong>Add</strong> চাপলেই হোম স্ক্রিনে ঠাট্টা স্টুডিওর আইকন চলে আসবে! 🎉
                </span>
              </li>
            </ol>
          ) : (
            <ol className="space-y-3 text-sm text-foreground/90">
              <li className="flex items-start gap-3">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-amber-100 text-xs font-bold text-amber-700">
                  ১
                </span>
                <span>ব্রাউজারের ডান-উপরের (Android-এ উপরের ডান) ⋮ মেনু খুলুন।</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-amber-100 text-xs font-bold text-amber-700">
                  ২
                </span>
                <span>
                  খুঁজুন <strong>“Install app”</strong> বা <strong>“Add to Home screen”</strong>।
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-amber-100 text-xs font-bold text-amber-700">
                  ৩
                </span>
                <span>ইনস্টল চাপলেই হোম স্ক্রিনে অ্যাপ আইকন তৈরি হবে! 🎉</span>
              </li>
            </ol>
          )}

          <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            <HelpCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
            ইনস্টল করা অ্যাপ পুরোপুরি অফলাইনে চলে — প্রজেক্ট, ভয়েস আর মিউজিক সব ডিভাইসেই সেভ থাকে।
          </p>
          <Button
            variant="outline"
            onClick={() => setGuideOpen(false)}
            className="w-full gap-1.5"
          >
            <XCircle className="size-4" aria-hidden />
            বুঝেছি, বন্ধ করুন
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default PwaInstall;
