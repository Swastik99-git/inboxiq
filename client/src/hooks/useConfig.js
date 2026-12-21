// What this server allows: is it the public demo? how many emails per bulk job?

import { useEffect, useState } from "react";
import { getConfig } from "../api/triage.js";

const FALLBACK = { demoMode: false, bulkMax: 20 };

export function useConfig() {
  const [config, setConfig] = useState(FALLBACK);
  useEffect(() => {
    getConfig()
      .then(setConfig)
      .catch(() => {}); // older server or offline: keep the defaults
  }, []);
  return config;
}
