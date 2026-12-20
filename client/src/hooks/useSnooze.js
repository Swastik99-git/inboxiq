// Snooze = "hide this from To do until tomorrow 9:00".
// The API has no snooze, so it is kept in THIS browser only (localStorage).

import { useCallback, useEffect, useState } from "react";

const KEY = "inboxiq-snoozed"; // { [triageId]: "ISO date it wakes up" }

export function tomorrowMorning() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(9, 0, 0, 0);
  return d;
}

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? {};
  } catch {
    return {};
  }
}

export function useSnooze() {
  const [map, setMap] = useState(load);
  const [now, setNow] = useState(Date.now());

  // Re-check every minute so snoozed emails come back on time.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  const update = useCallback((fn) => {
    setMap((prev) => {
      const next = fn(prev);
      localStorage.setItem(KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  return {
    isSnoozed: (id) => Boolean(map[id]) && new Date(map[id]).getTime() > now,
    until: (id) => map[id],
    snooze: (id) => update((m) => ({ ...m, [id]: tomorrowMorning().toISOString() })),
    unsnooze: (id) =>
      update((m) => {
        const { [id]: _removed, ...rest } = m;
        return rest;
      }),
  };
}
