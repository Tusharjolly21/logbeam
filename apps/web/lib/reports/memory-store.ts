import { randomToken } from "./token";
import type { ReportFrequency, ReportRecipient, ReportStore, ReportSubscription } from "./types";

/** Who a subscription goes to, when its person can still see the site. The web app reads users and sites for it. */
export type RecipientLookup = (userId: string, siteId: string) => Promise<Omit<ReportRecipient, keyof ReportSubscription> | null>;

/** In-memory ReportStore for tests and demo mode. */
export class MemoryReportStore implements ReportStore {
  private readonly subs = new Map<string, ReportSubscription>();
  private readonly sent = new Set<string>();

  constructor(
    private readonly lookup: RecipientLookup,
    private readonly now: () => Date = () => new Date(),
    private readonly newToken: () => string = randomToken,
  ) {}

  private key = (userId: string, siteId: string, f: ReportFrequency) => `${userId}|${siteId}|${f}`;
  private sendKey = (userId: string, siteId: string, f: ReportFrequency, p: Date) => `${this.key(userId, siteId, f)}|${p.toISOString().slice(0, 10)}`;

  async listForUser(userId: string): Promise<ReportSubscription[]> {
    return [...this.subs.values()].filter((s) => s.userId === userId).map((s) => ({ ...s }));
  }

  async set(userId: string, siteId: string, frequency: ReportFrequency, on: boolean): Promise<void> {
    const k = this.key(userId, siteId, frequency);
    if (!on) this.subs.delete(k);
    else if (!this.subs.has(k)) this.subs.set(k, { userId, siteId, frequency, unsubscribeToken: this.newToken(), createdAt: this.now() });
  }

  async findByToken(token: string): Promise<ReportSubscription | null> {
    const s = [...this.subs.values()].find((x) => x.unsubscribeToken === token);
    return s ? { ...s } : null;
  }

  async removeByToken(token: string): Promise<ReportSubscription | null> {
    const s = await this.findByToken(token);
    if (s) this.subs.delete(this.key(s.userId, s.siteId, s.frequency));
    return s;
  }

  async removeAllForUser(userId: string): Promise<number> {
    let n = 0;
    for (const [k, s] of this.subs) if (s.userId === userId && this.subs.delete(k)) n++;
    return n;
  }

  async recipients(frequency: ReportFrequency): Promise<ReportRecipient[]> {
    const out: ReportRecipient[] = [];
    for (const s of this.subs.values()) {
      if (s.frequency !== frequency) continue;
      const who = await this.lookup(s.userId, s.siteId);
      if (who) out.push({ ...s, ...who });
    }
    return out;
  }

  async claim(userId: string, siteId: string, frequency: ReportFrequency, periodStart: Date): Promise<boolean> {
    const k = this.sendKey(userId, siteId, frequency, periodStart);
    if (this.sent.has(k)) return false;
    this.sent.add(k);
    return true;
  }

  async release(userId: string, siteId: string, frequency: ReportFrequency, periodStart: Date): Promise<void> {
    this.sent.delete(this.sendKey(userId, siteId, frequency, periodStart));
  }

  async prune(before: Date): Promise<void> {
    const day = before.toISOString().slice(0, 10);
    for (const k of this.sent) if (k.slice(k.lastIndexOf("|") + 1) < day) this.sent.delete(k);
  }
}
