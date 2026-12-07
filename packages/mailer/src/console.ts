import { randomUUID } from "node:crypto";
import type { Mailer } from "./types";
import { invalid, validateMessage } from "./validate";

/**
 * Prints emails instead of sending them: the default when no provider is configured (local development,
 * self-hosted instances without SMTP). The text body is printed in full so reset and verification links work.
 */
export function createConsoleMailer(opts: { from: string; log?: (line: string) => void }): Mailer {
  const log = opts.log ?? ((line: string) => console.info(line));
  return {
    kind: "console",
    async send(m) {
      const problem = validateMessage(m);
      if (problem) return invalid(problem);
      const id = `console_${randomUUID()}`;
      log(
        [`[mail] ${id}`, `From: ${opts.from}`, `To: ${m.to}`, `Subject: ${m.subject}`, m.category ? `Category: ${m.category}` : null, "", m.text]
          .filter((l) => l !== null)
          .join("\n"),
      );
      return { ok: true, id };
    },
  };
}
