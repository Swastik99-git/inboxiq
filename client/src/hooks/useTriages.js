// The dashboard's data: the list (with filters) and every action on it.

import { useCallback, useEffect, useState } from "react";
import { listTriages, createTriage, setTriageStatus, deleteTriage } from "../api/triage.js";

export function useTriages() {
  const [filters, setFilters] = useState({ status: "open", category: "" });
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await listTriages(filters));
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function create(email) {
    const saved = await createTriage(email); // throws ApiError: the form shows it
    await refresh();
    return saved;
  }

  async function setStatus(id, status) {
    await setTriageStatus(id, status);
    await refresh();
  }

  async function remove(id) {
    await deleteTriage(id);
    await refresh();
  }

  return { items, loading, error, filters, setFilters, refresh, create, setStatus, remove };
}
