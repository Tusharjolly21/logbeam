import { afterEach, describe, expect, it } from "vitest";
import { currentPool, poolFor } from "./db";

const CONTEXT = Symbol.for("__cloudflare-context__");
const g = globalThis as Record<symbol, unknown>;
const urlOf = (pool: unknown) => (pool as { options: { connectionString: string } }).options.connectionString;

afterEach(() => {
  delete g[CONTEXT];
});

describe("database pools", () => {
  it("shares one pool per URL on Node", () => {
    expect(currentPool("postgres://a/one")).toBe(currentPool("postgres://a/one"));
    expect(currentPool("postgres://a/one")).not.toBe(currentPool("postgres://a/two"));
  });

  it("gives each Cloudflare request its own pool, through Hyperdrive when bound", () => {
    const first = { ctx: {}, env: { HYPERDRIVE: { connectionString: "postgres://hyperdrive/db" } } };
    g[CONTEXT] = first;
    const a = currentPool("postgres://direct/db");
    expect(currentPool("postgres://direct/db")).toBe(a);
    expect(urlOf(a)).toBe("postgres://hyperdrive/db");
    g[CONTEXT] = { ctx: {}, env: first.env };
    expect(currentPool("postgres://direct/db")).not.toBe(a);
  });

  it("uses DATABASE_URL on Cloudflare when Hyperdrive is not bound", () => {
    g[CONTEXT] = { ctx: {}, env: {} };
    expect(urlOf(currentPool("postgres://direct/db"))).toBe("postgres://direct/db");
  });

  it("keeps no connection in the object services hold", () => {
    const db = poolFor("postgres://a/one");
    expect(Object.keys(db).sort()).toEqual(["connect", "query"]);
  });
});
