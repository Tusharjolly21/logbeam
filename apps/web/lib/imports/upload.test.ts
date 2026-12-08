import { describe, expect, it } from "vitest";
import { uploadOutcome } from "./upload";

describe("uploadOutcome", () => {
  it("reports success", () => {
    expect(uploadOutcome(200, '{"status":"done","rows_imported":5}')).toEqual({ ok: true, message: "Import finished." });
  });
  it("shows importd's own message once the import has started", () => {
    expect(uploadOutcome(422, '{"status":"failed","error":"This does not look like an Umami events export."}')).toEqual({
      ok: false,
      message: "This does not look like an Umami events export.",
    });
  });
  it("turns error codes into sentences, never showing the code", () => {
    expect(uploadOutcome(401, '{"error":"invalid_token"}').message).toMatch(/expired/);
    expect(uploadOutcome(409, '{"error":"import_running"}').message).toMatch(/still running/);
    expect(uploadOutcome(409, '{"error":"import_not_waiting"}').message).toMatch(/already used/);
    expect(uploadOutcome(503, '{"error":"toString"}').message).toMatch(/did not answer/);
  });
  it("handles a too-large body refused before importd, and lost connections", () => {
    expect(uploadOutcome(413, "<html>Payload Too Large</html>").message).toMatch(/95 MB/);
    expect(uploadOutcome(0, "").message).toMatch(/could not reach/);
  });
});
