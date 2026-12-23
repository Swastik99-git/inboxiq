// InboxIQ dashboard: an app shell with a sidebar (views + categories), a top bar
// (search + Triage), and the email list grouped by priority.
// Data flow is unchanged: the same API calls through useTriages.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTriages } from "./hooks/useTriages.js";
import { useSnooze } from "./hooks/useSnooze.js";
import { useTheme } from "./hooks/useTheme.js";
import { useToasts } from "./hooks/useToasts.js";
import { useBulkJob } from "./hooks/useBulkJob.js";
import { useConfig } from "./hooks/useConfig.js";
import { seedDemo } from "./api/triage.js";
import Sidebar from "./components/Sidebar.jsx";
import MobileNav from "./components/MobileNav.jsx";
import TopBar from "./components/TopBar.jsx";
import EmailList from "./components/EmailList.jsx";
import Composer from "./components/Composer.jsx";
import Toasts from "./components/Toasts.jsx";
import BulkProgress from "./components/BulkProgress.jsx";
import { VIEWS } from "./components/views.js";
import { CATEGORY, PRIORITY, PRIORITY_ORDER } from "./utils/labels.js";

const LEAVE_MS = 220; // the fade + slide when a row is marked done

function matchesSearch(item, q) {
  if (!q) return true;
  const r = item.result;
  return [item.email.subject, item.email.from, r.company, r.role, r.summary, CATEGORY[r.category].label]
    .filter(Boolean)
    .some((text) => text.toLowerCase().includes(q));
}

function isTyping(el) {
  return el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
}

export default function App() {
  const { items, loading, error, refresh, create, setStatus, remove } = useTriages();
  const snooze = useSnooze();
  const { theme, toggle: toggleTheme } = useTheme();
  const { toasts, push, dismiss } = useToasts();
  const config = useConfig();

  const [view, setView] = useState("todo");
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");
  const [composerOpen, setComposerOpen] = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [leaving, setLeaving] = useState(() => new Set());
  const [collapsed, setCollapsed] = useState(() => new Set());
  const searchRef = useRef(null);

  // Bulk triage (Milestone 8): new results appear in the list while the job runs.
  const bulk = useBulkJob({
    onProgress: () => refresh({ quiet: true }),
    onFinished: (job) =>
      push({
        tone: job.counts.failed || job.counts.skipped ? "error" : "success",
        message:
          job.status === "interrupted"
            ? "Bulk triage was interrupted by a server restart."
            : `Bulk triage done: ${job.counts.done} triaged${job.counts.failed ? `, ${job.counts.failed} failed` : ""}${job.counts.skipped ? `, ${job.counts.skipped} skipped` : ""}.`,
        duration: 6000,
      }),
  });

  // Show a load error as a toast instead of an empty page.
  useEffect(() => {
    if (error) push({ tone: "error", message: `Could not load emails: ${error}`, duration: 8000 });
  }, [error, push]);

  // ----- what each view contains -----
  const inView = useCallback(
    (item, v) => {
      if (v === "done") return item.status === "done";
      if (v === "all") return true;
      if (v === "snoozed") return item.status === "open" && snooze.isSnoozed(item._id);
      return item.status === "open" && !snooze.isSnoozed(item._id); // todo
    },
    [snooze]
  );

  const viewCounts = useMemo(() => Object.fromEntries(VIEWS.map((v) => [v.id, items.filter((i) => inView(i, v.id)).length])), [items, inView]);

  const categoryCounts = useMemo(() => {
    const counts = {};
    for (const i of items) if (inView(i, view)) counts[i.result.category] = (counts[i.result.category] ?? 0) + 1;
    return counts;
  }, [items, view, inView]);

  const q = query.trim().toLowerCase();
  const visible = useMemo(
    () => items.filter((i) => inView(i, view) && (!category || i.result.category === category) && matchesSearch(i, q)),
    [items, view, category, q, inView]
  );

  // The API already sorts by status, priority and date; here we only split into groups.
  const groups = PRIORITY_ORDER.map((p) => ({ priority: p, items: visible.filter((i) => i.result.priority === p) })).filter((g) => g.items.length);

  // The rows in screen order (for j / k), skipping collapsed groups.
  const order = groups.filter((g) => !collapsed.has(g.priority)).flatMap((g) => g.items.map((i) => i._id));

  // ----- actions -----
  const fail = (err) => push({ tone: "error", message: err.message });

  async function handleCreate(email) {
    const saved = await create(email);
    const p = PRIORITY[saved.result.priority].label;
    push({ tone: "success", message: `Triaged as ${p} · ${CATEGORY[saved.result.category].label}` });
    setView("todo");
    setCategory("");
    setQuery("");
    setSelectedId(saved._id);
  }

  // Public demo: sample data without any AI call. Only offered when the whole list is empty.
  async function loadSamples() {
    try {
      const { inserted } = await seedDemo();
      await refresh({ quiet: true });
      push({ tone: "success", message: `Loaded ${inserted} sample emails (made up, triaged earlier).` });
    } catch (err) {
      fail(err);
    }
  }

  async function handleBulk(emails) {
    await bulk.start(emails);
    setView("todo");
    setCategory("");
    setQuery("");
  }

  // Saves a status change. The success message appears only AFTER the server has saved it;
  // if saving fails, useTriages has already put the email back.
  async function saveStatus(id, status, successToast) {
    try {
      await setStatus(id, status);
      if (successToast) push(successToast);
      return true;
    } catch {
      push({ tone: "error", message: "Could not save the change, so it was undone. Please try again." });
      return false;
    }
  }

  function markDone(id) {
    // Play the check + fade/slide first, then update the list.
    setLeaving((s) => new Set(s).add(id));
    setTimeout(async () => {
      setLeaving((s) => {
        const n = new Set(s);
        n.delete(id);
        return n;
      });
      if (expandedId === id) setExpandedId(null);
      const saved = await saveStatus(id, "done", {
        tone: "success",
        message: "Marked done",
        action: { label: "Undo", run: () => saveStatus(id, "open") },
      });
      if (saved) snooze.unsnooze(id);
    }, LEAVE_MS);
  }

  function reopen(id) {
    saveStatus(id, "open", { tone: "info", message: "Moved back to To do" });
  }

  function snoozeOne(id) {
    snooze.snooze(id);
    push({ tone: "info", message: "Snoozed until tomorrow 9:00", action: { label: "Undo", run: () => snooze.unsnooze(id) } });
  }

  async function deleteOne(id) {
    setExpandedId(null);
    try {
      await remove(id);
      snooze.unsnooze(id);
      push({ tone: "info", message: "Deleted from InboxIQ" });
    } catch {
      push({ tone: "error", message: "Could not delete the email, so it was put back. Please try again." });
    }
  }

  function changeView(v) {
    setView(v);
    setExpandedId(null);
  }

  // ----- keyboard: j/k move, o/Enter open, e done, / search, Ctrl/⌘ K triage, Esc close -----
  useEffect(() => {
    function onKey(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setComposerOpen(true);
        return;
      }
      if (composerOpen || e.metaKey || e.ctrlKey || e.altKey) return;

      if (isTyping(e.target)) {
        if (e.key === "Escape" && e.target === searchRef.current) {
          setQuery("");
          searchRef.current.blur();
        }
        return;
      }

      const at = order.indexOf(selectedId);
      const focusRow = (id) => {
        setSelectedId(id);
        const el = document.getElementById(`row-${id}`);
        el?.focus({ preventScroll: true });
        el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      };

      switch (e.key) {
        case "j":
        case "ArrowDown":
          if (!order.length) return;
          e.preventDefault();
          focusRow(order[Math.min(at + 1, order.length - 1)]);
          break;
        case "k":
        case "ArrowUp":
          if (!order.length) return;
          e.preventDefault();
          focusRow(order[Math.max(at - 1, 0)]);
          break;
        case "o":
          if (selectedId) setExpandedId((x) => (x === selectedId ? null : selectedId));
          break;
        case "e": {
          const item = items.find((i) => i._id === selectedId);
          if (item && item.status === "open") {
            focusRow(order[at + 1] ?? order[at - 1] ?? selectedId); // keep a row selected after it leaves
            markDone(item._id);
          }
          break;
        }
        case "/":
          e.preventDefault();
          searchRef.current?.focus();
          break;
        case "Escape":
          setExpandedId(null);
          break;
        default:
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const title = category ? CATEGORY[category].label : VIEWS.find((v) => v.id === view).label;
  const nav = {
    view,
    onView: changeView,
    viewCounts,
    category,
    onCategory: setCategory,
    theme,
    onToggleTheme: toggleTheme,
    onClientIdChanged: () => {
      setExpandedId(null);
      refresh();
    },
  };

  return (
    <div className="flex min-h-screen bg-bg text-fg">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2">
        Skip to emails
      </a>

      <Sidebar {...nav} categoryCounts={categoryCounts} />

      <div className="flex min-w-0 flex-1 flex-col">
        <MobileNav {...nav} />
        <TopBar ref={searchRef} query={query} onQuery={setQuery} onTriage={() => setComposerOpen(true)} title={title} count={visible.length} />

        {config.demoMode && (
          <p role="note" className="border-b border-amber-300/50 bg-amber-50 px-4 py-2 text-center text-[13px] text-amber-900 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-200">
            Public demo: everything here is made up. <strong className="font-semibold">Never paste your real emails.</strong> The free AI quota is shared, so
            triage may be slow or paused.
          </p>
        )}
        <main id="main" className="mx-auto w-full max-w-[960px] flex-1 px-4 pb-16 pt-4 sm:px-6">
          {bulk.job && <BulkProgress job={bulk.job} onDismiss={bulk.dismiss} />}
          <EmailList
            groups={groups}
            loading={loading}
            view={view}
            filtered={Boolean(category || q)}
            onClearFilters={() => {
              setCategory("");
              setQuery("");
            }}
            onTriage={() => setComposerOpen(true)}
            onLoadSamples={config.demoMode && items.length === 0 ? loadSamples : null}
            collapsed={collapsed}
            onToggleGroup={(p) =>
              setCollapsed((s) => {
                const n = new Set(s);
                n.has(p) ? n.delete(p) : n.add(p);
                return n;
              })
            }
            rowProps={(item) => ({
              selected: selectedId === item._id,
              expanded: expandedId === item._id,
              leaving: leaving.has(item._id),
              snoozedUntil: snooze.isSnoozed(item._id) ? snooze.until(item._id) : null,
              onSelect: () => setSelectedId(item._id),
              onToggle: () => {
                setSelectedId(item._id);
                setExpandedId((x) => (x === item._id ? null : item._id));
              },
              onDone: () => markDone(item._id),
              onReopen: () => reopen(item._id),
              onSnooze: () => snoozeOne(item._id),
              onUnsnooze: () => snooze.unsnooze(item._id),
              onDelete: deleteOne,
            })}
          />
        </main>
      </div>

      <Composer
        open={composerOpen}
        onClose={() => setComposerOpen(false)}
        onSubmit={handleCreate}
        onSubmitBulk={handleBulk}
        bulkRunning={bulk.job?.status === "running"}
        bulkMax={config.bulkMax}
        demoMode={config.demoMode}
      />
      <Toasts toasts={toasts} onDismiss={dismiss} />
    </div>
  );
}
