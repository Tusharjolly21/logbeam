import type { Mailer } from "@logbeam/mailer";
import { looksAutomated, parseContact, type ContactField } from "./core";
import { contactEmail } from "./email";

/** Counts sends per key (the visitor's IP), the shape of @logbeam/auth's Limiter. */
export interface ContactLimiter {
  allow(key: string): boolean | Promise<boolean>;
  fail(key: string): void | Promise<void>;
}

export interface ContactServiceDeps {
  mailer: Mailer;
  /** Every send counts, so one network cannot flood the inbox. */
  limiter: ContactLimiter;
  /** The support inbox. */
  to: string;
  now?: () => Date;
}

export interface ContactInput {
  name: unknown;
  email: unknown;
  topic: unknown;
  message: unknown;
  honeypot: unknown;
  startedAt: unknown;
  ip: string;
}

export type ContactResult =
  | { ok: true }
  | { ok: false; error: "invalid"; field: ContactField; message: string }
  | { ok: false; error: "rate_limited" | "unavailable"; message: string };

export const CONTACT_ERRORS = {
  rate_limited: "Too many messages from this network. Try again in an hour, or email us directly.",
  unavailable: "Your message could not be sent just now. Try again in a minute, or email us directly.",
} as const;

export interface ContactService {
  send(input: ContactInput): Promise<ContactResult>;
}

export function createContactService({ mailer, limiter, to, now = () => new Date() }: ContactServiceDeps): ContactService {
  return {
    async send(input) {
      const at = now();
      // A bot gets the same answer as a person, so it cannot tell what gave it away.
      if (looksAutomated({ honeypot: input.honeypot, startedAt: input.startedAt, now: at.getTime() })) return { ok: true };
      const parsed = parseContact(input);
      if (!parsed.ok) return { ok: false, error: "invalid", field: parsed.field, message: parsed.error };
      if (!(await limiter.allow(input.ip))) return { ok: false, error: "rate_limited", message: CONTACT_ERRORS.rate_limited };
      await limiter.fail(input.ip);
      const sent = await mailer.send(contactEmail(parsed.value, to, at));
      if (!sent.ok) {
        console.error(`[contact] message not sent: ${sent.error}: ${sent.message}`);
        return { ok: false, error: "unavailable", message: CONTACT_ERRORS.unavailable };
      }
      return { ok: true };
    },
  };
}
