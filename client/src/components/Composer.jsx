// "Triage an email" as a modal: opened with + Triage or Ctrl/⌘ K, closed with Esc.
// Two modes: one email, or many emails separated by --- lines (bulk, Milestone 8).
// Ctrl/⌘ Enter submits. A spinner sits inside the button while the AI works.

import { useEffect, useRef, useState } from "react";
import { CornerDownLeft, Layers, Loader2, Mail, ShieldAlert, X } from "lucide-react";
import { splitEmails } from "../utils/splitEmails.js";

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
const EMPTY = { from: "", subject: "", body: "" };

const BULK_PLACEHOLDER = `From: hr@acme.example.com
Subject: Interview next week
Hi, can you do Tuesday at 11?
---
Subject: Your application
Thanks for applying to the React role...`;

export default function Composer({ open, onClose, onSubmit, onSubmitBulk, bulkRunning, bulkMax = 20, demoMode = false }) {
  const [mode, setMode] = useState("one");
  const [bulkText, setBulkText] = useState("");
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const bodyRef = useRef(null);
  const dialogRef = useRef(null);

  // Focus the email text when it opens; give focus back to where it was when it closes.
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement;
    setTimeout(() => bodyRef.current?.focus(), 0);
    return () => previous?.focus?.();
  }, [open]);

  if (!open) return null;

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  const bulkEmails = mode === "many" ? splitEmails(bulkText) : [];
  const tooMany = bulkEmails.length > bulkMax;
  const canSubmit = mode === "one" ? Boolean(form.body.trim()) : bulkEmails.length > 0 && !tooMany && !bulkRunning;

  async function submit(e) {
    e?.preventDefault();
    if (busy || !canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      if (mode === "one") {
        await onSubmit(form);
        setForm(EMPTY);
      } else {
        await onSubmitBulk(bulkEmails);
        setBulkText("");
      }
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function onKeyDown(e) {
    if (e.key === "Escape" && !busy) {
      e.stopPropagation();
      onClose();
    }
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit(e);
    // Keep Tab inside the dialog.
    if (e.key === "Tab") {
      const els = dialogRef.current.querySelectorAll("input, textarea, button:not([disabled])");
      const first = els[0];
      const last = els[els.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  const field =
    "w-full rounded-lg border border-line bg-bg px-3 py-2 text-[15px] text-fg placeholder:text-subtle transition-colors duration-150 focus:border-accent focus:outline-none";

  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center p-4 pt-[12vh]" onKeyDown={onKeyDown}>
      <div className="animate-overlay-in absolute inset-0 bg-zinc-950/40 backdrop-blur-[2px]" onClick={() => !busy && onClose()} aria-hidden />
      <form
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="composer-title"
        onSubmit={submit}
        className="animate-dialog-in relative w-full max-w-xl rounded-xl border border-line bg-surface shadow-lift"
      >
        <div className="flex items-center justify-between px-5 pt-4">
          <h2 id="composer-title" className="text-[15px] font-semibold tracking-tight">
            Triage an email
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close"
            className="rounded-md p-1 text-subtle hover:bg-surface-2 hover:text-fg"
          >
            <X size={16} aria-hidden />
          </button>
        </div>

        <div role="tablist" aria-label="How many emails" className="mx-5 mt-3 inline-flex rounded-lg bg-surface-2 p-0.5 text-[13px]">
          {[
            ["one", "One email", Mail],
            ["many", "Many emails", Layers],
          ].map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={mode === id}
              onClick={() => {
                setMode(id);
                setError(null);
                setTimeout(() => bodyRef.current?.focus(), 0);
              }}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1 transition-colors duration-150 ${
                mode === id ? "bg-surface font-medium text-fg shadow-soft" : "text-muted hover:text-fg"
              }`}
            >
              <Icon size={14} aria-hidden /> {label}
            </button>
          ))}
        </div>

        {mode === "many" ? (
          <div className="space-y-2 px-5 py-4">
            <textarea
              ref={bodyRef}
              className={`${field} min-h-56 resize-y font-mono text-[13px]`}
              placeholder={BULK_PLACEHOLDER}
              aria-label="Emails, separated by lines with ---"
              aria-describedby="bulk-help"
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
            />
            <p id="bulk-help" className={`text-xs ${tooMany ? "text-red-600 dark:text-red-400" : "text-subtle"}`}>
              {bulkEmails.length === 0
                ? `Separate emails with a line containing only ---. "From:" and "Subject:" lines at the top are optional. Up to ${bulkMax}.`
                : tooMany
                  ? `${bulkEmails.length} emails found: at most ${bulkMax} per batch.`
                  : `${bulkEmails.length} email${bulkEmails.length > 1 ? "s" : ""} found: ${bulkEmails
                      .slice(0, 4)
                      .map((e) => e.subject || e.body.slice(0, 24) + "…")
                      .join(" · ")}${bulkEmails.length > 4 ? " · …" : ""}`}
            </p>
            {bulkRunning && <p className="text-xs text-amber-700 dark:text-amber-400">A bulk triage is already running. Wait for it to finish.</p>}
            {error && (
              <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[13px] text-red-700 dark:bg-red-500/10 dark:text-red-300">
                {error}
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-2 px-5 py-4">
            <div className="grid gap-2 sm:grid-cols-2">
              <input className={field} placeholder="From (optional)" aria-label="From" value={form.from} onChange={set("from")} />
              <input className={field} placeholder="Subject (optional)" aria-label="Subject" value={form.subject} onChange={set("subject")} />
            </div>
            <textarea
              ref={bodyRef}
              className={`${field} min-h-48 resize-y`}
              placeholder="Paste the email text here…"
              aria-label="Email text"
              value={form.body}
              onChange={set("body")}
            />
            {error && (
              <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[13px] text-red-700 dark:bg-red-500/10 dark:text-red-300">
                {error}
              </p>
            )}
          </div>
        )}

        <div className="flex items-center gap-3 border-t border-line px-5 py-3">
          <p className="flex items-center gap-1.5 text-xs text-subtle">
            <ShieldAlert size={13} aria-hidden className="shrink-0" />
            {demoMode ? "Public demo: use made-up emails only, never your real ones." : "Sent to the AI model in server/.env. Paste real emails only when it runs locally (Ollama)."}
          </p>
          <button
            disabled={busy || !canSubmit}
            className="ml-auto flex h-8 shrink-0 items-center gap-2 rounded-lg bg-accent px-3 text-[13px] font-medium text-accent-fg transition-colors duration-150 hover:bg-accent-hover disabled:opacity-50"
          >
            {busy ? <Loader2 size={15} aria-hidden className="animate-spin" /> : <CornerDownLeft size={14} aria-hidden />}
            {busy ? (mode === "one" ? "Triaging…" : "Starting…") : mode === "one" ? "Triage" : `Triage ${bulkEmails.length || ""}`.trim()}
            {!busy && <span className="text-[11px] opacity-70">{isMac ? "⌘↵" : "Ctrl ↵"}</span>}
          </button>
        </div>
      </form>
    </div>
  );
}
