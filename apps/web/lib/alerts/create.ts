import { randomBytes } from "node:crypto";
import type { SecretBox } from "@logbeam/sites";
import { MAX_ALERTS_PER_SITE, type AlertStore, type TrafficAlert } from "./types";
import type { AlertInput } from "./validate";

export type CreateAlertResult = { ok: true; alert: TrafficAlert; signingSecret: string | null } | { ok: false; reason: "limit" | "no_secrets_key"; error: string };

/**
 * Adds a checked alert (parseAlertInput) for the API and the dashboard alike: seals Slack and webhook URLs, keeps only
 * the host to show, and makes a webhook's signing secret, which the caller shows once.
 */
export async function createAlert(store: Pick<AlertStore, "add">, box: SecretBox | null, siteId: string, input: AlertInput): Promise<CreateAlertResult> {
  const { kind, threshold, channel, target } = input;
  if (channel !== "email" && !box) return { ok: false, reason: "no_secrets_key", error: "Slack and webhook alerts need LOGBEAM_SECRETS_KEY on this server. Email alerts work without it." };
  const secret = channel === "webhook" ? `whsec_${randomBytes(24).toString("base64url")}` : null;
  const added = await store.add(siteId, {
    kind,
    threshold,
    channel,
    targetSealed: channel === "email" ? null : box!.seal(target),
    targetHint: channel === "email" ? "" : new URL(target).hostname,
    secretSealed: secret ? box!.seal(secret) : null,
  });
  if (!added.ok) return { ok: false, reason: "limit", error: `This site has ${MAX_ALERTS_PER_SITE} alerts, as many as it can hold.` };
  return { ok: true, alert: added.alert, signingSecret: secret };
}
