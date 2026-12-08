import { MemoryPersons } from "../persons/memory";
import type { StoredEvent } from "../stats/memory";
import { parseProps } from "../stats/props";
import type { DeleteCounts, PrivacyStore, Subject, SubjectEvent, SubjectScope } from "./types";

/**
 * The same rules as the ClickHouse store over an in-memory event list, for tests and demo mode. Links and
 * traits are worked out from the events, so deleting the events deletes them too.
 */
export class MemoryPrivacy implements PrivacyStore {
  constructor(private readonly rows: StoredEvent[]) {}

  private matches(e: StoredEvent, siteId: string, scope: SubjectScope): boolean {
    return e.site_id === siteId && (scope.visitorIds.includes(e.visitor_id) || (scope.userId !== null && scope.userId !== "" && e.user_id === scope.userId));
  }

  private persons() {
    return new MemoryPersons(this.rows);
  }

  async scope(siteId: string, subject: Subject): Promise<SubjectScope> {
    if (subject.kind === "visitor") return { visitorIds: [subject.id], userId: null };
    const person = await this.persons().get(siteId, subject.id);
    const ids = new Set(person?.devices.map((d) => d.visitorId) ?? []);
    ids.add(`user:${subject.id}`);
    return { visitorIds: [...ids].sort(), userId: subject.id };
  }

  async events(siteId: string, scope: SubjectScope, limit: number): Promise<SubjectEvent[]> {
    const oldest = new Map<string, StoredEvent>();
    for (const e of this.rows) {
      if (!this.matches(e, siteId, scope)) continue;
      const had = oldest.get(e.event_id);
      if (!had || Date.parse(e.ts) < Date.parse(had.ts)) oldest.set(e.event_id, e);
    }
    return [...oldest.values()]
      .sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts) || (a.event_id < b.event_id ? -1 : 1))
      .slice(0, limit)
      .map((e) => ({
        event_id: e.event_id,
        ts: new Date(Date.parse(e.ts)).toISOString(),
        type: e.type,
        name: e.name,
        host: e.host,
        path: e.path,
        referrer: e.referrer,
        utm: e.utm,
        country: e.country,
        device: e.device,
        browser: e.browser,
        os: e.os,
        visitor_id: e.visitor_id,
        session_id: "",
        user_id: e.user_id ?? "",
        props: parseProps(e.props),
      }));
  }

  async traits(siteId: string, scope: SubjectScope): Promise<Record<string, unknown>> {
    if (!scope.userId) return {};
    return (await this.persons().get(siteId, scope.userId))?.properties ?? {};
  }

  async delete(siteId: string, scope: SubjectScope): Promise<DeleteCounts> {
    const persons = this.persons();
    let links = 0;
    for (const v of scope.visitorIds) if ((await persons.personOf(siteId, v)) !== null) links++;
    const traits = Object.keys(await this.traits(siteId, scope)).length;
    const before = this.rows.length;
    for (let i = this.rows.length - 1; i >= 0; i--) if (this.matches(this.rows[i]!, siteId, scope)) this.rows.splice(i, 1);
    return { events: before - this.rows.length, links, traits };
  }
}
