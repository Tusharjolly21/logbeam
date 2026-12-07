import { unsubscribeHeaders, type Mailer, type SendError } from "./types";
import { invalid, validateMessage } from "./validate";

export interface ResendConfig {
  apiKey: string;
  /** Sender on a domain verified in Resend, e.g. `LogBeam <hello@logbeam.io>`. */
  from: string;
  baseUrl?: string;
  fetch?: typeof globalThis.fetch;
  /** Abort a request after this long; it then counts as unavailable. */
  timeoutMs?: number;
}

function errorFor(status: number): SendError {
  if (status === 429) return "rate_limited";
  if (status >= 500) return "unavailable";
  return "rejected";
}

/** Resend over its HTTP API (POST /emails). No SDK, so it runs anywhere fetch does. */
export function createResendMailer(cfg: ResendConfig): Mailer {
  const fetch = cfg.fetch ?? globalThis.fetch;
  const url = `${(cfg.baseUrl ?? "https://api.resend.com").replace(/\/+$/, "")}/emails`;
  return {
    kind: "resend",
    async send(m) {
      const problem = validateMessage(m);
      if (problem) return invalid(problem);
      const headers: Record<string, string> = { authorization: `Bearer ${cfg.apiKey}`, "content-type": "application/json" };
      if (m.idempotencyKey) headers["idempotency-key"] = m.idempotencyKey;
      const body = {
        from: cfg.from,
        to: [m.to],
        subject: m.subject,
        text: m.text,
        html: m.html,
        ...(m.replyTo ? { reply_to: m.replyTo } : {}),
        ...(m.category ? { tags: [{ name: "category", value: m.category }] } : {}),
        ...(m.unsubscribeUrl ? { headers: unsubscribeHeaders(m) } : {}),
      };
      let res: Response;
      try {
        res = await fetch(url, { method: "POST", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(cfg.timeoutMs ?? 10_000) });
      } catch (e) {
        return { ok: false, error: "unavailable", message: `Resend request failed: ${e instanceof Error ? e.message : String(e)}` };
      }
      const json = (await res.json().catch(() => ({}))) as { id?: unknown; message?: unknown };
      if (res.ok && typeof json.id === "string") return { ok: true, id: json.id };
      if (res.ok) return { ok: false, error: "unavailable", message: "Resend answered without an email id" };
      return { ok: false, error: errorFor(res.status), message: `Resend ${res.status}: ${typeof json.message === "string" ? json.message : res.statusText}` };
    },
  };
}
