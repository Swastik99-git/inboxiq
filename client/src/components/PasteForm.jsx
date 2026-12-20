// Paste one email and send it for triage.

import { useState } from "react";

const empty = { from: "", subject: "", body: "" };

export default function PasteForm({ onSubmit }) {
  const [email, setEmail] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const change = (field) => (e) => setEmail((v) => ({ ...v, [field]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onSubmit(email);
      setEmail(empty);
    } catch (err) {
      setError(err.details?.[0]?.message ?? err.message);
    } finally {
      setBusy(false);
    }
  }

  const input = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none";

  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="font-semibold text-slate-800">Triage an email</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <input className={input} placeholder="From (optional)" value={email.from} onChange={change("from")} maxLength={320} />
        <input className={input} placeholder="Subject (optional)" value={email.subject} onChange={change("subject")} maxLength={300} />
      </div>
      <textarea
        className={`${input} h-36 resize-y`}
        placeholder="Paste the email text here…"
        value={email.body}
        onChange={change("body")}
        maxLength={20000}
        required
      />
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={busy || !email.body.trim()}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {busy ? "Triaging…" : "Triage"}
        </button>
        {busy && <span className="text-xs text-slate-500">A cloud model takes a few seconds; the local model up to a minute.</span>}
      </div>
    </form>
  );
}
