// The dashboard's data. Same API calls as before; the difference is that we load
// every entry once (status=all) and filter views, categories and search in the
// browser, so the sidebar can show a count for each of them.

import { useCallback, useEffect, useRef, useState } from "react";
import { listTriages, createTriage, setTriageStatus, deleteTriage } from "../api/triage.js";

export function useTriages() {
  const [items, setItems] = useState([]);
  const latest = useRef(items); // always the newest list, also inside old callbacks (e.g. a toast's Undo)
  latest.current = items;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const refresh = useCallback(async ({ quiet = false } = {}) => {
    if (!quiet) setLoading(true);
    try {
      setItems(await listTriages({ status: "all" }));
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function create(email) {
    const saved = await createTriage(email); // throws ApiError: the composer shows it
    await refresh({ quiet: true });
    return saved;
  }

  // Optimistic update: change the screen first, then tell the server.
  // If saving fails, ROLL BACK: put the old value back ourselves. (Reloading the list
  // is not enough: when the server is down, the reload fails too.)
  async function setStatus(id, status) {
    const before = latest.current.find((i) => i._id === id)?.status;
    const show = (value) => setItems((list) => list.map((i) => (i._id === id ? { ...i, status: value } : i)));
    show(status);
    try {
      await setTriageStatus(id, status);
    } catch (err) {
      if (before) show(before);
      throw err;
    }
  }

  async function remove(id) {
    const index = latest.current.findIndex((i) => i._id === id);
    const removed = latest.current[index];
    setItems((list) => list.filter((i) => i._id !== id));
    try {
      await deleteTriage(id);
    } catch (err) {
      // Put it back where it was (unless a refresh already brought it back).
      if (removed) setItems((list) => (list.some((i) => i._id === id) ? list : list.toSpliced(index, 0, removed)));
      throw err;
    }
  }

  return { items, loading, error, refresh, create, setStatus, remove };
}
