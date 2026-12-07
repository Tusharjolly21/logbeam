# @logbeam/mailer

Transactional email for LogBeam: password resets, email verification, quota warnings, and later invites and digests.
Callers depend on the `Mailer` port, never on a provider.

## Pieces

| Module | Role |
|---|---|
| `types.ts` | `EmailMessage`, `Mailer`, `SendResult`. Mailers never throw; failures come back as `invalid_message`, `rejected`, `rate_limited` or `unavailable`. |
| `validate.ts` | Checks a message before any provider sees it. Line breaks in the recipient, subject or category are refused, so user text cannot inject headers. |
| `resend.ts` | Resend over its HTTP API. Sends `Idempotency-Key` when the message has one. |
| `smtp.ts` | Any SMTP server through nodemailer, for self-hosted instances. |
| `console.ts` | Prints the email, including the full text body, to the server log. The default when nothing is configured. |
| `memory.ts` | Test double with an `outbox`; can be told to fail. |
| `render.ts` | `renderEmail`: the single LogBeam layout (heading, paragraphs, one button, small print) as HTML and text. All text is escaped. |
| `env.ts` | `mailerFromEnv`: picks the provider from env and fails fast on bad config. |

## Configuration

| Env | Meaning |
|---|---|
| `RESEND_API_KEY` | Send through Resend (LogBeam Cloud). The `MAIL_FROM` domain must be verified in Resend. |
| `SMTP_URL` | Send through SMTP instead: `smtp://user:pass@host:587` (STARTTLS) or `smtps://user:pass@host:465`. URL-encode the password. |
| `MAIL_FROM` | Sender, e.g. `LogBeam <hello@logbeam.io>`. Required with either provider. |
| `MAIL_REPLY_TO` | Optional Reply-To for every email. |

Set at most one provider. With neither, emails are printed to the server log, so a self-hosted admin can still copy a reset link.
