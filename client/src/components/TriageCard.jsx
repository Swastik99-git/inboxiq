// One email in the list: what it is, how urgent, what to do.
// Everything here comes from emails written by strangers, so it is rendered
// as plain text (React escapes it). Never use dangerouslySetInnerHTML with email content.

import { CATEGORY, PRIORITY, SENTIMENT_ICON, timeAgo } from "../utils/labels.js";

export default function TriageCard({ item, onOpen, onToggleDone }) {
  const { result, email, status } = item;
  const p = PRIORITY[result.priority];
  const done = status === "done";

  return (
    <article className={`rounded-xl border border-l-4 border-slate-200 bg-white p-4 shadow-sm ${p.ring} ${done ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className={`font-semibold ${p.text}`}>{p.label}</span>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">{CATEGORY[result.category]}</span>
        {item.source === "gmail" && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">Gmail</span>}
        {result.deadline && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-800">⏰ {result.deadline}</span>}
        <span title={result.sentiment}>{SENTIMENT_ICON[result.sentiment]}</span>
        <span className="ml-auto text-slate-400">{timeAgo(email.date ?? item.createdAt)}</span>
      </div>

      <h3 className={`mt-2 font-medium text-slate-900 ${done ? "line-through" : ""}`}>{email.subject || "(no subject)"}</h3>
      {(result.company || result.role) && (
        <p className="text-sm text-slate-500">{[result.company, result.role].filter(Boolean).join(" · ")}</p>
      )}
      <p className="mt-2 text-sm text-slate-700">{result.summary}</p>

      {result.actionItems.length > 0 && (
        <ul className="mt-2 list-inside list-disc text-sm text-slate-700">
          {result.actionItems.map((a, i) => (
            <li key={i}>{a}</li>
          ))}
        </ul>
      )}

      <div className="mt-3 flex gap-2">
        <button onClick={() => onOpen(item._id)} className="rounded-lg border border-slate-300 px-3 py-1 text-sm hover:bg-slate-50">
          {result.needsReply ? "Details & draft reply" : "Details"}
        </button>
        <button
          onClick={() => onToggleDone(item._id, done ? "open" : "done")}
          className="rounded-lg border border-slate-300 px-3 py-1 text-sm hover:bg-slate-50"
        >
          {done ? "Reopen" : "✓ Mark done"}
        </button>
      </div>
    </article>
  );
}
