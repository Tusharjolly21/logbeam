import type { EmailMessage, SendResult } from "./types";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LINE_BREAK = /[\r\n]/;
// One https URL with nothing that could end the header or the <...> around it.
const UNSUBSCRIBE_RE = /^https:\/\/[^\s<>]{1,2000}$/;
const CATEGORY_RE = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * Returns why a message must not be sent, or null when it is fine. Rejects line breaks in header fields,
 * so user-supplied text can never inject extra headers such as Bcc.
 */
export function validateMessage(m: EmailMessage): string | null {
  if (!EMAIL_RE.test(m.to) || m.to.length > 254) return "recipient is not a single email address";
  if (m.replyTo !== undefined && (!EMAIL_RE.test(m.replyTo) || m.replyTo.length > 254)) return "reply-to is not a single email address";
  if (!m.subject.trim() || LINE_BREAK.test(m.subject) || m.subject.length > 200) return "subject must be one non-empty line";
  if (!m.text.trim()) return "text body is empty";
  if (m.category !== undefined && !CATEGORY_RE.test(m.category)) return "category must be letters, digits, _ or -";
  if (m.idempotencyKey !== undefined && (!m.idempotencyKey || m.idempotencyKey.length > 256 || LINE_BREAK.test(m.idempotencyKey))) {
    return "idempotency key must be 1 to 256 characters on one line";
  }
  if (m.unsubscribeUrl !== undefined && !UNSUBSCRIBE_RE.test(m.unsubscribeUrl)) return "unsubscribe link must be one https URL";
  return null;
}

export const invalid = (message: string): SendResult => ({ ok: false, error: "invalid_message", message });
