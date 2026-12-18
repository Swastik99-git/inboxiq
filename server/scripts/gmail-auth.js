// One-time Gmail login (repeat when the token expires: every 7 days while
// your Google Cloud app is in "Testing" mode).
//
// Run:  npm run gmail:auth
//
// How it works (OAuth 2.0 "loopback" flow for desktop apps, with PKCE):
// 1. We start a tiny web server on 127.0.0.1 (only this PC can reach it).
// 2. You open Google's login page, choose your account and allow READ-ONLY access.
// 3. Google sends your browser back to our tiny server with a one-time code.
// 4. We swap the code for a token and save it in .secrets/gmail-token.json (gitignored).

import http from "node:http";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { createOAuthClient, readClientConfig, saveToken, GMAIL_SCOPE, TOKEN_PATH } from "../src/gmail/auth.js";

try {
  readClientConfig(); // check the downloaded client file BEFORE starting anything
} catch (err) {
  console.error(`🛑 ${err.message}`);
  process.exit(1);
}

const server = http.createServer();
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve)); // port 0 = any free port
const redirectUri = `http://127.0.0.1:${server.address().port}/oauth2callback`;

const client = createOAuthClient(redirectUri);
const { codeVerifier, codeChallenge } = await client.generateCodeVerifierAsync(); // PKCE
const state = randomBytes(16).toString("hex"); // proves the answer belongs to THIS login attempt

const authUrl = client.generateAuthUrl({
  access_type: "offline", // also give a refresh token, so the import works without logging in each time
  prompt: "consent",
  scope: [GMAIL_SCOPE],
  state,
  code_challenge: codeChallenge,
  code_challenge_method: "S256",
});

console.log("\n1. Open this link in your browser (it should open by itself):\n");
console.log(authUrl);
console.log("\n2. Choose your Gmail account and allow read-only access.");
console.log('   Google will warn "Google hasn\'t verified this app": that is expected for your own');
console.log('   test app. Click "Continue".\n');

// Open the browser on Windows without going through cmd (cmd would break the "&" in the URL).
if (process.platform === "win32") {
  spawn("rundll32", ["url.dll,FileProtocolHandler", authUrl], { detached: true, stdio: "ignore" }).unref();
}

const timeout = setTimeout(() => {
  console.error("❌ Timed out after 5 minutes. Run `npm run gmail:auth` again.");
  server.close();
  process.exit(1);
}, 5 * 60 * 1000);

server.on("request", async (req, res) => {
  const url = new URL(req.url, redirectUri);
  if (url.pathname !== "/oauth2callback") {
    res.writeHead(404).end();
    return;
  }

  const done = (code, message) => {
    res.writeHead(code, { "Content-Type": "text/plain; charset=utf-8" }).end(message);
    clearTimeout(timeout);
    server.close();
  };

  if (url.searchParams.get("state") !== state) {
    done(400, "State mismatch: this answer doesn't belong to this login. Run npm run gmail:auth again.");
    console.error("❌ State mismatch. Nothing was saved.");
    process.exitCode = 1;
    return;
  }
  if (url.searchParams.get("error")) {
    done(400, `Login cancelled: ${url.searchParams.get("error")}`);
    console.error(`❌ Login cancelled (${url.searchParams.get("error")}). Nothing was saved.`);
    process.exitCode = 1;
    return;
  }

  try {
    const { tokens } = await client.getToken({ code: url.searchParams.get("code"), codeVerifier });
    if (!tokens.scope?.includes(GMAIL_SCOPE)) {
      throw new Error("Read-only Gmail access was not granted. Tick the Gmail checkbox on Google's consent screen.");
    }
    saveToken(tokens);
    done(200, "✅ InboxIQ can now READ your Gmail. You can close this tab.");
    console.log(`✅ Logged in. Token saved to ${TOKEN_PATH} (gitignored).`);
    console.log("   Next: npm run gmail:import");
  } catch (err) {
    done(500, `Login failed: ${err.message}`);
    console.error(`❌ Login failed: ${err.message}`);
    process.exitCode = 1;
  }
});
