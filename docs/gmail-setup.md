# Gmail setup (one time, about 10 minutes, ₹0)

InboxIQ reads your Gmail through Google's official **Gmail API** with **read-only** permission
(`gmail.readonly`): it can read messages, and it can **not** send, delete, label or change anything.

You do these steps yourself, in your own Google account. Google's screens change sometimes: if a
button has a slightly different name, look for the closest match.

## 1. Create a Google Cloud project

1. Open <https://console.cloud.google.com/> and sign in with the Gmail account you use for job applications.
2. If asked, accept the Terms of Service. **No billing account or card is needed** for the Gmail API.
3. Top bar → project picker → **New project** → name it `InboxIQ` → **Create**. Make sure it is selected.

## 2. Turn on the Gmail API

1. Menu ☰ → **APIs & Services** → **Library**.
2. Search **Gmail API** → open it → **Enable**.

## 3. Set up the consent screen (who may log in)

Menu ☰ → **Google Auth Platform** (older layout: **APIs & Services → OAuth consent screen**) → **Get started**.

1. **App information:** App name `InboxIQ`, User support email = your email.
2. **Audience:** choose **External**. (Internal is only for Google Workspace companies.)
3. **Contact information:** your email. Agree to the user-data policy → **Create**.
4. Open **Audience** → **Test users** → **Add users** → add **your own Gmail address** → **Save**.
   The app stays in **Testing** mode: only the test users you add can log in, and Google
   does not need to review it.
5. Optional: **Data Access** → **Add or remove scopes** → tick `.../auth/gmail.readonly` → **Update** → **Save**.

## 4. Create the login client and download it

1. Google Auth Platform → **Clients** (older layout: APIs & Services → **Credentials** → **Create credentials** → **OAuth client ID**).
2. **Application type: Desktop app.** Name: `InboxIQ local`. **Create**.
3. Click **Download JSON**.
4. Save that file as:

   ```
   D:\Agentic-Ai\claudeworkspace\inboxiq\server\.secrets\gmail-credentials.json
   ```

   (Create the `.secrets` folder if it isn't there. It is in `.gitignore`, so it never reaches GitHub.
   Treat this file like a password: don't paste it anywhere or share it.)

## 5. Log in once

```powershell
cd D:\Agentic-Ai\claudeworkspace\inboxiq\server
npm run gmail:auth
```

A browser tab opens (or copy the printed link). Choose your account.

- Google shows **"Google hasn't verified this app"**. That's normal for your own test app: click
  **Continue**.
- Tick the **"Read your email messages and settings"** box, then **Continue**.
- The tab says "✅ InboxIQ can now READ your Gmail". The token is saved in `server/.secrets/gmail-token.json`.

**Every 7 days** the login expires (Google's rule for apps in Testing mode). When the import
says `invalid_grant`, just run `npm run gmail:auth` again.

## 6. Import

Make sure Ollama is running (the tray app), then:

```powershell
npm run gmail:import                    # last 3 days, up to 10 emails
npm run gmail:import -- --days 7 --max 20
```

Each email takes ~40–100 seconds on this laptop. Running it again skips emails that were already imported.

## Remove access any time

<https://myaccount.google.com/permissions> → **InboxIQ** → **Remove access**. Then delete the
`server/.secrets` folder.
