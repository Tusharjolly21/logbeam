import type { IconName } from "../marketing/content";
import { normalizeEmail } from "../waitlist/core";

/** What a message is about. The form shows these as a choice; the subject line of the email names it. */
export const CONTACT_TOPICS = [
  { id: "support", label: "Help with LogBeam", icon: "help" },
  { id: "billing", label: "Billing or a refund", icon: "card" },
  { id: "sales", label: "Before you start", icon: "bulb" },
  { id: "privacy", label: "Privacy or a data request", icon: "shield" },
  { id: "other", label: "Something else", icon: "mail" },
] as const satisfies readonly { id: string; label: string; icon: IconName }[];

export type ContactTopic = (typeof CONTACT_TOPICS)[number]["id"];

export const MAX_NAME_LENGTH = 100;
export const MIN_MESSAGE_LENGTH = 20;
export const MAX_MESSAGE_LENGTH = 5000;
/** More links than this is how most form spam looks; a real question rarely needs them. */
export const MAX_LINKS = 3;
/** A person needs longer than this to read the form and type a question. Faster is a script. */
export const MIN_FILL_MS = 3000;
/** The hidden field real people never see or fill. */
export const HONEYPOT_FIELD = "website";

/** A message that passed every check, ready to email. */
export interface ContactMessage {
  name: string;
  email: string;
  topic: ContactTopic;
  message: string;
}

export type ContactField = "email" | "message";
export type ParseResult = { ok: true; value: ContactMessage } | { ok: false; field: ContactField; error: string };

const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const LINK = /\bhttps?:\/\/|\bwww\./gi;

/** One line of text: no control characters or line breaks (it goes into the email's subject), squeezed spaces. */
export function oneLine(raw: unknown, max: number): string {
  if (typeof raw !== "string") return "";
  return raw.replace(CONTROL, " ").replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ").trim().slice(0, max);
}

/** The message body: line breaks kept (as \n), other control characters dropped, outer space trimmed. */
export function messageText(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/\r\n?/g, "\n").replace(CONTROL, "").trim();
}

export function isTopic(raw: unknown): raw is ContactTopic {
  return CONTACT_TOPICS.some((t) => t.id === raw);
}

export function topicLabel(topic: ContactTopic): string {
  return CONTACT_TOPICS.find((t) => t.id === topic)!.label;
}

/** Checks what the visitor typed. Unknown topics fall back to "other" rather than failing a real question. */
export function parseContact(input: { name: unknown; email: unknown; topic: unknown; message: unknown }): ParseResult {
  const email = normalizeEmail(input.email);
  if (!email) return { ok: false, field: "email", error: "Enter a valid email address, so we can reply." };
  const message = messageText(input.message);
  if (message.length < MIN_MESSAGE_LENGTH) return { ok: false, field: "message", error: `Tell us a little more: at least ${MIN_MESSAGE_LENGTH} characters.` };
  if (message.length > MAX_MESSAGE_LENGTH) return { ok: false, field: "message", error: `Please keep it under ${MAX_MESSAGE_LENGTH.toLocaleString("en-US")} characters.` };
  if ((message.match(LINK) ?? []).length > MAX_LINKS) return { ok: false, field: "message", error: `Please include no more than ${MAX_LINKS} links.` };
  return {
    ok: true,
    value: { name: oneLine(input.name, MAX_NAME_LENGTH), email, topic: isTopic(input.topic) ? input.topic : "other", message },
  };
}

/**
 * Signs a bot leaves that a person does not: the hidden field filled in, or the form sent faster than anyone
 * could type. Such sends get the normal "sent" answer, so the bot learns nothing, and no email goes out.
 */
export function looksAutomated(input: { honeypot: unknown; startedAt: unknown; now: number }): boolean {
  if (typeof input.honeypot === "string" && input.honeypot.trim() !== "") return true;
  const started = Number(input.startedAt);
  if (!Number.isFinite(started) || started <= 0) return true;
  const elapsed = input.now - started;
  return elapsed < MIN_FILL_MS || elapsed > 24 * 3_600_000;
}
