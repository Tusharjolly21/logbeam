import type { SecretBox } from "@logbeam/sites";
import { describe, parseDestination } from "./destination";
import type { WarehouseExport, WarehouseStore } from "./types";
import { cleanError, type FileWriter } from "./writer";

export interface SetupDeps {
  store: Pick<WarehouseStore, "save">;
  writer: Pick<FileWriter, "check">;
  /** Null when LOGBEAM_SECRETS_KEY is not set: exports cannot be set up. */
  box: SecretBox | null;
}

/** `input`: the parser refused a field; `keys`: the check write failed. Both are the person's to fix. */
export type SetupResult = { ok: true; export: WarehouseExport } | { ok: false; reason: "input" | "keys" | "no_secrets_key"; error: string };

/**
 * Sets up or replaces a site's export, for the API and the dashboard alike: checks the input, writes a small check
 * file with the keys so a typo shows now rather than at night, then saves the destination with the secret sealed.
 */
export async function setUpExport({ store, writer, box }: SetupDeps, siteId: string, body: Record<string, unknown>): Promise<SetupResult> {
  const parsed = parseDestination(body);
  if (!parsed.ok) return { ok: false, reason: "input", error: parsed.error };
  if (!box) return { ok: false, reason: "no_secrets_key", error: "Warehouse export needs LOGBEAM_SECRETS_KEY on this server." };
  const { secretAccessKey, ...destination } = parsed.value;
  try {
    await writer.check(destination, secretAccessKey);
  } catch (err) {
    return { ok: false, reason: "keys", error: `LogBeam could not write to ${describe(destination)} with these keys: ${cleanError(err, secretAccessKey, destination.accessKeyId)}` };
  }
  return { ok: true, export: await store.save(siteId, destination, box.seal(secretAccessKey)) };
}
