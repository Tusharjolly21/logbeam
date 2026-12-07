import { describe, expect, it } from "vitest";
import { setupSnippets } from "./ai-access-snippets";

const base = { secret: "lb_at_abc", mcpUrl: "https://app.logbeam.io/api/mcp", notesUrl: "https://app.logbeam.io/api/v1/notes" };

describe("setup snippets", () => {
  it("gives MCP client setup with the token for read and add tokens", () => {
    for (const access of ["read", "write"] as const) {
      const s = setupSnippets({ ...base, access, siteIds: ["s1"] });
      expect(s.map((x) => x.key)).toEqual(["claude", "cursor", "other"]);
      expect(s[0]!.text).toBe('claude mcp add --transport http logbeam https://app.logbeam.io/api/mcp --header "Authorization: Bearer lb_at_abc"');
      expect(JSON.parse(s[1]!.text).mcpServers.logbeam.headers.Authorization).toBe("Bearer lb_at_abc");
    }
  });

  it("gives a pipeline step and a curl command for notes tokens", () => {
    const [gh, curl] = setupSnippets({ ...base, access: "notes", siteIds: ["s1"] });
    expect(gh!.text).toContain("${{ secrets.LOGBEAM_TOKEN }}");
    expect(gh!.text).not.toContain("lb_at_abc");
    expect(gh!.text).toContain('-d "{\\"text\\": \\"Deployed ${GITHUB_SHA::7}\\"}"');
    expect(curl!.text).toContain("Bearer lb_at_abc");
    expect(curl!.text).toContain(`-d '{"text": "Deployed v2.3"}'`);
  });

  it("names the site when the token has several", () => {
    const [gh, curl] = setupSnippets({ ...base, access: "notes", siteIds: ["s1", "s2"] });
    expect(curl!.text).toContain(`-d '{"site_id": "s1", "text": "Deployed v2.3"}'`);
    expect(gh!.text).toContain('-d "{\\"site_id\\": \\"s1\\", \\"text\\"');
  });
});
