// Display names and colours for the values the AI returns.

export const PRIORITY_ORDER = ["urgent", "high", "medium", "low"];

export const PRIORITY = {
  urgent: { label: "Urgent", dot: "bg-red-500", text: "text-red-700", ring: "border-l-red-500" },
  high: { label: "High", dot: "bg-orange-400", text: "text-orange-700", ring: "border-l-orange-400" },
  medium: { label: "Medium", dot: "bg-sky-400", text: "text-sky-700", ring: "border-l-sky-400" },
  low: { label: "Low", dot: "bg-slate-300", text: "text-slate-500", ring: "border-l-slate-300" },
};

export const CATEGORY = {
  interview_invite: "Interview",
  recruiter_outreach: "Recruiter",
  assessment: "Assessment",
  offer: "Offer",
  rejection: "Rejection",
  application_received: "Application received",
  job_alert: "Job alert",
  other: "Other",
};

export const SENTIMENT_ICON = { positive: "🙂", neutral: "😐", negative: "🙁" };

export function timeAgo(date) {
  const s = Math.round((Date.now() - new Date(date).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
}
