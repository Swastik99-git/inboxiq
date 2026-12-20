// InboxIQ dashboard: paste an email → see everything sorted by priority → handle it → mark done.

import { useState } from "react";
import { useTriages } from "./hooks/useTriages.js";
import PasteForm from "./components/PasteForm.jsx";
import TriageCard from "./components/TriageCard.jsx";
import DetailPanel from "./components/DetailPanel.jsx";
import ClientIdSettings from "./components/ClientIdSettings.jsx";
import { CATEGORY, PRIORITY, PRIORITY_ORDER } from "./utils/labels.js";

const STATUS_TABS = [
  ["open", "To do"],
  ["done", "Done"],
  ["all", "All"],
];

export default function App() {
  const { items, loading, error, filters, setFilters, refresh, create, setStatus, remove } = useTriages();
  const [openId, setOpenId] = useState(null);

  // The API already sorts by priority; here we just split the list into sections.
  const groups = PRIORITY_ORDER.map((p) => ({ priority: p, items: items.filter((i) => i.result.priority === p) })).filter(
    (g) => g.items.length
  );

  const act = (fn) => (...args) => fn(...args).catch((err) => alert(err.message));

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">InboxIQ</h1>
          <p className="text-sm text-slate-500">Your job-search inbox, sorted by what needs you first.</p>
        </div>
        <ClientIdSettings onChanged={refresh} />
      </header>

      <PasteForm onSubmit={create} />

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border border-slate-300 bg-white p-0.5 text-sm">
          {STATUS_TABS.map(([value, label]) => (
            <button
              key={value}
              onClick={() => setFilters((f) => ({ ...f, status: value }))}
              className={`rounded-md px-3 py-1 ${filters.status === value ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <select
          value={filters.category}
          onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))}
          className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
          aria-label="Filter by category"
        >
          <option value="">All categories</option>
          {Object.entries(CATEGORY).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <span className="ml-auto text-sm text-slate-500">{loading ? "Loading…" : `${items.length} email(s)`}</span>
      </div>

      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">Could not load: {error}</p>}

      {!loading && !error && items.length === 0 && (
        <p className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
          Nothing here yet. Paste an email above, or run <code>npm run gmail:import</code> and use your owner Client ID.
        </p>
      )}

      {groups.map((g) => (
        <section key={g.priority} className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
            <span className={`h-2 w-2 rounded-full ${PRIORITY[g.priority].dot}`} />
            {PRIORITY[g.priority].label} ({g.items.length})
          </h2>
          {g.items.map((item) => (
            <TriageCard key={item._id} item={item} onOpen={setOpenId} onToggleDone={act(setStatus)} />
          ))}
        </section>
      ))}

      {openId && <DetailPanel id={openId} onClose={() => setOpenId(null)} onDelete={remove} />}
    </div>
  );
}
