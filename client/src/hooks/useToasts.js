// Small notifications in the corner: errors, "Marked done · Undo", "Triaged as Urgent".

import { useCallback, useState } from "react";

let nextId = 1;

export function useToasts() {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const push = useCallback(
    ({ message, tone = "info", action, duration = 4500 }) => {
      const id = nextId++;
      setToasts((t) => [...t.slice(-3), { id, message, tone, action }]); // at most 4 on screen
      setTimeout(() => dismiss(id), duration);
      return id;
    },
    [dismiss]
  );

  return { toasts, push, dismiss };
}
