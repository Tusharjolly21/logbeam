import type { EmailMessage, Mailer, SendError } from "./types";
import { invalid, validateMessage } from "./validate";

export interface MemoryMailer extends Mailer {
  /** Every accepted message, oldest first. */
  readonly outbox: EmailMessage[];
}

/** Test double: keeps messages in memory. Pass `fail` to make every send fail with that error. */
export function createMemoryMailer(opts: { fail?: Exclude<SendError, "invalid_message"> } = {}): MemoryMailer {
  const outbox: EmailMessage[] = [];
  return {
    kind: "memory",
    outbox,
    async send(m) {
      const problem = validateMessage(m);
      if (problem) return invalid(problem);
      if (opts.fail) return { ok: false, error: opts.fail, message: "memory mailer set to fail" };
      outbox.push(m);
      return { ok: true, id: `mem_${outbox.length}` };
    },
  };
}
