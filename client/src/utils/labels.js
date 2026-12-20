// Display names, icons and colours for the values the AI returns.

import { BadgeCheck, Bell, CalendarDays, CircleX, Code, Inbox, Mail, UserRound } from "lucide-react";

export const PRIORITY_ORDER = ["urgent", "high", "medium", "low"];

// Priority = a 3px left border + a small dot, never a loud badge.
// Urgent and High are both red (Urgent darker), Medium amber, Low slate.
export const PRIORITY = {
  urgent: { label: "Urgent", dot: "bg-red-600 dark:bg-red-500", border: "border-l-red-600 dark:border-l-red-500", text: "text-red-700 dark:text-red-400" },
  high: { label: "High", dot: "bg-red-400 dark:bg-red-400/80", border: "border-l-red-400 dark:border-l-red-400/80", text: "text-red-600 dark:text-red-300" },
  medium: { label: "Medium", dot: "bg-amber-500", border: "border-l-amber-500", text: "text-amber-700 dark:text-amber-400" },
  low: { label: "Low", dot: "bg-slate-400 dark:bg-slate-500", border: "border-l-slate-300 dark:border-l-slate-600", text: "text-subtle" },
};

export const CATEGORY = {
  interview_invite: { label: "Interview", icon: CalendarDays },
  recruiter_outreach: { label: "Recruiter", icon: UserRound },
  assessment: { label: "Assessment", icon: Code },
  offer: { label: "Offer", icon: BadgeCheck },
  rejection: { label: "Rejection", icon: CircleX },
  application_received: { label: "Application received", icon: Inbox },
  job_alert: { label: "Job alert", icon: Bell },
  other: { label: "Other", icon: Mail },
};

export const SENTIMENT = {
  positive: { label: "Positive tone", dot: "bg-emerald-500" },
  neutral: { label: "Neutral tone", dot: "bg-zinc-400 dark:bg-zinc-500" },
  negative: { label: "Negative tone", dot: "bg-rose-500" },
};

export function timeAgo(date) {
  const s = Math.round((Date.now() - new Date(date).getTime()) / 1000);
  if (s < 60) return "now";
  if (s < 3600) return `${Math.round(s / 60)}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  if (s < 7 * 86400) return `${Math.round(s / 86400)}d`;
  return new Date(date).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

/** "Neha <neha@brightloop.example.com>" → "Neha"; "hr@acme.example.com" → "acme" */
export function senderName(from = "") {
  const name = from.replace(/<.*>/, "").replace(/"/g, "").trim();
  if (name && !name.includes("@")) return name;
  const domain = from.match(/@([^.>]+)/)?.[1];
  return domain ?? "Unknown sender";
}

// Initial avatars: a calm colour picked from the name, so the same company always looks the same.
// (No logo lookups: fetching logos from a third-party service would tell it which companies email you.)
const AVATAR_COLOURS = [
  "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300",
  "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300",
  "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300",
  "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300",
  "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300",
  "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300",
];
export function avatarColour(name = "") {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_COLOURS[h % AVATAR_COLOURS.length];
}
