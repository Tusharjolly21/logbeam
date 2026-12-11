import type { WaitlistEntry, WaitlistStore } from "./types";

/** The waitlist in memory, for demo mode and tests. */
export class MemoryWaitlistStore implements WaitlistStore {
  private readonly entries = new Map<string, WaitlistEntry & { leaveTokenHash: string }>();

  async add(entry: { email: string; source: string; leaveTokenHash: string; createdAt: Date }): Promise<boolean> {
    if (this.entries.has(entry.email)) return false;
    this.entries.set(entry.email, { ...entry });
    return true;
  }

  async removeByLeaveToken(leaveTokenHash: string): Promise<boolean> {
    for (const [email, e] of this.entries) if (e.leaveTokenHash === leaveTokenHash) return this.entries.delete(email);
    return false;
  }

  async count(): Promise<number> {
    return this.entries.size;
  }

  /** Every entry, oldest first. Tests only. */
  list(): WaitlistEntry[] {
    return [...this.entries.values()].map(({ email, source, createdAt }) => ({ email, source, createdAt })).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }
}
