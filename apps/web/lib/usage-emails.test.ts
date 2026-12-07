import { DEFAULT_CATALOG, type UsageAlert } from "@logbeam/billing";
import { createMemoryMailer } from "@logbeam/mailer";
import { describe, expect, it } from "vitest";
import { createUsageAlertNotifier } from "./usage-emails";

const plan = DEFAULT_CATALOG.plans.find((p) => p.id === "300k")!;
const alert = (threshold: 80 | 100, used: number): UsageAlert => ({
  workspaceId: "w1",
  threshold,
  usage: { used, limit: 300_000, hardCap: 360_000, level: threshold === 80 ? "warning" : "over" },
  period: { start: new Date("2026-12-01T00:00:00Z"), end: new Date("2027-01-01T00:00:00Z") },
  plan,
});

function setup(recipients = ["ana@example.com", "bo@example.com"], fail?: "unavailable") {
  const mailer = createMemoryMailer({ fail });
  const notifier = createUsageAlertNotifier({ mailer, baseUrl: "https://app.logbeam.io", recipients: async () => recipients });
  return { mailer, notifier };
}

describe("usage alert emails", () => {
  it("emails every owner and admin at 80%", async () => {
    const { mailer, notifier } = setup();
    await notifier.send(alert(80, 241_500));
    expect(mailer.outbox.map((m) => m.to)).toEqual(["ana@example.com", "bo@example.com"]);
    const [m] = mailer.outbox;
    expect(m).toMatchObject({ subject: "You have used 80% of your LogBeam events for December", category: "usage_alert" });
    expect(m!.text).toContain("241,500 of the 300,000 events");
    expect(m!.text).toContain("360,000");
    expect(m!.text).toContain("January 1");
    expect(m!.text).toContain("https://app.logbeam.io/billing");
  });

  it("says the limit is reached at 100%", async () => {
    const { mailer, notifier } = setup(["ana@example.com"]);
    await notifier.send(alert(100, 312_000));
    expect(mailer.outbox[0]!.subject).toBe("You have reached your LogBeam event limit for December");
    expect(mailer.outbox[0]!.text).toContain("312,000 of the 300,000 events");
  });

  it("gives each email a stable idempotency key, so a retried run does not double-send", async () => {
    const { mailer, notifier } = setup(["ana@example.com"]);
    await notifier.send(alert(80, 240_000));
    await notifier.send(alert(80, 240_000));
    expect(mailer.outbox[0]!.idempotencyKey).toBe("usage-alert/w1/2026-12/80/ana@example.com");
    expect(mailer.outbox[1]!.idempotencyKey).toBe(mailer.outbox[0]!.idempotencyKey);
  });

  it("throws when the workspace has nobody to email, so the alert is retried later", async () => {
    await expect(setup([]).notifier.send(alert(80, 240_000))).rejects.toThrow(/no recipients/);
  });

  it("throws when sending fails", async () => {
    await expect(setup(["ana@example.com"], "unavailable").notifier.send(alert(80, 240_000))).rejects.toThrow(/unavailable/);
  });
});
