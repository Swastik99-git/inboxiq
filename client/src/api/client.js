// Small helpers every API call uses: base URL, JSON, the client id header, errors.
// (Same pattern as Project 1.)

export class ApiError extends Error {
  constructor(message, status, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export const API_URL = import.meta.env.VITE_API_URL ?? ""; // "" = same origin (Vite proxy in dev)

const STORAGE_KEY = "inboxiq-client-id";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// A random id for THIS browser, created once and kept in localStorage.
// The server shows each id only its own emails (not real login!).
export function getClientId() {
  let id = localStorage.getItem(STORAGE_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(STORAGE_KEY, id);
  }
  return id;
}

/** Switch to another id, e.g. OWNER_CLIENT_ID from server/.env to see your Gmail imports. */
export function setClientId(id) {
  const clean = id.trim();
  if (!UUID.test(clean)) throw new Error("That doesn't look like a client ID (a UUID like 1b4e28ba-2fa1-4d2b-...).");
  localStorage.setItem(STORAGE_KEY, clean);
}

export async function api(path, { method = "GET", body } = {}) {
  const res = await fetch(API_URL + path, {
    method,
    headers: { "X-Client-Id": getClientId(), ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? `Request failed (${res.status})`, res.status, data.details);
  return data;
}
