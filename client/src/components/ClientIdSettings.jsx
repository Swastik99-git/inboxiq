// Shows this browser's client ID, and lets you switch to another one,
// e.g. OWNER_CLIENT_ID from server/.env, to see the emails imported from Gmail.

import { useState } from "react";
import { getClientId, setClientId } from "../api/client.js";

export default function ClientIdSettings({ onChanged }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(getClientId());
  const [error, setError] = useState(null);

  function save(e) {
    e.preventDefault();
    try {
      setClientId(value);
      setError(null);
      setOpen(false);
      onChanged();
    } catch (err) {
      setError(err.message);
    }
  }

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="text-xs text-slate-500 hover:text-slate-800">
        ⚙ Client ID
      </button>
    );
  }

  return (
    <form onSubmit={save} className="w-full space-y-2 rounded-xl border border-slate-200 bg-white p-4 text-sm shadow-sm">
      <p className="text-slate-600">
        This browser only sees emails saved under this ID. To see the emails you imported from Gmail, paste{" "}
        <code className="rounded bg-slate-100 px-1">OWNER_CLIENT_ID</code> from <code className="rounded bg-slate-100 px-1">server/.env</code>.
        (This is not a password or a login: it only keeps lists apart.)
      </p>
      <input className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" value={value} onChange={(e) => setValue(e.target.value)} />
      {error && <p className="text-red-700">{error}</p>}
      <div className="flex gap-2">
        <button className="rounded-lg bg-indigo-600 px-3 py-1 text-white">Save</button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-lg border border-slate-300 px-3 py-1">
          Cancel
        </button>
      </div>
    </form>
  );
}
