import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import worker, { HOURLY, JOBS, runJob, type CronEnv } from "./index";

function env(status = 200, secret: string | undefined = "s3cret") {
  const calls: Request[] = [];
  const e: CronEnv = {
    CRON_SECRET: secret,
    WEB: {
      fetch: async (req) => {
        calls.push(req);
        return new Response(JSON.stringify({ ok: status === 200 }), { status });
      },
    },
  };
  return { e, calls };
}

describe("cron Worker", () => {
  it("posts to the job's route with the secret", async () => {
    const { e, calls } = env();
    await worker.scheduled({ cron: "5 3 * * *" }, e);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.method).toBe("POST");
    expect(new URL(calls[0]!.url).pathname).toBe("/api/cron/retention");
    expect(calls[0]!.headers.get("authorization")).toBe("Bearer s3cret");
  });

  it("runs every job of a shared schedule, even after one fails, then fails the run", async () => {
    const calls: string[] = [];
    const e: CronEnv = {
      CRON_SECRET: "s3cret",
      WEB: {
        fetch: async (req) => {
          const path = new URL(req.url).pathname;
          calls.push(path);
          return new Response("{}", { status: path.endsWith("traffic-alerts") ? 500 : 200 });
        },
      },
    };
    await expect(worker.scheduled({ cron: HOURLY }, e)).rejects.toThrow(/traffic-alerts answered 500/);
    expect(calls).toEqual(["/api/cron/usage-alerts", "/api/cron/email-reports", "/api/cron/warehouse-export", "/api/cron/traffic-alerts", "/api/cron/site-health"]);
  });

  it("fails the run when the route fails, so Cloudflare shows it", async () => {
    await expect(runJob("/api/cron/usage-alerts", env(500).e)).rejects.toThrow(/answered 500/);
    await expect(runJob("/api/cron/usage-alerts", env(200, "").e)).rejects.toThrow(/CRON_SECRET/);
    await expect(worker.scheduled({ cron: "* * * * *" }, env().e)).rejects.toThrow(/no job/);
  });

  it("wakes the databases at most once an hour: every schedule runs in the same minute of the hour", () => {
    expect(new Set(Object.keys(JOBS).map((cron) => cron.split(" ")[0]))).toEqual(new Set(["5"]));
    expect(Object.keys(JOBS).every((cron) => /^\d+ /.test(cron))).toBe(true);
  });

  it("has a job for every schedule in wrangler.jsonc, and the other way round", () => {
    const config = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");
    const crons = JSON.parse(config.replace(/^\s*\/\/.*$/gm, "")).triggers.crons as string[];
    expect([...crons].sort()).toEqual(Object.keys(JOBS).sort());
  });
});
