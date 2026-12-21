// One function per /api/triage endpoint.

import { api } from "./client.js";

export const listTriages = ({ status = "open", category = "" } = {}) => {
  const q = new URLSearchParams({ status, limit: "100" });
  if (category) q.set("category", category);
  return api(`/api/triage?${q}`).then((d) => d.items);
};
export const getTriage = (id) => api(`/api/triage/${id}`);
export const createTriage = (email) => api("/api/triage", { method: "POST", body: email });
export const setTriageStatus = (id, status) => api(`/api/triage/${id}`, { method: "PATCH", body: { status } });
export const deleteTriage = (id) => api(`/api/triage/${id}`, { method: "DELETE" });
export const startBulk = (emails) => api("/api/triage/bulk", { method: "POST", body: { emails } });
export const getBulkJob = (id) => api(`/api/triage/bulk/${id}`);
export const getConfig = () => api("/api/config");
export const seedDemo = () => api("/api/demo/seed", { method: "POST" });
