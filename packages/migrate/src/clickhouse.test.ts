import { describe, expect, it } from "vitest";
import { clickHouseTarget, splitStatements } from "./clickhouse.ts";
import { checksum, migrate } from "./migrate.ts";

describe("splitStatements", () => {
  it("splits on semicolons at line ends and drops comment lines", () => {
    const sql = "-- header\nCREATE DATABASE IF NOT EXISTS logbeam;\n\nCREATE TABLE t\n(\n  a String -- inline stays\n)\nENGINE = Memory;\n";
    expect(splitStatements(sql)).toEqual(["CREATE DATABASE IF NOT EXISTS logbeam", "CREATE TABLE t\n(\n  a String -- inline stays\n)\nENGINE = Memory"]);
  });
});

describe("clickHouseTarget", () => {
  it("runs each statement, records the file with parameters, and skips it next time", async () => {
    const recorded: { name: string; checksum: string }[] = [];
    const bodies: string[] = [];
    const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input));
      const body = String(init?.body);
      bodies.push(body);
      expect((init?.headers as Record<string, string>).authorization).toBe(`Basic ${btoa("admin:pw")}`);
      if (body.startsWith("SELECT name, checksum")) return new Response(recorded.map((r) => JSON.stringify(r)).join("\n"));
      if (body.startsWith("INSERT INTO logbeam.schema_migrations")) recorded.push({ name: url.searchParams.get("param_name")!, checksum: url.searchParams.get("param_checksum")! });
      return new Response("");
    }) as typeof fetch;
    const target = clickHouseTarget({ url: "https://ch.example.com:8443/", user: "admin", password: "pw" }, fetchImpl);
    const sql = "CREATE TABLE IF NOT EXISTS logbeam.a (x String) ENGINE = Memory;\nCREATE TABLE IF NOT EXISTS logbeam.b (x String) ENGINE = Memory;\n";
    const files = [{ name: "001_ab.sql", sql, checksum: checksum(sql) }];
    expect((await migrate(target, files)).applied).toEqual(["001_ab.sql"]);
    expect(recorded).toEqual([{ name: "001_ab.sql", checksum: checksum(sql) }]);
    expect(bodies.filter((b) => b.startsWith("CREATE TABLE IF NOT EXISTS logbeam.a") || b.startsWith("CREATE TABLE IF NOT EXISTS logbeam.b"))).toHaveLength(2);
    expect((await migrate(target, files)).applied).toEqual([]);
  });
  it("reports ClickHouse's error and records nothing", async () => {
    const fetchImpl = (async (_i: string | URL | Request, init?: RequestInit) =>
      String(init?.body).startsWith("SELECT") ? new Response("") : String(init?.body).startsWith("BROKEN") ? new Response("Syntax error", { status: 400 }) : new Response("")) as typeof fetch;
    const target = clickHouseTarget({ url: "http://ch", user: "u", password: "p" }, fetchImpl);
    await expect(migrate(target, [{ name: "001_x.sql", sql: "BROKEN;", checksum: "c" }])).rejects.toThrow(/001_x.sql failed: ClickHouse answered 400: Syntax error/);
  });
});
