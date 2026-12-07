import type { Plan } from "./plans";
import type { BillingStatus } from "./service";
import type { UsageReport } from "./usage";

/** The quota emails promised in docs/spec/v1.md section 5: at 80% and at 100% of the monthly limit. */
export type AlertThreshold = 80 | 100;

export interface UsageAlert {
  workspaceId: string;
  threshold: AlertThreshold;
  usage: UsageReport;
  /** The metering month the alert is about. */
  period: { start: Date; end: Date };
  plan: Plan;
}

/** Remembers which alerts went out, so each one is sent at most once per workspace and month. */
export interface UsageAlertStore {
  /** Records the alert as sent. False when it already was. */
  claim(workspaceId: string, periodStart: Date, threshold: AlertThreshold): Promise<boolean>;
  /** Forgets a claim whose email could not be sent, so the next check retries it. */
  release(workspaceId: string, periodStart: Date, threshold: AlertThreshold): Promise<void>;
}

/** Delivers an alert to the workspace's owners. Throws when it could not. */
export interface UsageAlertNotifier {
  send(alert: UsageAlert): Promise<void>;
}

export interface UsageAlertsDeps {
  /** Usually billing.getStatus. */
  status(workspaceId: string): Promise<BillingStatus>;
  store: UsageAlertStore;
  notifier: UsageAlertNotifier;
  /** Workspaces to check in a full run (those with a subscription row). */
  workspaces(): Promise<string[]>;
  onError?: (err: unknown, workspaceId: string) => void;
}

export type AlertOutcome = "none" | "sent" | "already_sent" | "failed";

/** Which alert the usage calls for: 100 once at the limit (still collecting up to the hard cap), 80 from the warning level. */
function thresholdFor(status: BillingStatus): AlertThreshold | null {
  // No plan (lapsed trial, no free tier) means a limit of 0: every workspace would look "over". Nothing to warn about.
  if (!status.entitlement.plan || status.usage.limit <= 0) return null;
  switch (status.usage.level) {
    case "ok":
      return null;
    case "warning":
      return 80;
    case "over":
    case "blocked":
      return 100;
  }
}

export function createUsageAlerts(deps: UsageAlertsDeps) {
  const onError = deps.onError ?? (() => {});

  async function checkWorkspace(workspaceId: string, known?: BillingStatus): Promise<AlertOutcome> {
    try {
      const status = known ?? (await deps.status(workspaceId));
      const threshold = thresholdFor(status);
      if (!threshold || !status.entitlement.plan) return "none";
      const periodStart = status.period.start;
      if (!(await deps.store.claim(workspaceId, periodStart, threshold))) return "already_sent";
      try {
        await deps.notifier.send({ workspaceId, threshold, usage: status.usage, period: status.period, plan: status.entitlement.plan });
      } catch (err) {
        await deps.store.release(workspaceId, periodStart, threshold);
        throw err;
      }
      // Past 100% the 80% alert would only be stale news: mark it done too.
      if (threshold === 100) await deps.store.claim(workspaceId, periodStart, 80);
      return "sent";
    } catch (err) {
      onError(err, workspaceId);
      return "failed";
    }
  }

  return {
    /** Sends the alert this workspace's usage calls for, if it has not gone out this month. Never throws. */
    checkWorkspace,

    /** Checks every workspace one at a time. Meant for an hourly job. */
    async run(): Promise<{ checked: number; sent: number; failed: number }> {
      const ids = await deps.workspaces();
      const tally = { checked: 0, sent: 0, failed: 0 };
      for (const id of ids) {
        const outcome = await checkWorkspace(id);
        tally.checked++;
        if (outcome === "sent") tally.sent++;
        if (outcome === "failed") tally.failed++;
      }
      return tally;
    },
  };
}

export type UsageAlerts = ReturnType<typeof createUsageAlerts>;

/** In-memory UsageAlertStore for tests and demo mode. */
export function createMemoryUsageAlertStore(): UsageAlertStore {
  const sent = new Set<string>();
  const key = (w: string, p: Date, t: AlertThreshold) => `${w}|${p.toISOString()}|${t}`;
  return {
    async claim(w, p, t) {
      if (sent.has(key(w, p, t))) return false;
      sent.add(key(w, p, t));
      return true;
    },
    async release(w, p, t) {
      sent.delete(key(w, p, t));
    },
  };
}
