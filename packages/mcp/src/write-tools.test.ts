import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { describe, expect, it, vi } from "vitest";
import { createMcpHandler, SITE_NOT_FOUND, type AnalyticsWriter } from "./index";
import { fakeAuth, fakeReader, fakeSites, fakeWriter, PRINCIPAL, SECRET, type Write } from "./fakes.test-helpers";

const READ = "analytics:read";
const WRITE = "analytics:write";
const NOTES = "notes:write";

async function setup(scopes: string[], writer?: AnalyticsWriter) {
  const writes: Write[] = [];
  const logger = { error: vi.fn() };
  const handler = createMcpHandler({
    auth: fakeAuth({ ...PRINCIPAL, scopes }),
    reader: fakeReader(),
    writer: writer ?? fakeWriter(writes),
    sites: fakeSites,
    logger,
  });
  const client = new Client({ name: "test", version: "1" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL("https://app.logbeam.io/api/mcp"), {
      requestInit: { headers: { authorization: `Bearer ${SECRET}` } },
      fetch: (input, init) => handler(new Request(input, init)),
    }),
  );
  const call = async (name: string, args: Record<string, unknown>) => {
    const r = await client.callTool({ name, arguments: args });
    return { r, data: r.structuredContent as Record<string, any> };
  };
  const names = async () => (await client.listTools()).tools.map((t) => t.name);
  return { client, writes, call, names, logger };
}

describe("tools per scope", () => {
  it("a read and add token gets every read tool plus the three that add", async () => {
    const { client, names } = await setup([READ, WRITE]);
    const all = await names();
    expect(all).toEqual(expect.arrayContaining(["get_traffic_overview", "get_notes", "create_goal", "create_funnel", "add_note"]));
    expect(all.some((n) => /delete|remove|update|edit/.test(n))).toBe(false);
    const { tools } = await client.listTools();
    for (const t of tools.filter((t) => !t.name.startsWith("get_") && t.name !== "list_sites")) {
      expect(t.annotations, t.name).toMatchObject({ readOnlyHint: false, destructiveHint: false });
    }
    expect(client.getInstructions()).toContain("ask the user before adding");
  });

  it("a notes-only token can list its sites and add notes, and read nothing else", async () => {
    const { client, names } = await setup([NOTES]);
    expect((await names()).sort()).toEqual(["add_note", "list_sites"]);
    expect(client.getInstructions()).not.toContain("get_traffic_overview");
  });

  it("a read token cannot add anything", async () => {
    const { call, writes } = await setup([READ]);
    const { r } = await call("create_goal", { site_id: "s1", kind: "page", match: "/pricing" });
    expect(r.isError).toBe(true);
    expect(writes).toEqual([]);
  });
});

describe("create_goal", () => {
  it("adds a goal to an allowed site and answers with it", async () => {
    const { call, writes } = await setup([READ, WRITE]);
    const { data } = await call("create_goal", { site_id: "s1", kind: "page", match: "/pricing", name: "Saw pricing" });
    expect(writes).toEqual([{ method: "createGoal", siteId: "s1", input: { kind: "page", match: "/pricing", name: "Saw pricing" } }]);
    expect(data).toEqual({ goal: { goal_id: "g9", name: "Saw pricing", kind: "page", match: "/pricing" } });
  });

  it("passes the dashboard's own error back, and refuses other sites without writing", async () => {
    const { call, writes } = await setup([READ, WRITE]);
    const dup = await call("create_goal", { site_id: "s1", kind: "page", match: "/taken" });
    expect(dup.r).toMatchObject({ isError: true, content: [{ type: "text", text: "A goal for this already exists." }] });
    const other = await call("create_goal", { site_id: "s3", kind: "page", match: "/x" });
    expect(other.r.content).toEqual([{ type: "text", text: SITE_NOT_FOUND }]);
    expect(writes).toHaveLength(1);
  });

  it("rejects malformed input before it reaches the app", async () => {
    const { call, writes } = await setup([READ, WRITE]);
    expect((await call("create_goal", { site_id: "s1", kind: "visit", match: "/x" })).r.isError).toBe(true);
    expect((await call("create_goal", { site_id: "s1", kind: "page", match: "x".repeat(201) })).r.isError).toBe(true);
    expect(writes).toEqual([]);
  });

  it("hides a failing store behind a short message and logs it", async () => {
    const broken: AnalyticsWriter = { ...fakeWriter(), createGoal: async () => { throw new Error("connection refused at 10.0.0.5"); } };
    const { call, logger } = await setup([READ, WRITE], broken);
    const { r } = await call("create_goal", { site_id: "s1", kind: "event", match: "signup" });
    expect(r).toMatchObject({ isError: true, content: [{ type: "text", text: "LogBeam could not save this right now. Try again in a moment." }] });
    expect(logger.error).toHaveBeenCalledWith("mcp tool failed", expect.objectContaining({ tool: "create_goal", siteId: "s1" }));
  });
});

describe("create_funnel", () => {
  it("adds a funnel with its steps in order", async () => {
    const { call, writes } = await setup([READ, WRITE]);
    const steps = [{ kind: "page", match: "/pricing" }, { kind: "event", match: "signup", name: "Signed up" }];
    const { data } = await call("create_funnel", { site_id: "s2", name: "Signup", steps });
    expect(writes[0]).toEqual({ method: "createFunnel", siteId: "s2", input: { name: "Signup", steps } });
    expect(data.funnel).toEqual({ funnel_id: "f9", name: "Signup", window_days: 1, steps: [{ kind: "page", match: "/pricing", name: "/pricing" }, { kind: "event", match: "signup", name: "Signed up" }] });
  });

  it("passes a completion window through and refuses one past 30 days", async () => {
    const { call, writes } = await setup([READ, WRITE]);
    const steps = [{ kind: "page", match: "/pricing" }, { kind: "event", match: "signup" }];
    const { data } = await call("create_funnel", { site_id: "s2", name: "Week", steps, window_days: 7 });
    expect(writes[0]).toMatchObject({ input: { windowDays: 7 } });
    expect(data.funnel).toMatchObject({ window_days: 7 });
    expect((await call("create_funnel", { site_id: "s2", name: "Long", steps, window_days: 31 })).r.isError).toBe(true);
    expect(writes).toHaveLength(1);
  });

  it("needs 2 to 8 steps", async () => {
    const { call, writes } = await setup([READ, WRITE]);
    const step = { kind: "page", match: "/a" };
    expect((await call("create_funnel", { site_id: "s1", name: "x", steps: [step] })).r.isError).toBe(true);
    expect((await call("create_funnel", { site_id: "s1", name: "x", steps: Array(9).fill(step) })).r.isError).toBe(true);
    expect(writes).toEqual([]);
  });
});

describe("notes", () => {
  it("get_notes lists the notes of the window", async () => {
    const { data } = await (await setup([READ])).call("get_notes", { site_id: "s1", period: "30d" });
    expect(data.notes).toEqual([{ note_id: "n1", day: "2026-12-01", text: "Launched on Product Hunt" }]);
  });

  it("add_note pins a note and says when it already existed", async () => {
    const { call, writes } = await setup([NOTES]);
    const first = await call("add_note", { site_id: "s1", text: "Deployed v2.3", day: "2026-12-03" });
    expect(first.data).toEqual({ note: { note_id: "n9", day: "2026-12-03", text: "Deployed v2.3" }, already_existed: false });
    const again = await call("add_note", { site_id: "s1", text: "again" });
    expect(again.data.already_existed).toBe(true);
    expect(writes[1]).toEqual({ method: "addNote", siteId: "s1", input: { text: "again", day: undefined } });
  });

  it("add_note checks the day format and the length", async () => {
    const { call, writes } = await setup([READ, WRITE]);
    expect((await call("add_note", { site_id: "s1", text: "x", day: "3 Dec" })).r.isError).toBe(true);
    expect((await call("add_note", { site_id: "s1", text: "x".repeat(281) })).r.isError).toBe(true);
    expect((await call("add_note", { site_id: "s3", text: "x" })).r.content).toEqual([{ type: "text", text: SITE_NOT_FOUND }]);
    expect(writes).toEqual([]);
  });
});
