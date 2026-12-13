/**
 * Reads a request body as text, stopping as soon as it passes `maxBytes`. Content-Length alone is not
 * enough: a chunked body has none, and `req.text()` would buffer all of it before any length check.
 * Returns null when the body is larger than allowed (answer 413), having read at most one chunk past
 * the cap. The stream is cancelled so the rest is never pulled in.
 */
export async function readTextCapped(req: Request, maxBytes: number): Promise<string | null> {
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > maxBytes) return null;
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    all.set(c, at);
    at += c.byteLength;
  }
  return new TextDecoder().decode(all);
}
