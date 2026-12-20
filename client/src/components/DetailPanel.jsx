// The full email, the draft reply (with Copy) and how the result was made.

import { useEffect, useState } from "react";
import { getTriage } from "../api/triage.js";
import { CATEGORY, PRIORITY } from "../utils/labels.js";

export default function DetailPanel({ id, onClose, onDelete }) {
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

  // Escape closes the panel, like most side panels and dialogs.
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function copyReply() {
    await navigator.clipboard.writeText(item.result.draftReply);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  async function remove() {
    if (!confirm("Delete this entry from InboxIQ? (Your Gmail is not touched.)")) return;
    await onDelete(id);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-10 flex justify-end bg-slate-900/30" onClick={onClose}>
      <aside className="h-full w-full max-w-xl overflow-y-auto bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <button onClick={onClose} className="float-right text-slate-400 hover:text-slate-700" aria-label="Close">
          ✕
        </button>
        {error && <p className="text-red-700">{error}</p>}
        {!item && !error && <p className="text-slate-500">Loading…</p>}
        {item && (
          <div className="space-y-5">
            <div>
              <p className={`text-sm font-semibold ${PRIORITY[item.result.priority].text}`}>
                {PRIORITY[item.result.priority].label} · {CATEGORY[item.result.category]}
              </p>
              <h2 className="text-lg font-semibold text-slate-900">{item.email.subject || "(no subject)"}</h2>
              <p className="text-sm text-slate-500">{item.email.from}</p>
            </div>

            {item.result.draftReply && (
              <section>
                <div className="mb-1 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-700">Draft reply (check it before sending!)</h3>
                  <button onClick={copyReply} className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-medium text-white hover:bg-indigo-700">
                    {copied ? "Copied ✓" : "Copy"}
                  </button>
                </div>
                <pre className="whitespace-pre-wrap rounded-lg bg-indigo-50 p-3 font-sans text-sm text-slate-800">{item.result.draftReply}</pre>
              </section>
            )}

            <section>
              <h3 className="mb-1 text-sm font-semibold text-slate-700">Original email</h3>
              <pre className="max-h-80 overflow-y-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3 font-sans text-sm text-slate-700">
                {item.email.body}
              </pre>
            </section>

            <p className="text-xs text-slate-400">
              Prompt {item.meta?.promptVersion} · {item.meta?.model} · {item.meta?.attempts} attempt(s) ·{" "}
              {Math.round((item.meta?.ms ?? 0) / 100) / 10} s · {item.meta?.totalTokens} tokens
            </p>

            <button onClick={remove} className="text-sm text-red-600 hover:underline">
              Delete from InboxIQ
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
