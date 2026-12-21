// The list: sticky, collapsible priority groups; skeletons while loading; friendly empty states.

import { ChevronRight } from "lucide-react";
import { PRIORITY } from "../utils/labels.js";
import EmailRow from "./EmailRow.jsx";

const EMPTY = {
  todo: { title: "Inbox zero 🎉", text: "Nothing needs you right now." },
  done: { title: "Nothing done yet", text: "Emails you mark as done land here." },
  all: { title: "No emails yet", text: "Triage an email, or run npm run gmail:import and use your owner Client ID." },
  snoozed: { title: "No snoozed emails", text: "Snooze an email to hide it from To do until tomorrow morning." },
};

function Skeleton() {
  return (
    <ul className="space-y-2" aria-busy="true" aria-label="Loading emails">
      {[0, 1, 2, 3, 4].map((i) => (
        <li key={i} className="rounded-xl border border-l-[3px] border-line bg-surface px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="h-5 w-5 animate-pulse rounded-md bg-surface-2" />
            <div className="h-3 w-40 animate-pulse rounded bg-surface-2" />
          </div>
          <div className="mt-2 h-4 w-2/3 animate-pulse rounded bg-surface-2" />
          <div className="mt-2 h-3 w-5/6 animate-pulse rounded bg-surface-2" />
        </li>
      ))}
    </ul>
  );
}

export default function EmailList({ groups, loading, view, filtered, onClearFilters, onTriage, onLoadSamples, collapsed, onToggleGroup, rowProps }) {
  if (loading) return <Skeleton />;

  if (groups.length === 0) {
    const empty = filtered ? { title: "No matches", text: "Nothing fits this search or category." } : EMPTY[view];
    return (
      <div className="grid place-items-center rounded-xl border border-dashed border-line px-6 py-16 text-center">
        <p className="text-[15px] font-semibold tracking-tight">{empty.title}</p>
        <p className="mt-1 max-w-sm text-[13px] text-muted">{empty.text}</p>
        {filtered ? (
          <button onClick={onClearFilters} className="mt-4 rounded-lg border border-line px-3 py-1.5 text-[13px] text-fg hover:bg-surface-2">
            Clear filters
          </button>
        ) : (
          view !== "done" && (
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button onClick={onTriage} className="rounded-lg bg-accent px-3 py-1.5 text-[13px] font-medium text-accent-fg hover:bg-accent-hover">
                Triage an email
              </button>
              {onLoadSamples && (
                <button onClick={onLoadSamples} className="rounded-lg border border-line px-3 py-1.5 text-[13px] text-fg hover:bg-surface-2">
                  Load 10 sample emails
                </button>
              )}
            </div>
          )
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {groups.map((g) => {
        const isCollapsed = collapsed.has(g.priority);
        return (
          <section key={g.priority} aria-label={`${PRIORITY[g.priority].label} priority`}>
            <h2 className="sticky top-14 z-10 -mx-1 bg-bg/90 px-1 py-2 backdrop-blur">
              <button
                onClick={() => onToggleGroup(g.priority)}
                aria-expanded={!isCollapsed}
                className="flex items-center gap-2 rounded-md text-[11px] font-semibold uppercase tracking-wider text-subtle hover:text-fg"
              >
                <ChevronRight size={14} aria-hidden className={`transition-transform duration-150 ${isCollapsed ? "" : "rotate-90"}`} />
                <span aria-hidden className={`h-2 w-2 rounded-full ${PRIORITY[g.priority].dot}`} />
                {PRIORITY[g.priority].label}
                <span className="font-normal tabular-nums">{g.items.length}</span>
              </button>
            </h2>
            {!isCollapsed && (
              <ul className="space-y-2">
                {g.items.map((item) => (
                  <EmailRow key={item._id} item={item} {...rowProps(item)} />
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
