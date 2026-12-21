// What opens INSIDE a row: action items, the draft reply (Copy), the original email,
// how the result was made, and delete. Email text is shown as plain text only.

import { useEffect, useState } from "react";
import { Check, Copy, Trash2 } from "lucide-react";
import { getTriage } from "../api/triage.js";

export default function EmailDetails({ id, onDelete }) {
  const [item, setItem] = useState(null);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getTriage(id)
      .then((data) => !cancelled && setItem(data))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [id]);

  async function copyReply() {
    await navigator.clipboard.writeText(item.result.draftReply);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  if (error) return <p className="px-4 pb-4 text-[13px] text-red-600 dark:text-red-400">Could not load this email: {error}</p>;

  if (!item) {
    return (
      <div className="space-y-2 px-4 pb-4" aria-busy="true" aria-label="Loading email">
        <div className="h-3 w-2/3 animate-pulse rounded bg-surface-2" />
        <div className="h-20 animate-pulse rounded-lg bg-surface-2" />
      </div>
    );
  }

  const { result, email, meta } = item;

  return (
    <div className="space-y-4 border-t border-line px-4 py-4 text-[13px]">
      {result.actionItems.length > 0 && (
        <section>
          <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-subtle">Next steps</h4>
          <ul className="space-y-1">
            {result.actionItems.map((a, i) => (
              <li key={i} className="flex gap-2 text-fg">
                <Check size={14} aria-hidden className="mt-0.5 shrink-0 text-accent" />
                {a}
              </li>
            ))}
          </ul>
        </section>
      )}

      {result.draftReply && (
        <section>
          <div className="mb-1.5 flex items-center justify-between">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-subtle">Draft reply · check before sending</h4>
            <button
              onClick={copyReply}
              className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-accent transition-colors duration-150 hover:bg-accent-soft"
            >
              {copied ? <Check size={13} aria-hidden className="animate-check-pop" /> : <Copy size={13} aria-hidden />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <pre className="whitespace-pre-wrap rounded-lg border border-line bg-accent-soft/60 p-3 font-sans text-[13px] leading-relaxed text-fg">
            {result.draftReply}
          </pre>
        </section>
      )}

      <section>
        <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-subtle">Original email</h4>
        <p className="mb-1 text-subtle">{email.from || "Unknown sender"}</p>
        <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-lg bg-surface-2 p-3 font-sans text-[13px] leading-relaxed text-muted">
          {email.body}
        </pre>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-subtle">
        <span>
          {[
            item.source === "demo" && "Sample data (triaged earlier)",
            meta?.promptVersion && `Prompt ${meta.promptVersion}`,
            meta?.model,
            meta?.attempts && `${meta.attempts} attempt(s)`,
            meta?.ms && `${Math.round(meta.ms / 100) / 10}s`,
            meta?.totalTokens && `${meta.totalTokens} tokens`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
        <button
          onClick={() => confirm("Delete this entry from InboxIQ? (Your Gmail is not touched.)") && onDelete(id)}
          className="flex items-center gap-1 rounded-md px-2 py-1 text-red-600 transition-colors duration-150 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
        >
          <Trash2 size={13} aria-hidden /> Delete
        </button>
      </div>
    </div>
  );
}
