// The live progress card for a bulk triage: a segmented bar (one piece per email),
// counts, "waiting for the rate limit" when the server is pausing, and the per-email list.

import { useEffect, useState } from "react";
import { ChevronDown, CircleCheck, Hourglass, Loader2, TriangleAlert, X } from "lucide-react";
import { PRIORITY } from "../utils/labels.js";

const SEGMENT = {
  queued: "bg-surface-2",
  running: "bg-accent/60 animate-pulse",
  done: "bg-accent",
  failed: "bg-red-500",
  skipped: "bg-zinc-400 dark:bg-zinc-600",
};

function useSecondsUntil(date) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!date) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [date]);
  return date ? Math.max(0, Math.ceil((new Date(date).getTime() - now) / 1000)) : 0;
}

export default function BulkProgress({ job, onDismiss }) {
  const [open, setOpen] = useState(false);
  const waitSeconds = useSecondsUntil(job.waitingUntil);
  const { done, failed, skipped } = job.counts;
  const settled = done + failed + skipped;
  const running = job.status === "running";

  let headline;
  if (running) headline = `Triaging ${Math.min(settled + 1, job.total)} of ${job.total}…`;
  else if (job.status === "interrupted") headline = "Bulk triage was interrupted (the server restarted)";
  else headline = `Bulk triage finished: ${done} of ${job.total} triaged`;

  return (
    <section aria-label="Bulk triage progress" aria-live="polite" className="mb-4 rounded-xl border border-line bg-surface p-4 shadow-soft">
      <div className="flex items-center gap-2.5">
        {running ? (
          <Loader2 size={16} aria-hidden className="shrink-0 animate-spin text-accent" />
        ) : failed || skipped || job.status === "interrupted" ? (
          <TriangleAlert size={16} aria-hidden className="shrink-0 text-amber-500" />
        ) : (
          <CircleCheck size={16} aria-hidden className="animate-check-pop shrink-0 text-emerald-500" />
        )}
        <p className="flex-1 text-[13px] font-medium">
          {headline}
          {(failed > 0 || skipped > 0) && (
            <span className="ml-2 font-normal text-muted">
              {failed > 0 && `${failed} failed`}
              {failed > 0 && skipped > 0 && " · "}
              {skipped > 0 && `${skipped} skipped`}
            </span>
          )}
        </p>
        <button
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted hover:bg-surface-2 hover:text-fg"
        >
          Details <ChevronDown size={13} aria-hidden className={`transition-transform duration-150 ${open ? "rotate-180" : ""}`} />
        </button>
        {!running && (
          <button onClick={onDismiss} aria-label="Dismiss bulk progress" className="rounded-md p-1 text-subtle hover:bg-surface-2 hover:text-fg">
            <X size={14} aria-hidden />
          </button>
        )}
      </div>

      <div className="mt-3 flex h-1.5 gap-0.5 overflow-hidden rounded-full" aria-hidden>
        {job.items.map((item) => (
          <div key={item.index} className={`flex-1 transition-colors duration-200 ${SEGMENT[item.status]}`} />
        ))}
      </div>

      {running && waitSeconds > 0 && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-muted">
          <Hourglass size={12} aria-hidden /> Pausing {waitSeconds}s for the AI provider's rate limit, so no request gets refused.
        </p>
      )}
      {!running && job.stats?.calls > 0 && (
        <p className="mt-2 text-xs text-subtle">
          {job.stats.calls} AI calls · {job.stats.totalTokens.toLocaleString()} tokens
          {job.stats.waits > 0 && ` · paused ${job.stats.waits}× (${Math.round(job.stats.waitedMs / 1000)}s) for the rate limit`}
        </p>
      )}

      {open && (
        <ol className="mt-3 space-y-1 border-t border-line pt-3 text-[13px]">
          {job.items.map((item) => (
            <li key={item.index} className="flex items-center gap-2">
              <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${item.priority ? PRIORITY[item.priority].dot : SEGMENT[item.status].split(" ")[0]}`} />
              <span className="flex-1 truncate">{item.subject || `Email ${item.index + 1}`}</span>
              <span className={`shrink-0 text-xs ${item.status === "failed" ? "text-red-600 dark:text-red-400" : "text-subtle"}`} title={item.error ?? undefined}>
                {item.status === "done" ? PRIORITY[item.priority].label : item.status}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
