'use client';

import { useEffect, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  BookOpen,
  Camera,
  CheckCircle2,
  Clapperboard,
  Download,
  GraduationCap,
  Image as ImageIcon,
  Layers,
  Lightbulb,
  Mic,
  Music,
  Palette,
  ScrollText,
  Sparkles,
  TreePine,
  Wand2,
} from 'lucide-react';

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';

const STORAGE_KEY = 'thatta-course-progress';

/** ইংরেজি সংখ্যা → বাংলা সংখ্যা */
function toBangla(value: number | string): string {
  return String(value).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
}

type LessonAccent = {
  badge: string;
  iconText: string;
  step: string;
  tip: string;
  tipTitle: string;
};

type Lesson = {
  id: string;
  number: number;
  emoji: string;
  icon: LucideIcon;
  tag: string;
  title: string;
  intro: string;
  steps: string[];
  tips: string[];
  accent: LessonAccent;
};

type Course = {
  id: string;
  label: string;
  sub: string;
  lessons: Lesson[];
};

const BASIC_LESSONS: Lesson[] = [
  {
    id: 'lesson-1',
    number: 1,
    emoji: '📝',
    icon: BookOpen,
    tag: 'গল্প',
    title: 'পাঠ ১: মজার গল্প লেখা',
    intro:
      'প্রতিটা ভাইরাল কার্টুনের শুরু হয় একটা মজার গল্প দিয়ে। ১–৩ মিনিটের কার্টুনের জন্য ছোট কিন্তু দারুণ একটা গল্প লিখুন — পরিচয়, ঝামেলা আর মজার মোড় — এই তিনটা জিনিস থাকলেই দর্শক শেষ পর্যন্ত দেখবে।',
    steps: [
      'একটা খাতায় বা মোবাইলের নোটে গল্পের পরিচয় (setup) লিখুন — কে, কোথায়, কী করছে? মাত্র ১–২ লাইনে শেষ করুন।',
      'তারপর ঝামেলা (conflict) লিখুন — গোপাল কী বিপদে পড়ল, বা পাড়ায় কী অদ্ভুত ঘটনা ঘটল?',
      'শেষে মজার মোড় (punchline) লিখুন — যেটা শুনে দর্শক হেসে গড়গড় করবে।',
      'সব ডায়ালগ ছোট রাখুন — এক লাইনের বেশি কথা কোনো ক্যারেক্টার বলবে না।',
      'মনে রাখুন: ৩-টি দৃশ্য = একটি ভাইরাল কার্টুন। বেশি দৃশ্য না, মজার দৃশ্য দরকার।',
    ],
    tips: [
      'বাস্তব জীবনের ঘটনা থেকে গল্প নিন — বাজার, বাস, বিয়েবাড়ির মজার ঘটনা সবাই চিনবে, তাই বেশি শেয়ার হয়।',
      'নিজের গ্রাম/পাড়ার চরিত্র ব্যবহার করুন — তাহলে দর্শক কমেন্টে লিখবে “আরে, এ তো আমাদের পাড়ার ওস্তাদ!”, আর এনগেজমেন্ট বাড়বে।',
    ],
    accent: {
      badge: 'bg-amber-100 text-amber-800 border-amber-300',
      iconText: 'text-amber-600',
      step: 'bg-amber-100 text-amber-700',
      tip: 'border-amber-200 bg-amber-50',
      tipTitle: 'text-amber-700',
    },
  },
  {
    id: 'lesson-2',
    number: 2,
    emoji: '🧑‍🎨',
    icon: Palette,
    tag: 'ডিজাইন',
    title: 'পাঠ ২: ক্যারেক্টার ডিজাইন',
    intro:
      'কমেডি কার্টুনের প্রাণ হলো ক্যারেক্টার। এই প্ল্যাটফর্মের “ক্যারেক্টার তৈরি” ট্যাবে গিয়ে মিনিটেই আপনার নিজের গোপাল-ভাঁড় স্টাইলের চরিত্র বানিয়ে ফেলুন।',
    steps: [
      'উপরের মেনু থেকে “ক্যারেক্টার তৈরি” ট্যাবে যান।',
      'স্কিন রঙ, চুলের স্টাইল আর পোশাক বাছুন — পাঞ্জাবি, লুঙ্গি বা শাড়ি স্টাইল দিলেই আসল দেশি মেজাজ চলে আসবে।',
      'চশমা, দাড়ি বা টুপি যোগ করে চরিত্রকে আলাদা চেহারা দিন।',
      'গল্পের প্রতিটি চরিত্রের জন্য একেকটা আলাদা ক্যারেক্টার বানান — দেখতেও আলাদা হবে, ভয়েসও আলাদা দিন।',
      'ভয়েস সেটিং ঠিক করে “সেভ” করুন — পরে স্টুডিওতে এই ক্যারেক্টারগুলো সরাসরি ব্যবহার করা যাবে।',
    ],
    tips: [
      'বড় মাথা + ছোট শরীর = কমেডি স্টাইল। বিখ্যাত সব কার্টুন চরিত্রই এই ফর্মুলায় বানানো!',
      'নায়ক আর ভাঁড়ের চেহারা যত আলাদা হবে, দর্শক তত সহজে চিনবে — রঙ আর পোশাক দিয়ে পার্থক্য আনুন।',
    ],
    accent: {
      badge: 'bg-rose-100 text-rose-800 border-rose-300',
      iconText: 'text-rose-600',
      step: 'bg-rose-100 text-rose-700',
      tip: 'border-rose-200 bg-rose-50',
      tipTitle: 'text-rose-700',
    },
  },
  {
    id: 'lesson-3',
    number: 3,
    emoji: '🏞️',
    icon: ImageIcon,
    tag: 'সিন',
    title: 'পাঠ ৩: সিন সাজানো',
    intro:
      'এবার গল্পের প্রথম দৃশ্য সাজান। “স্টুডিও” ট্যাবে গিয়ে ব্যাকগ্রাউন্ড আর ক্যারেক্টার বসিয়ে দিন — যেন দর্শক সাথে সাথে বুঝতে পারে গল্পটা কোথায় হচ্ছে।',
    steps: [
      'উপরের মেনু থেকে “স্টুডিও” ট্যাবে যান।',
      'ব্যাকগ্রাউন্ড সিলেক্ট করুন — গ্রাম, বাজার, মাঠ বা ঘর — গল্প অনুযায়ী জায়গা বাছুন।',
      'সিনে আপনার সেভ করা ক্যারেক্টার বসান।',
      'X পজিশন ও সাইজ ঠিক করুন — যে ক্যারেক্টার কথা বলবে, তাকে সামনে-মাঝখানে বড় করে রাখুন।',
      'Flip বাটন দিয়ে মুখ ঘুরান — যেন দুই ক্যারেক্টার একে অপরের দিকে মুখ করে দাঁড়িয়ে কথা বলে।',
    ],
    tips: [
      'এক সিনে ২–৩টার বেশি ক্যারেক্টার রাখবেন না — মোবাইল স্ক্রিনে সবাইকে চেনা কঠিন হয়ে যায়।',
      'প্রতিটা দৃশ্যের শুরুতে জায়গা বদলালে ব্যাকগ্রাউন্ডও বদলান, নাহলে গল্প একঘেয়ে লাগবে।',
    ],
    accent: {
      badge: 'bg-orange-100 text-orange-800 border-orange-300',
      iconText: 'text-orange-600',
      step: 'bg-orange-100 text-orange-700',
      tip: 'border-orange-200 bg-orange-50',
      tipTitle: 'text-orange-700',
    },
  },
  {
    id: 'lesson-4',
    number: 4,
    emoji: '🎬',
    icon: Clapperboard,
    tag: 'অ্যাকশন',
    title: 'পাঠ ৪: দৃশ্য (বিট) বানানো ও অ্যাকশন',
    intro:
      'বিট মানে গল্পের এক-একটা ছোট অংশ — প্রতিটা বিটে থাকে একটা অ্যাকশন আর একটা ডায়ালগ। গোটা কার্টুন = অনেকগুলো বিট পরপর সাজানো।',
    steps: [
      'স্টুডিওতে “বিট/দৃশ্য যোগ” বাটনে চাপ দিয়ে নতুন বিট যোগ করুন।',
      'কোন ক্যারেক্টর কী অ্যাকশন করবে সিলেক্ট করুন — কথা বলা, হাঁটা, হাসা, রাগ করা, কান্না ইত্যাদি।',
      'ডায়ালগ বক্সে ক্যারেক্টরের কথা লিখুন — ছোট ছোট বাক্যে, যেন পড়তে সহজ হয়।',
      'সময় (duration) সেট করুন — ডায়ালগ পড়ার মতো সময় দিন, সাধারণত ২–৪ সেকেন্ড যথেষ্ট।',
      'দুই ক্যারেক্টরের মধ্যে মজার পালা-বাদান লিখুন — একজন মূর্খ-ভাঁড়, আরেকজন রাগী-হাসাহাসি, এই জুটিতেই হাসি আসে।',
    ],
    tips: [
      'প্রতি বিটে ১-২ লাইনের বেশি ডায়ালগ না! লম্বা ডায়ালগে দর্শক বিরক্ত হয়ে ভিডিও ছেড়ে চলে যায়।',
      'শুরুর ৫ সেকেন্ডেই কৌতূহল তৈরি করুন — প্রথম বিটেই ঝামেলার ইঙ্গিত দিন।',
    ],
    accent: {
      badge: 'bg-teal-100 text-teal-800 border-teal-300',
      iconText: 'text-teal-600',
      step: 'bg-teal-100 text-teal-700',
      tip: 'border-teal-200 bg-teal-50',
      tipTitle: 'text-teal-700',
    },
  },
  {
    id: 'lesson-5',
    number: 5,
    emoji: '🎙️',
    icon: Mic,
    tag: 'ভয়েস',
    title: 'পাঠ ৫: ভয়েস ও সাউন্ড',
    intro:
      'কার্টুনে ভয়েস না থাকলে অর্ধেক মজা নেই। প্রতিটি ক্যারেক্টরের আলাদা কণ্ঠ দিলেই কার্টুন জীবন্ত হয়ে ওঠে।',
    steps: [
      'প্রতিটা বিটের পাশে “ভয়েস জেনারেট” বাটনে চাপুন — লেখা ডায়ালগ কথা হয়ে যাবে।',
      'ভয়েস আগে থেকে সেট করা না থাকলে “ক্যারেক্টার তৈরি” ট্যাবে গিয়ে ক্যারেক্টরের ভয়েস সেট করুন।',
      'গোটা কার্টুনের সব বিটের ভয়েস একসাথে বানাতে “সব ভয়েস জেনারেট” বাটন ব্যবহার করুন।',
      'ভয়েস শুনে মিলিয়ে নিন — রাগী চরিত্রের কণ্ঠ ভারী, ভাঁড়ের কণ্ঠ হালকা-চিকন রাখলে মজা দ্বিগুণ হয়।',
      'ভয়েস ঠিক না লাগলে ডায়ালগের বানান একটু বদলে আবার জেনারেট করুন — উচ্চারণ বদলায়।',
    ],
    tips: [
      'এক ক্যারেক্টরের ভয়েস সব বিটে একই রাখুন — ভয়েস বদলালে দর্শক গুলিয়ে ফেলে।',
      'পালা-বাদানের সময় দুই ভয়েসের ধরন যত আলাদা, হাসি তত বেশি আসবে।',
    ],
    accent: {
      badge: 'bg-purple-100 text-purple-800 border-purple-300',
      iconText: 'text-purple-600',
      step: 'bg-purple-100 text-purple-700',
      tip: 'border-purple-200 bg-purple-50',
      tipTitle: 'text-purple-700',
    },
  },
  {
    id: 'lesson-6',
    number: 6,
    emoji: '📤',
    icon: Download,
    tag: 'এক্সপোর্ট',
    title: 'পাঠ ৬: ভিডিও এক্সপোর্ট ও ইউটিউব',
    intro:
      'সব বিট, অ্যাকশন আর ভয়েস ঠিক হয়ে গেল? এবার আপনার কার্টুনকে ভিডিও ফাইল বানিয়ে দুনিয়াকে দেখান!',
    steps: [
      '▶ প্লে বাটন দিয়ে পুরো কার্টুনটা শুরু থেকে শেষ দেখুন — ডায়ালগ, সময়, পজিশন সব ঠিক আছে কি না মিলিয়ে নিন।',
      '“ভিডিও এক্সপোর্ট” বাটনে চাপুন — ভিডিও ফাইল তৈরি হয়ে ডাউনলোড হয়ে যাবে।',
      'ভিডিওটা ইউটিউব বা ফেসবুকে আপলোড করুন।',
      'টাইটেল দিন মজার আর সার্চ-বান্ধব — যেমন: “গোপাল ভাঁড় বাজারে হাড়ি খেল!” ইউনিক টাইটেল = বেশি ভিউ।',
      'নিয়মিত আপলোড করুন — প্রতি সপ্তাহে অন্তত ২–৩টা কার্টুন; নিয়মিত আপলোড = সাবস্ক্রাইবার বাড়ে।',
    ],
    tips: [
      'থাম্বনেইলে ক্যারেক্টরের সবচেয়ে মজার এক্সপ্রেশন রাখুন — ভালো থাম্বনেইল মানেই ডাবল ক্লিক!',
      'কমেন্টের রিপ্লাই দিন — যত বেশি কথা-বাতা, তত দ্রুত চ্যানেল বাড়ে।',
    ],
    accent: {
      badge: 'bg-emerald-100 text-emerald-800 border-emerald-300',
      iconText: 'text-emerald-600',
      step: 'bg-emerald-100 text-emerald-700',
      tip: 'border-emerald-200 bg-emerald-50',
      tipTitle: 'text-emerald-700',
    },
  },
];

const INTERMEDIATE_LESSONS: Lesson[] = [
  {
    id: 'lesson-7',
    number: 7,
    emoji: '🎞️',
    icon: Layers,
    tag: 'এপিসোড',
    title: 'পাঠ ৭: মাল্টি-সিন এপিসোড বানানো',
    intro:
      'এক দৃশ্যে পুরো গল্প না, প্রো ক্রিয়েটররা এপিসোড বানায়! সিন স্ট্রিপ দিয়ে একাধিক দৃশ্য যোগ করুন, দৃশ্যের মাঝে ট্রানজিশন দিন, আর পুরো এপিসোড এক ক্লিকে এক্সপোর্ট করুন।',
    steps: [
      'স্টেজের উপরের সিন স্ট্রিপ খুঁজুন — “+ সিন” বাটনে চাপ দিয়ে নতুন দৃশ্য যোগ করুন।',
      'প্রতিটা সিনের নাম দিন (যেমন: “বাজারে দুপুর”, “রাতের ভয়”) — বড় গল্প সাজানো সহজ হবে।',
      'সিন ডুপ্লিকেট করে সেটিং বদলান — একই দৃশ্যের “আগে/পরে” দেখাতে এটা দারুণ কাজে লাগে।',
      'সিন সিলেক্ট করে ট্রানজিশন বাছুন — কাট (হঠাৎ বদল), ফেড (কালো হয়ে আসা), বা কার্টুন সার্কেল-ওয়াইপ।',
      '“সম্পূর্ণ এপিসোড” টগল চালু করে প্লে করুন — সব সিন পরপর চলবে, এক্সপোর্টেও পুরোটা আসবে।',
    ],
    tips: [
      'টাইমিং নিয়ম: এক সিন ১৫–৩০ সেকেন্ডের বেশি না রাখলে দর্শক বিরক্ত হয় না।',
      'গল্পের মোড়ের (punchline) আগের সিনে ফেড ট্রানজিশন দিলে হাসির আগে ছোট্ট “বিরতি” তৈরি হয় — কমেডির পুরনো রহস্য!',
    ],
    accent: {
      badge: 'bg-violet-100 text-violet-800 border-violet-300',
      iconText: 'text-violet-600',
      step: 'bg-violet-100 text-violet-700',
      tip: 'border-violet-200 bg-violet-50',
      tipTitle: 'text-violet-700',
    },
  },
  {
    id: 'lesson-8',
    number: 8,
    emoji: '📜',
    icon: ScrollText,
    tag: 'স্ক্রিপ্ট',
    title: 'পাঠ ৮: স্ক্রিপ্ট পেস্ট ম্যাজিক',
    intro:
      'আর হাতে হাতে বিট বানাতে যাবেন না! গল্পের স্ক্রিপ্ট একবার পেস্ট করুন — ঠাট্টা স্টুডিও নিজেই বিট ভেঙে সাজিয়ে ফেলবে, কে কী বলবে সেটাও ম্যাপ করবে।',
    steps: [
      'স্টুডিও টুলবারে “স্ক্রিপ্ট ইমপোর্ট” খুলুন।',
      'এই ফরম্যাটে স্ক্রিপ্ট লিখুন: `নাম (হাসতে হাসতে): সংলাপ` — ব্র্যাকেটে মুড লিখলে অ্যাকশন নিজে থেকে বসে।',
      'নতুন দৃশ্য চান? খালি লাইনে `--- দৃশ্যের নাম ---` লিখুন — পার্সার সেখানে সিন ভেঙে দেবে।',
      'প্রিভিউতে কোন “বক্তা” কোন ক্যারেক্টার হবে ম্যাপ করুন — একবার ম্যাপ করলে পরেরবার নিজে থেকেই চিনবে।',
      'এক ক্লিকে “বিট বানান” — স্ক্রিপ্টের লাইন অনুযায়ী পুরো দৃশ্য গুঁড়িয়ে সাজানো রেডি!',
    ],
    tips: [
      'মুড হিন্ট দিন স্ক্রিপ্টে — (রেগে), (হাসতে হাসতে), (কেঁদে) — প্রতিটার জন্য ম্যাচিং ফেসিয়াল অ্যাকশন অটো বসে।',
      'স্ক্রিপ্ট লিখতে গিয়ে আটকালে টুলবারের “AI সহকারী” বাটন চাপুন — গল্প লিখে স্ক্রিপ্ট ড্রাফট পাঠিয়ে দেবে!',
    ],
    accent: {
      badge: 'bg-fuchsia-100 text-fuchsia-800 border-fuchsia-300',
      iconText: 'text-fuchsia-600',
      step: 'bg-fuchsia-100 text-fuchsia-700',
      tip: 'border-fuchsia-200 bg-fuchsia-50',
      tipTitle: 'text-fuchsia-700',
    },
  },
  {
    id: 'lesson-9',
    number: 9,
    emoji: '🎥',
    icon: Camera,
    tag: 'ক্যামেরা',
    title: 'পাঠ ৯: সিনেম্যাটিক ক্যামেরা ক্র্যাফট',
    intro:
      'সাধারণ ভিডিও আর সিনেমার পার্থক্য? ক্যামেরা! শট টাইপ, প্যান, জুম আর ক্যামেরা শেক ব্যবহার শিখলে আপনার কার্টুন দেখতে লাগবে আসল টিভি সিরিয়ালের মতো।',
    steps: [
      'বিট এডিটরে “ক্যামেরা” সেকশন খুঁজুন — প্রতি বিটের শুরু আর শেষে আলাদা ক্যামেরা ফ্রেমিং দেওয়া যায়।',
      'শট টাইপ বাছুন — ওয়াইড শটে সারা দৃশ্য, ক্লোজআপে ক্যারেক্টারের মুখ — সংলাপের সময় ক্লোজআপই ভালো।',
      'জুম দিয়ে নাটক তৈরি করুন — ওয়াইড থেকে আস্তে আস্তে ক্লোজ করুন ঝামেলার মুহূর্তে।',
      'প্যান দিয়ে ক্যামেরা সরান — হাঁটার দৃশ্যে ক্যারেক্টারকে ফলো করতে প্যান হলো প্রোদের টুল।',
      'থাপ্পড় বা ধাক্কার দৃশ্যে “ক্যামেরা শেক” দিন — এক ঝটকায় দৃশ্য দশগুণ জীবন্ত!',
    ],
    tips: [
      'শট বাছাই নিয়ম: এক বিটে এক ক্যামেরা মুভ — প্রতি বিটে জুম+প্যান+শেক সব দিলে দর্শক চক্কর খাবে!',
      'নিয়ম মনে রাখুন: প্রতিষ্ঠা (establish) দেখাও ওয়াইডে, আবেগ দেখাও ক্লোজে, অ্যাকশন দেখাও মিডে — এটাই সিনেম্যাটিক ভাষা।',
    ],
    accent: {
      badge: 'bg-stone-100 text-stone-800 border-stone-300',
      iconText: 'text-stone-600',
      step: 'bg-stone-200 text-stone-800',
      tip: 'border-stone-300 bg-stone-100',
      tipTitle: 'text-stone-700',
    },
  },
  {
    id: 'lesson-10',
    number: 10,
    emoji: '🌍',
    icon: TreePine,
    tag: 'জগৎ',
    title: 'পাঠ ১০: জগৎ সাজানো — সময়, আবহাওয়া, ডেকোর',
    intro:
      'একই বাজারের দৃশ্য দুপুরে হলক, সন্ধ্যায় রোমাঞ্চকর, রাতে ভীতিকর! ব্যাকগ্রাউন্ড এডিটর দিয়ে সময়, আবহাওয়া আর রঙের মুড বদলান, ডেকোর দিয়ে জগৎ নিজের মতো গড়ুন।',
    steps: [
      '“ব্যাকগ্রাউন্ড এডিটর” খুলুন — সময়ের স্লাইডার ঘুরিয়ে দেখুন: ভোর → দুপুর → সন্ধ্যা → রাত।',
      'আবহাওয়া বাছুন — বৃষ্টিতে দৃশ্য আর্দ্র-মনভোলানো, কুয়াশায় রহস্যময়, পরিষ্কার আকাশে হাসিখুশি।',
      'রঙের মুড (color mood) বদলান — কমেডিতে উষ্ণ রঙ, ভয়ের দৃশ্যে ঠান্ডা রঙ সবচেয়ে ভালো লাগে।',
      'ডেকোর লেয়ার থেকে গাছ, রিকশা, দোকান টেনে এনে বসান — আর চাইলে নিজের মতো জায়গায় রাখুন।',
      'সিন বদলানোর সময় এনভায়রনমেন্টও বদলান — সকালের গ্রাম থেকে রাতের সিনেমা হল — দর্শক গল্পে হারিয়ে যাবে।',
    ],
    tips: [
      'বৃষ্টির দৃশ্যে চরিত্রের ডায়ালগ ছোট করুন — বৃষ্টির শব্দ আর ধীর গতি দুঃখের দৃশ্যের পারফেক্ট জুড়ি।',
      '১৬টি ব্যাকগ্রাউন্ড আছে — রেলস্টেশন, সিনেমা হল, মেলা খুঁজে দেখুন; প্রতিটার আবহ আলাদা!',
    ],
    accent: {
      badge: 'bg-lime-100 text-lime-800 border-lime-300',
      iconText: 'text-lime-700',
      step: 'bg-lime-100 text-lime-700',
      tip: 'border-lime-200 bg-lime-50',
      tipTitle: 'text-lime-700',
    },
  },
  {
    id: 'lesson-11',
    number: 11,
    emoji: '✨',
    icon: Wand2,
    tag: 'অ্যানিমেশন',
    title: 'পাঠ ১১: অ্যাডভান্সড অ্যানিমেশন মাস্টার',
    intro:
      'এবার মুভমেন্টের আসল জাদু! দুই অ্যাকশন একসাথে চালান, কাস্টম পোজ টিউন করুন, বাঁকা রাস্তায় হাঁটান, আর নিজের তৈরি স্পিড কার্ভে অ্যানিমেশনে প্রাণ দিন।',
    steps: [
      'বিটে দ্বিতীয় অ্যাকশন (action2) যোগ করুন — হাঁটতে হাঁটতে হাত নাড়া, কথা বলতে বলতে ভাবা — ব্লেন্ডিং সাজেস্ট করবে।',
      '“পোজ টিউন” দিয়ে শরীরের ভঙ্গি বদলান — মাথা কাত, কাঁধ উঁচু-নিচু, প্রতিটা জয়েন্ট স্লাইডারে।',
      'হাঁটা/দৌড়ে মোশন পাথ বাছুন — সোজা রাস্তা, বৃত্তাকার আর্ক, বা এস-কার্ভে নাচিয়ে হাঁটা!',
      'স্পিড গ্রাফে ইজিং কার্ভ ড্র্যাগ করুন — ধীরে শুরু, তারপর ঝড়ের গতি — কার্টুনিশ ড্যাশ তৈরি হয় এভাবেই।',
      'দুই ক্যারেক্টরের রেডিমেড ইন্টারঅ্যাকশন দেখুন — থাপ্পড় কাণ্ড, ধাওয়া, একসাথে উদযাপন — এক ক্লিকে পুরো সিকোয়েন্স!',
    ],
    tips: [
      'কমেডির টাইমিং নিয়ম: অ্যাকশন হঠাৎ দ্রুত, প্রতিক্রিয়া অপেক্ষা করিয়ে ধীরে — এই জগাখিচুড় টাইমিংয়েই দর্শক হাসে।',
      'প্রতি বিটে সব ট্রিক না! এক বিটে এক বিশেষত্ব — নাহলে দৃশ্য এলোমেলো লাগে।',
    ],
    accent: {
      badge: 'bg-teal-100 text-teal-800 border-teal-300',
      iconText: 'text-teal-600',
      step: 'bg-teal-100 text-teal-700',
      tip: 'border-teal-200 bg-teal-50',
      tipTitle: 'text-teal-700',
    },
  },
  {
    id: 'lesson-12',
    number: 12,
    emoji: '🎵',
    icon: Music,
    tag: 'সাউন্ড',
    title: 'পাঠ ১২: সাউন্ড স্টুডিও মাস্টার',
    intro:
      'শব্দ ছাড়া কার্টুন অন্ধকার ঘরে হাঁটার মতো! ঢোলের তালে উৎসব, বাঁশির সুরে দুঃখ, থাপ্পড়ের সাথে ঠাস — সাউন্ড স্টুডিও দিয়ে পুরো অ্যাটমোস্ফিয়ার বদলে ফেলুন।',
    steps: [
      'টুলবারে “সাউন্ড স্টুডিও” খুলুন — মিউজিক ট্যাবে ৬টি দেশি সুর পাবেন: ধামাকা ঢোল, বাঁশির সুর, দুঃখের সুর আরও।',
      'প্রতিটা সুর একবার বাজিয়ে শুনুন (audition), তারপর সিনে সেট করুন — ভলিউম ৫০–৭০% রাখুন, সংলাপ যেন চাপা না পড়ে।',
      'SFX ট্যাবে থাপ্পড়, হাসি, ধাক্কার শব্দ টাইমলাইনে বসান — ইমপ্যাক্ট অ্যাকশনের সাথে অটো-সিঙ্ক হয়।',
      'অডিও টাইমলাইনে ওয়েভফর্ম দেখে মিলিয়ে নিন — মিউজিক, SFX আর ভয়েস তিন লেনে আলাদা করে ব্যালান্স করুন।',
      'এক্সপোর্টের আগে পুরো এপিসোড হেডফোনে শুনুন — MP4-এ পুরো মিক্স আসবেই, চূড়ান্ত কান পরীক্ষা জরুরি।',
    ],
    tips: [
      'গোল্ডেন রুল: সংলাপ সবার উপরে। মিউজিক দুঃখজনকভাবে চুপ থাকুক হাসির লাইনের আগে — তারপর ঝড়ের সাথে ফিরুক!',
      'দুঃখের দৃশ্যে মিউজিক ভলিউম কম রাখুন — নীরবতাই মাঝে মাঝে সবচেয়ে শক্তিশালী সাউন্ড ট্র্যাক।',
    ],
    accent: {
      badge: 'bg-purple-100 text-purple-800 border-purple-300',
      iconText: 'text-purple-600',
      step: 'bg-purple-100 text-purple-700',
      tip: 'border-purple-200 bg-purple-50',
      tipTitle: 'text-purple-700',
    },
  },
  {
    id: 'lesson-13',
    number: 13,
    emoji: '🎙️',
    icon: Mic,
    tag: 'ভয়েস+পলিশ',
    title: 'পাঠ ১৩: নিজের গলা ও ফাইনাল পলিশ',
    intro:
      'সবার সবচেয়ে শক্তিশালী টুল? আপনার নিজের গলা! মাইকে ডায়ালগ রেকর্ড করুন, ক্যারেক্টর বেঁধে পিচ টিউন করুন, থাম্বনেইল ডিজাইন করুন — তারপর দুনিয়ার জন্য রিলিজ!',
    steps: [
      'সাউন্ড স্টুডিওর রেকর্ড ট্যাবে মাইক চালু করুন — নয়েজ ক্লিনআপ অন রাখলে চারপাশের শব্দ বাদ যায়।',
      'রেকর্ড করা ভয়েস যেকোনো বিটে বসান — একই গলায় পিচ বদলে আলাদা চরিত্রও বানানো যায়।',
      'ভয়েস ম্যাপিং কার্ডে প্রতিটা ক্যারেক্টরের পিচ টিউন করুন — ভাঁড় চিকন হাসিতে, ওস্তাদ ভারী গলায়।',
      'থাম্বনেইল ডিজাইনারে সেরা ফ্রেম বাছুন, টাইটেল লিখুন (AI টাইটেল চিপ চাপলে ৫টা সাজেশন পাবেন)।',
      'এক্সপোর্টে 1080p + বাংলা সাবটাইটেল বার্ন-ইন চালু করুন — সাইলেন্ট ভিডিও দেখা দর্শকের জন্য সাবটাইটেল বাধ্যতামূলক!',
      'গ্যালারিতে পাবলিশ করুন — লাইক খুলে যাবে, আর অন্য ক্রিয়েটর আপনার কাজ থেকে শিখবে।',
    ],
    tips: [
      'রেকর্ডিং টিপ: মোবাইল ৩০ সেমি দূরে ধরুন, শব্দ-করা ঘরে রেকর্ড করুন — শব্দ চিকন হবে।',
      'ভাইরাল ফর্মুলা: শেষ বিটের পরে এক সেকেন্ড “সাইলেন্স + চরিত্রের চোখে তাকানো” — দর্শক কমেন্টে দারুণ রিয়াক্ট করে!',
    ],
    accent: {
      badge: 'bg-emerald-100 text-emerald-800 border-emerald-300',
      iconText: 'text-emerald-600',
      step: 'bg-emerald-100 text-emerald-700',
      tip: 'border-emerald-200 bg-emerald-50',
      tipTitle: 'text-emerald-700',
    },
  },
];

const COURSES: Course[] = [
  {
    id: 'basic',
    label: 'বেসিক কোর্স',
    sub: '১–৬ পাঠ • নতুন ব্যবহারকারীর জন্য',
    lessons: BASIC_LESSONS,
  },
  {
    id: 'inter',
    label: 'ইন্টারমিডিয়েট কোর্স',
    sub: '৭–১৩ পাঠ • প্রো-লেভেল ক্রাফট',
    lessons: INTERMEDIATE_LESSONS,
  },
];

const ALL_LESSONS: Lesson[] = [...BASIC_LESSONS, ...INTERMEDIATE_LESSONS];

export default function CoursesTab({ onOpenStudio }: { onOpenStudio: () => void }) {
  const [completed, setCompleted] = useState<string[]>([]);
  const [level, setLevel] = useState<string>('basic');

  // হাইড্রেশন-সেফ: SSR-এ খালি অ্যারে, ক্লায়েন্টে localStorage থেকে লোড
  // (টাইমার কলব্যাকে সেট করা হয় যেন রেন্ডারের ভেতরে সিঙ্ক্রোনাস setState না হয়)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw) return;
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const valid = parsed
            .filter((id): id is string => typeof id === 'string')
            .filter((id) => ALL_LESSONS.some((lesson) => lesson.id === id));
          const uniq = Array.from(new Set(valid));
          setCompleted(uniq);
          // বেসিক শেষ করলে সরাসরি ইন্টারমিডিয়েটে নিয়ে যান
          const basicDone = BASIC_LESSONS.every((l) => uniq.includes(l.id));
          setLevel(basicDone ? 'inter' : 'basic');
        }
      } catch {
        // ভাঙা ডেটা থাকলে ডিফল্ট অবস্থায় থাকবে
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const toggleLesson = (lessonId: string, checked: boolean | 'indeterminate') => {
    const next =
      checked === true
        ? Array.from(new Set([...completed, lessonId]))
        : completed.filter((id) => id !== lessonId);
    setCompleted(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // স্টোরেজ না চললেও UI স্টেট আপডেট হবে
    }
  };

  const activeCourse = COURSES.find((c) => c.id === level) ?? COURSES[0];
  const activeLessons = activeCourse.lessons;
  const completedCount = activeLessons.filter((l) => completed.includes(l.id)).length;
  const progressPercent = Math.round((completedCount / activeLessons.length) * 100);
  const allDone = completedCount === activeLessons.length;
  const totalDone = ALL_LESSONS.filter((l) => completed.includes(l.id)).length;
  const wholeCourseDone = totalDone === ALL_LESSONS.length;

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6">
      {/* হিরো ব্যানার */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500 p-6 text-white shadow-lg sm:p-10">
        <span aria-hidden className="pointer-events-none absolute -top-4 right-6 text-7xl opacity-20">🎬</span>
        <span aria-hidden className="pointer-events-none absolute bottom-4 right-24 text-6xl opacity-20">😂</span>
        <span aria-hidden className="pointer-events-none absolute -bottom-6 right-48 hidden text-7xl opacity-15 sm:inline">🎭</span>
        <Badge className="border-white/30 bg-white/20 text-white backdrop-blur">
          🆓 সম্পূর্ণ ফ্রি কোর্স
        </Badge>
        <h1 className="mt-3 text-2xl font-extrabold leading-tight sm:text-4xl">
          কার্টুন বানানো শিখুন — ধাপে ধাপে
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/90 sm:text-base">
          এই ফ্রি কোর্সে {toBangla(ALL_LESSONS.length)}টি পাঠে শিখুন কীভাবে ঠাট্টা স্টুডিও দিয়ে গোপাল ভাঁড়-স্টাইলের মজার কমেডি
          কার্টুন বানানো যায় — গল্প লেখা থেকে ইউটিউবে আপলোড পর্যন্ত। বেসিক {toBangla(BASIC_LESSONS.length)} পাঠ শেষ করলে
          ইন্টারমিডিয়েট কোর্সে শিখুন সিনেম্যাটিক ক্যামেরা, সাউন্ড মিক্সিং আর এপিসোড-ক্র্যাফট! কোনো অভিজ্ঞতা লাগবে না, শুধু এই
          প্ল্যাটফর্মটাই যথেষ্ট!
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Badge className="border-white/30 bg-white/15 text-white backdrop-blur">
            🎞️ এপিসোড বিল্ডিং
          </Badge>
          <Badge className="border-white/30 bg-white/15 text-white backdrop-blur">
            🎥 ক্যামেরা ক্র্যাফট
          </Badge>
          <Badge className="border-white/30 bg-white/15 text-white backdrop-blur">
            🎵 অডিও মিক্সিং
          </Badge>
        </div>
        <Button
          onClick={onOpenStudio}
          size="lg"
          className="mt-5 bg-white font-bold text-orange-600 shadow-md hover:bg-amber-50"
        >
          <Sparkles className="size-4" />
          স্টুডিওতে প্র্যাকটিস শুরু করুন
        </Button>
      </section>

      {/* অগ্রগতি কার্ড */}
      <Card className="border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50/60">
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-foreground">
              <GraduationCap className="size-5 text-orange-600" />
              আপনার অগ্রগতি
            </div>
            <div className="flex items-center gap-2">
              {wholeCourseDone && (
                <Badge className="border-emerald-300 bg-emerald-100 text-emerald-800">
                  🎉 সব কোর্স সম্পন্ন!
                </Badge>
              )}
              <span className="text-sm font-semibold text-orange-700">
                {toBangla(totalDone)}/{toBangla(ALL_LESSONS.length)} পাঠ সম্পন্ন
              </span>
            </div>
          </div>
          <Progress
            value={Math.round((totalDone / ALL_LESSONS.length) * 100)}
            className="h-3 bg-amber-100 [&>div]:bg-gradient-to-r [&>div]:from-amber-500 [&>div]:via-orange-500 [&>div]:to-rose-500"
          />
          <p className="text-xs text-muted-foreground">
            {wholeCourseDone
              ? 'অভিনন্দন! বেসিক থেকে ইন্টারমিডিয়েট — পুরো ক্র্যাফট শিখে গেছেন। এবার নিজের কার্টুন চ্যানেল চালু করার পালা!'
              : `এই কোর্সে ${toBangla(completedCount)}/${toBangla(activeLessons.length)} পাঠ শেষ — পাঠ শেষ করে নিচের চেকবক্সে টিক দিন।`}
          </p>
        </CardContent>
      </Card>

      {/* পাঠসমূহ */}
      <div className="space-y-3">
        {/* কোর্স লেভেল সুইচার */}
        <div
          role="radiogroup"
          aria-label="কোর্স লেভেল বাছুন"
          className="grid grid-cols-2 gap-2 rounded-2xl border border-amber-200 bg-white/80 p-1.5 shadow-sm"
        >
          {COURSES.map((course) => {
            const done = course.lessons.filter((l) => completed.includes(l.id)).length;
            const isActive = level === course.id;
            return (
              <button
                key={course.id}
                type="button"
                role="radio"
                aria-checked={isActive}
                onClick={() => setLevel(course.id)}
                className={cn(
                  'flex flex-col items-center gap-0.5 rounded-xl px-2 py-2.5 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2',
                  isActive
                    ? 'bg-orange-600 text-white shadow'
                    : 'text-foreground hover:bg-amber-100'
                )}
              >
                <span className="flex items-center gap-1.5 text-sm font-bold">
                  <span aria-hidden>{course.id === 'basic' ? '🎓' : '🚀'}</span>
                  {course.label}
                </span>
                <span
                  className={cn(
                    'text-[11px] font-medium',
                    isActive ? 'text-orange-100' : 'text-muted-foreground'
                  )}
                >
                  {course.sub} • {toBangla(done)}/{toBangla(course.lessons.length)} ✓
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-foreground">
            <BookOpen className="size-5 text-orange-600" />
            {activeCourse.label} — পাঠসমূহ
          </h2>
          <span className="text-xs text-muted-foreground">👆 পাঠের নামে চাপ দিয়ে খুলুন</span>
        </div>

        <Accordion
          key={activeCourse.id}
          type="multiple"
          defaultValue={[activeLessons[0].id]}
          className="space-y-3"
        >
          {activeLessons.map((lesson) => {
            const Icon = lesson.icon;
            const isDone = completed.includes(lesson.id);
            return (
              <AccordionItem
                key={lesson.id}
                value={lesson.id}
                className="rounded-2xl border bg-card px-4 shadow-sm transition-shadow data-[state=open]:shadow-md sm:px-5"
              >
                <AccordionTrigger className="gap-3 py-4 hover:no-underline">
                  <span className="flex min-w-0 flex-1 items-center gap-3">
                    <span
                      className={cn(
                        'flex size-9 shrink-0 items-center justify-center rounded-full border text-sm font-extrabold',
                        lesson.accent.badge
                      )}
                    >
                      {toBangla(lesson.number)}
                    </span>
                    <span className="flex min-w-0 flex-col items-start gap-0.5">
                      <span className="flex items-center gap-1.5">
                        <span aria-hidden>{lesson.emoji}</span>
                        <span className="truncate text-sm font-bold sm:text-base">
                          {lesson.title}
                        </span>
                      </span>
                      <span
                        className={cn(
                          'flex items-center gap-1 text-xs font-medium',
                          lesson.accent.iconText
                        )}
                      >
                        <Icon className="size-3.5" aria-hidden />
                        {lesson.tag}
                      </span>
                    </span>
                    {isDone && <CheckCircle2 className="size-5 shrink-0 text-emerald-600" />}
                  </span>
                </AccordionTrigger>

                <AccordionContent className="space-y-4 pb-4">
                  <p className="text-sm leading-relaxed text-foreground/90">{lesson.intro}</p>

                  <ol className="space-y-2.5">
                    {lesson.steps.map((step, i) => (
                      <li key={i} className="flex items-start gap-3">
                        <span
                          className={cn(
                            'mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                            lesson.accent.step
                          )}
                        >
                          {toBangla(i + 1)}
                        </span>
                        <span className="text-sm leading-relaxed text-foreground/90">{step}</span>
                      </li>
                    ))}
                  </ol>

                  <div className={cn('rounded-xl border p-3', lesson.accent.tip)}>
                    <p
                      className={cn(
                        'flex items-center gap-1.5 text-xs font-bold',
                        lesson.accent.tipTitle
                      )}
                    >
                      <Lightbulb className="size-3.5" aria-hidden />
                      💡 টিপস
                    </p>
                    <ul className="mt-2 space-y-1.5">
                      {lesson.tips.map((tip, i) => (
                        <li key={i} className="flex gap-2 text-sm leading-relaxed text-foreground/90">
                          <span aria-hidden className="shrink-0">•</span>
                          <span>{tip}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-xl border border-dashed border-amber-300 bg-orange-50/50 p-3">
                    <label
                      htmlFor={`${lesson.id}-done`}
                      className="flex cursor-pointer items-center gap-3"
                    >
                      <Checkbox
                        id={`${lesson.id}-done`}
                        checked={isDone}
                        onCheckedChange={(checked) => toggleLesson(lesson.id, checked)}
                        className="size-5 data-[state=checked]:border-emerald-500 data-[state=checked]:bg-emerald-500 data-[state=checked]:text-white"
                      />
                      <span className="text-sm font-semibold text-foreground">
                        আমি এই পাঠ শেষ করেছি
                      </span>
                      {isDone && <CheckCircle2 className="ml-auto size-4 text-emerald-600" />}
                    </label>
                  </div>
                </AccordionContent>
              </AccordionItem>
            );
          })}
        </Accordion>
      </div>

      {/* শেষ কথা */}
      <Card className="border-purple-200 bg-gradient-to-br from-purple-50 via-rose-50 to-amber-50">
        <CardContent className="space-y-4 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-purple-100 text-2xl">
            🏆
          </div>
          <h2 className="text-xl font-extrabold text-foreground">🏆 শেষ কথা</h2>
          <p className="mx-auto max-w-2xl text-sm leading-relaxed text-foreground/90 sm:text-base">
            মনে রাখবেন — দারুণ ক্রিয়েটর হওয়ার কোনো ম্যাজিক নেই, শুধু অভ্যাস আছে। প্রতিদিন ১টা কার্টুন
            বানালে ৩০ দিনে আপনি ভাইরাল ক্রিয়েটর হতে পারেন! আজকেই পাঠ ১ শুরু করুন, আর ঠাট্টা স্টুডিও
            দিয়ে নিজের গল্প দুনিয়াকে শোনান।
          </p>
          <Button
            onClick={onOpenStudio}
            size="lg"
            className="bg-gradient-to-r from-orange-500 to-rose-500 font-bold text-white shadow-md hover:from-orange-600 hover:to-rose-600"
          >
            <Sparkles className="size-4" />
            স্টুডিওতে প্র্যাকটিস শুরু করুন
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
