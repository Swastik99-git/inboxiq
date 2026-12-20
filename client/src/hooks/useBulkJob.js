// Follows one bulk job: asks the server for progress every 1.5 s while it runs.
// The job id is kept in localStorage, so a page reload picks the progress up again.

import { useCallback, useEffect, useRef, useState } from "react";
import { getBulkJob, startBulk } from "../api/triage.js";

const KEY = "inboxiq-bulk-job";
const POLL_MS = 1500;

export function useBulkJob({ onProgress, onFinished }) {
  const [job, setJob] = useState(null);
  const [jobId, setJobId] = useState(() => localStorage.getItem(KEY));
  const lastDone = useRef(-1);
  const callbacks = useRef({ onProgress, onFinished });
  callbacks.current = { onProgress, onFinished };

  useEffect(() => {
    if (!jobId) return;
    let stopped = false;
    let timer;

    async function poll() {
      try {
        const j = await getBulkJob(jobId);
        if (stopped) return;
        setJob(j);
        const settled = j.counts.done + j.counts.failed + j.counts.skipped;
        if (settled !== lastDone.current) {
          lastDone.current = settled;
          callbacks.current.onProgress?.(j); // new results → refresh the list
        }
        if (j.status === "running") timer = setTimeout(poll, POLL_MS);
        else {
          localStorage.removeItem(KEY);
          callbacks.current.onFinished?.(j);
        }
      } catch {
        // Job gone (expired, other client ID): forget it.
        localStorage.removeItem(KEY);
        if (!stopped) setJobId(null);
      }
    }
    poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [jobId]);

  const start = useCallback(async (emails) => {
    const j = await startBulk(emails); // throws ApiError (400 / 409 / 429): the composer shows it
    localStorage.setItem(KEY, j._id);
    lastDone.current = -1;
    setJob(j);
    setJobId(j._id);
    return j;
  }, []);

  const dismiss = useCallback(() => {
    localStorage.removeItem(KEY);
    setJob(null);
    setJobId(null);
  }, []);

  return { job, start, dismiss };
}
