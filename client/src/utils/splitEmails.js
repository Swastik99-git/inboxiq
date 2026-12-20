// "Many emails" paste format: emails separated by a line with only --- on it.
// Optional "From:" and "Subject:" lines at the top of each email are picked up.
//
//   From: hr@acme.example.com
//   Subject: Interview next week
//   Hi, can you do Tuesday?
//   ---
//   Subject: Your application
//   Thanks for applying...

export const BULK_MAX = 20; // same as the server

export function splitEmails(text) {
  return text
    .split(/^\s*-{3,}\s*$/m)
    .map((chunk) => {
      const lines = chunk.trim().split(/\r?\n/);
      const email = { from: "", subject: "" };
      while (lines.length) {
        const m = lines[0].match(/^(from|subject)\s*:\s*(.*)$/i);
        if (!m) break;
        email[m[1].toLowerCase()] = m[2].trim();
        lines.shift();
      }
      return { ...email, body: lines.join("\n").trim() };
    })
    .filter((e) => e.body);
}
