import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { Pool } from "pg";
import { insertEvents } from "./clickhouse";
import { handleCollect, type CollectorDeps, type EventRow } from "./collect";
import { ingestdInsert } from "./ingestd";
import { buildDeps, readConfig } from "./runtime";
import { WriteBuffer } from "./write-buffer";

/** Read cap slightly above the handler's 256 KB limit, so oversized bodies still get a clean 413. */
const MAX_READ = 256 * 1024 + 1;

async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_READ) {
      chunks.push(chunk.subarray(0, chunk.length - (size - MAX_READ)));
      break;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/** Adapts Node's http server to the fetch-style handler, which also runs on Workers. */
export function createHandler(deps: CollectorDeps, opts: { trustProxy?: boolean } = {}) {
  return async (req: IncomingMessage, res: ServerResponse) => {
    try {
      if (req.url === "/healthz") {
        res.writeHead(200, { "content-type": "text/plain" }).end("ok");
        return;
      }
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
      // Without a trusted proxy in front, use the socket address so clients cannot spoof their ip.
      if (!opts.trustProxy) {
        headers.delete("x-forwarded-for");
        headers.delete("cf-connecting-ip");
        headers.set("x-forwarded-for", req.socket.remoteAddress ?? "");
      }
      const method = req.method ?? "GET";
      const body = method === "POST" ? await readBody(req) : undefined;
      const request = new Request(`http://${headers.get("host") ?? "localhost"}${req.url ?? "/"}`, { method, headers, body: body ? new Uint8Array(body) : undefined });
      const response = await handleCollect(request, deps);
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (err) {
      console.error("collector error", err);
      if (!res.headersSent) res.writeHead(500, { "content-type": "application/json" });
      res.end('{"error":"internal"}');
    }
  };
}

// Run directly: node --experimental-strip-types src/server.ts (or via `pnpm start`).
if (import.meta.url === `file://${process.argv[1]}`) {
  const cfg = readConfig();
  const pool = new Pool({ connectionString: cfg.databaseUrl, max: 5 });
  // Rows are batched in memory and retried while ClickHouse is unreachable (write-buffer.ts), through the Go
  // ingestion service when INGESTD_URL is set, else straight into ClickHouse.
  const insert = cfg.ingestd ? ingestdInsert(cfg.ingestd) : (rows: EventRow[]) => insertEvents(cfg.clickhouse, rows);
  const buffer = new WriteBuffer({ insert });
  const server = createServer(createHandler({ ...buildDeps(cfg, pool), enqueue: buffer.enqueue }, { trustProxy: process.env.LOGBEAM_TRUST_PROXY === "1" }));
  server.listen(cfg.port, () => console.log(`collector listening on :${cfg.port}${cfg.billing ? " (plan limits on)" : ""}`));
  // Stop taking requests, write out the buffered rows, then close the database pool.
  const stop = () => server.close(() => void buffer.close().then(() => pool.end()).then(() => process.exit(0)));
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
}
