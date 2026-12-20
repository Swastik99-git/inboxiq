// Shows this browser's client ID and lets you switch to another one,
// e.g. OWNER_CLIENT_ID from server/.env, to see the emails imported from Gmail.

import { useEffect, useRef, useState } from "react";
import { KeyRound } from "lucide-react";
import { getClientId, setClientId } from "../api/client.js";

export default function ClientIdSettings({ onChanged, placement = "up", compact = false }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(getClientId());
  const [error, setError] = useState(null);
  const box = useRef(null);

  // Close when clicking outside or pressing Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => !box.current?.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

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

  return (
    <div ref={box} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Client ID settings"
        className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] text-muted transition-colors duration-150 hover:bg-surface-2 hover:text-fg"
      >
        <KeyRound size={15} aria-hidden />
        {!compact && "Client ID"}
      </button>

      {open && (
        <form
          onSubmit={save}
          className={`animate-dialog-in absolute z-30 w-80 space-y-3 rounded-xl border border-line bg-surface p-4 text-[13px] shadow-lift ${
            placement === "up" ? "bottom-full left-0 mb-2" : "right-0 top-full mt-2"
          }`}
        >
          <p className="text-muted">
            This browser only sees emails saved under this ID. To see your Gmail imports, paste{" "}
            <code className="rounded bg-surface-2 px-1 text-fg">OWNER_CLIENT_ID</code> from <code className="rounded bg-surface-2 px-1 text-fg">server/.env</code>. It
            is not a password: it only keeps lists apart.
          </p>
          <input
            aria-label="Client ID"
            className="w-full rounded-lg border border-line bg-bg px-3 py-2 font-mono text-xs text-fg"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          {error && <p className="text-red-600 dark:text-red-400">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className="rounded-lg px-3 py-1.5 text-muted hover:bg-surface-2">
              Cancel
            </button>
            <button className="rounded-lg bg-accent px-3 py-1.5 font-medium text-accent-fg hover:bg-accent-hover">Save</button>
          </div>
        </form>
      )}
    </div>
  );
}
