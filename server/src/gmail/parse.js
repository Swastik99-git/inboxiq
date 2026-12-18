// Pure helpers that turn a Gmail API message into { from, subject, date, body }.
// No network here, so every function is easy to test with made-up data.
//
// A Gmail message is a tree of "parts" (MIME). A simple email has one part;
// most real emails have both a text/plain and a text/html version, and
// attachments are parts too. Bodies are base64url-encoded.

/** Reads one header (case-insensitive), e.g. "Subject". */
export function headerValue(headers = [], name) {
  const h = headers.find((x) => x.name?.toLowerCase() === name.toLowerCase());
  return h?.value ?? "";
}

/** Gmail uses base64url (- and _ instead of + and /). Node can decode it directly. */
export function decodeBase64Url(data = "") {
  return Buffer.from(data, "base64url").toString("utf8");
}

/** Depth-first search for the first part with this mimeType that has data (skips attachments). */
export function findPart(part, mimeType) {
  if (!part) return null;
  if (part.mimeType === mimeType && part.body?.data && !part.filename) return part;
  for (const child of part.parts ?? []) {
    const found = findPart(child, mimeType);
    if (found) return found;
  }
  return null;
}

/** Very small HTML → text: drops <style>/<script>, turns breaks into new lines, strips tags, decodes common entities. */
export function htmlToText(html = "") {
  return html
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

/** Tidies text and cuts it to maxChars, because long emails slow down a small local model. */
export function cleanBody(text = "", maxChars = 6000) {
  const tidy = text
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return tidy.length > maxChars ? `${tidy.slice(0, maxChars)}\n[...email shortened by InboxIQ]` : tidy;
}

/** Gmail API message (format: "full") → the email fields InboxIQ needs. */
export function parseGmailMessage(message, { maxChars = 6000 } = {}) {
  const payload = message.payload ?? {};
  const headers = payload.headers ?? [];

  const plain = findPart(payload, "text/plain");
  const html = plain ? null : findPart(payload, "text/html");
  const raw = plain ? decodeBase64Url(plain.body.data) : html ? htmlToText(decodeBase64Url(html.body.data)) : "";
  // Some emails (e.g. image-only) have no text at all: fall back to Gmail's short preview.
  const body = cleanBody(raw || message.snippet || "", maxChars);

  const internal = Number(message.internalDate); // milliseconds since 1970, set by Gmail
  return {
    gmailId: message.id,
    from: headerValue(headers, "From").slice(0, 320),
    subject: headerValue(headers, "Subject").slice(0, 300),
    date: Number.isFinite(internal) ? new Date(internal) : null,
    body,
  };
}
