import type { ClickHouseClient } from "../clickhouse-client";
import type { ImportedEventRemover } from "./types";

/**
 * Deletes an import's rows with `ALTER TABLE events DELETE`, a background mutation, so they disappear
 * from reports shortly after the call returns. Needs the same ALTER DELETE grant as the retention job.
 */
export class ClickHouseImportRemover implements ImportedEventRemover {
  constructor(private readonly client: ClickHouseClient) {}

  async removeImport(siteId: string, importId: string): Promise<void> {
    if (!importId) throw new Error("an import id is required: an empty one would match every collected event");
    await this.client.command({
      query: "ALTER TABLE events DELETE WHERE site_id = {site:String} AND import_id = {imp:String}",
      query_params: { site: siteId, imp: importId },
    });
  }
}
