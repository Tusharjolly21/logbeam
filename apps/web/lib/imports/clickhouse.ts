import type { ClickHouseClient } from "../clickhouse-client";
import type { ImportedEventRemover } from "./types";

/**
 * Deletes an import's rows with `ALTER TABLE ... DELETE` on events and imported_daily, background mutations,
 * so they disappear from reports shortly after the call returns. Needs the same ALTER DELETE grant as the
 * retention job, on both tables.
 */
export class ClickHouseImportRemover implements ImportedEventRemover {
  constructor(private readonly client: ClickHouseClient) {}

  async removeImport(siteId: string, importId: string): Promise<void> {
    if (!importId) throw new Error("an import id is required: an empty one would match every collected event");
    for (const table of ["events", "imported_daily"]) {
      await this.client.command({
        query: `ALTER TABLE ${table} DELETE WHERE site_id = {site:String} AND import_id = {imp:String}`,
        query_params: { site: siteId, imp: importId },
      });
    }
  }
}
