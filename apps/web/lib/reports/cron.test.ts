import { describe, expect, it } from "vitest";
import { handleReportsCron } from "./cron";

const tally = { due: 2, sent: 2, alreadySent: 0, noTraffic: 0, failed: 0 };
const run = async () => tally;

describe("handleReportsCron", () => {
  it("does not exist without CRON_SECRET and refuses a wrong secret", async () => {
    expect((await handleReportsCron({ authorization: "Bearer x", secret: undefined, run })).status).toBe(404);
    expect((await handleReportsCron({ authorization: "Bearer nope", secret: "s3cret", run })).status).toBe(401);
    expect((await handleReportsCron({ authorization: null, secret: "s3cret", run })).status).toBe(401);
  });

  it("runs and returns the tally", async () => {
    expect(await handleReportsCron({ authorization: "Bearer s3cret", secret: "s3cret", run })).toEqual({ status: 200, body: tally });
  });

  it("answers 500 when the run throws, so the scheduler marks it failed", async () => {
    const r = await handleReportsCron({ authorization: "Bearer s3cret", secret: "s3cret", run: () => Promise.reject(new Error("db down")) });
    expect(r.status).toBe(500);
  });
});
