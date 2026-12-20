// The dashboard's data. Same API calls as before; the difference is that we load
// every entry once (status=all) and filter views, categories and search in the
// browser, so the sidebar can show a count for each of them.

import { useCallback, useEffect, useState } from "react";
import { listTriages, createTriage, setTriageStatus, deleteTriage } from "../api/triage.js";

export function useTriages() {
  const [items, setItems] = useState([]);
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

  // Optimistic: update the screen first, then the server. If the server says no, reload the truth.
  async function setStatus(id, status) {
    setItems((list) => list.map((i) => (i._id === id ? { ...i, status } : i)));
    try {
      await setTriageStatus(id, status);
    } catch (err) {
      await refresh({ quiet: true });
      throw err;
    }
  }

  async function remove(id) {
    setItems((list) => list.filter((i) => i._id !== id));
    try {
      await deleteTriage(id);
    } catch (err) {
      await refresh({ quiet: true });
      throw err;
    }
  }

  return { items, loading, error, refresh, create, setStatus, remove };
}
