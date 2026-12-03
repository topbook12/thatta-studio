// ============================================================
// ঠাট্টা স্টুডিও — Phase 13 (v1.3): AI পাবলিশ সহকারী
// POST /api/ai/video-metadata  { title?, scriptLines?, channelName? }
// → { titles: string[3], description: string, tags: string[≤12] }
//
// YouTube upload helper: clickable Bangla titles, a ready
// description with hashtags, and search tags — all family-safe.
// Same server-side pattern as the other /api/ai/* routes.
// ============================================================

import { aiError, chatJson, clampStr, clampStrList } from "@/lib/ai-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SYSTEM = `তুমি "ঠাট্টা স্টুডিও"-র ইউটিউব পাবলিশিং বিশেষজ্ঞ — বাংলা কমেডি কার্টুন চ্যানেলের জন্য টাইটেল, ডেসক্রিপশন ও ট্যাগ লেখো।

নিয়ম:
- ৩টি আলাদা টাইটেল দাও — মজার, ক্লিক-বান্ধব, ৭০ অক্ষরের মধ্যে, ক্লিকবেইট বা মিথ্যা প্রতিশ্রুতি নয়।
- ডেসক্রিপশন: ৩–৫ বাক্য। প্রথম বাক্যে কার্টুনের মজার হুক, তারপর গল্পের সারমর্ম, শেষে দর্শকদের কমেন্টে প্রশ্ন (engagement)। ডেসক্রিপশনের শেষে ৩–৫টি হ্যাশট্যাগ (#বাংলা_কার্টুন জাতীয়)।
- ৮–১২টি সার্চ ট্যাগ — বাংলা + ইংরেজি মিশিয়ে, প্রতিটি ২৪ অক্ষরের মধ্যে, কমা ছাড়া।
- পরিবার-বান্ধব: অশ্লীলতা, রাজনীতি, ধর্ম নিয়ে বিদ্রূপ — কিছুই নয়।
- শুধুমাত্র বৈধ JSON দাও, কোনো ব্যাখ্যা নয়:
{"titles":["...","...","..."],"description":"...","tags":["...","..."]}`;

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return aiError(new Response(), 400, "ভুল অনুরোধ");
  }
  const b = (body ?? {}) as Record<string, unknown>;
  const title = clampStr(b.title, 120);
  const channelName = clampStr(b.channelName, 60);
  const scriptLines = clampStrList(b.scriptLines, 40, 160);

  if (scriptLines.length === 0 && !title) {
    return aiError(new Response(), 400, "কার্টুনের সংলাপ বা নাম কিছু একটা দিন");
  }

  const user = [
    title ? `কার্টুনের নাম: ${title}` : "কার্টুনের নাম: তোমার পছন্দমতো বাংলা কমেডি নাম",
    channelName ? `চ্যানেলের নাম: ${channelName}` : "",
    scriptLines.length
      ? `সংলাপ/স্ক্রিপ্ট:\n${scriptLines.map((l) => `- ${l}`).join("\n")}`
      : "সংলাপ দেওয়া নেই — নাম থেকে অনুমান করো",
  ]
    .filter(Boolean)
    .join("\n\n");

  try {
    const out = await chatJson<{
      titles?: string[];
      description?: string;
      tags?: string[];
    }>({ system: SYSTEM, user });

    const titles = (out.titles ?? [])
      .filter((t) => typeof t === "string" && t.trim())
      .map((t) => t.trim().slice(0, 100))
      .slice(0, 3);
    const description =
      typeof out.description === "string" ? out.description.trim().slice(0, 1800) : "";
    const tags = (out.tags ?? [])
      .filter((t) => typeof t === "string" && t.trim())
      .map((t) => t.trim().replace(/,/g, "").slice(0, 24))
      .filter(Boolean)
      .slice(0, 12);

    if (titles.length === 0 || !description) {
      return aiError(new Response(), 502, "AI পর্যাপ্ত তথ্য দেয়নি — আবার চেষ্টা করুন");
    }
    return Response.json({ titles, description, tags });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "AI সার্ভারে সমস্যা";
    return aiError(new Response(), 502, msg);
  }
}
