import { describe, expect, it } from "vitest";
import { appIdentity } from "./app-identity";

describe("appIdentity", () => {
  it("verifies a known app only when its web addresses are that app's own", () => {
    expect(appIdentity("Claude", ["https://claude.ai/api/mcp/auth_callback"])).toEqual({ kind: "verified", brand: "claude" });
    expect(appIdentity("ChatGPT", ["https://chatgpt.com/connector_platform_oauth_redirect"])).toEqual({ kind: "verified", brand: "chatgpt" });
    expect(appIdentity("Claude", ["https://claude.ai.evil.example/cb"])).toEqual({ kind: "mismatch", claimed: "claude", hosts: ["claude.ai.evil.example"] });
    expect(appIdentity("Claude", ["https://notclaude.ai/cb"])).toMatchObject({ kind: "mismatch" });
  });

  it("trusts addresses on the user's own computer, which nobody else can receive", () => {
    expect(appIdentity("Claude Code", ["http://localhost:51234/callback"])).toEqual({ kind: "verified", brand: "claude" });
    expect(appIdentity("Cursor", ["cursor://anysphere.cursor-retrieval/oauth/callback"])).toEqual({ kind: "verified", brand: "cursor" });
  });

  it("is a mismatch when any registered web address is someone else's", () => {
    expect(appIdentity("Claude", ["https://claude.ai/api/mcp/auth_callback", "https://evil.example/cb"])).toEqual({ kind: "mismatch", claimed: "claude", hosts: ["evil.example"] });
  });

  it("makes no claim for a name it has no logo for", () => {
    expect(appIdentity("My MCP tool", ["https://tool.example/cb"])).toEqual({ kind: "unknown" });
  });
});
