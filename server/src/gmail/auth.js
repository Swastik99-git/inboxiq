// Gmail login (OAuth 2.0) for ONE user (you), on this PC only.
//
// Files in server/.secrets/ (gitignored, never committed):
//   gmail-credentials.json  the "Desktop app" OAuth client you download from Google Cloud
//   gmail-token.json        created by `npm run gmail:auth`: lets the app read your mail
//
// Scope = gmail.readonly: the app can READ messages. It can't send, delete, label or change anything.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { OAuth2Client } from "google-auth-library";

export const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";

export const SECRETS_DIR = path.resolve(".secrets");
export const CREDENTIALS_PATH = path.join(SECRETS_DIR, "gmail-credentials.json");
export const TOKEN_PATH = path.join(SECRETS_DIR, "gmail-token.json");

/** Reads the downloaded client file. Google puts Desktop-app clients under "installed". */
export function readClientConfig() {
  if (!existsSync(CREDENTIALS_PATH)) {
    throw new Error(`Missing ${CREDENTIALS_PATH}. Download your Desktop-app OAuth client from Google Cloud and save it there (see docs/gmail-setup.md).`);
  }
  const json = JSON.parse(readFileSync(CREDENTIALS_PATH, "utf8"));
  const config = json.installed;
  if (!config?.client_id || !config?.client_secret) {
    throw new Error('gmail-credentials.json is not a "Desktop app" client (no "installed" section). Create a Desktop app client instead.');
  }
  return config;
}

export function createOAuthClient(redirectUri) {
  const { client_id, client_secret } = readClientConfig();
  return new OAuth2Client({ clientId: client_id, clientSecret: client_secret, redirectUri });
}

export function saveToken(tokens) {
  mkdirSync(SECRETS_DIR, { recursive: true });
  // Keep the old refresh_token if Google didn't send a new one.
  const old = existsSync(TOKEN_PATH) ? JSON.parse(readFileSync(TOKEN_PATH, "utf8")) : {};
  writeFileSync(TOKEN_PATH, JSON.stringify({ ...old, ...tokens }, null, 2), { mode: 0o600 });
}

/** An OAuth client that is already logged in, ready for the Gmail API. */
export function getAuthorizedClient() {
  if (!existsSync(TOKEN_PATH)) {
    throw new Error("Not logged in to Gmail yet. Run: npm run gmail:auth");
  }
  const client = createOAuthClient();
  client.setCredentials(JSON.parse(readFileSync(TOKEN_PATH, "utf8")));
  // Access tokens last ~1 hour; the library refreshes them itself. Save the new one.
  client.on("tokens", (tokens) => saveToken(tokens));
  return client;
}
