import type { AccessLevel } from "@logbeam/access-tokens";

export interface Snippet {
  key: string;
  label: string;
  /** Where the text goes, shown above it. */
  caption: string;
  text: string;
}

export interface SnippetInput {
  access: AccessLevel;
  /** The token, or a placeholder when showing the steps without one. */
  secret: string;
  mcpUrl: string;
  notesUrl: string;
  /** Needed in the note body only when the token has more than one site. */
  siteIds: string[];
}

/** How to use a token: MCP client setup for read and add tokens, a pipeline step for notes-only tokens. */
export function setupSnippets({ access, secret, mcpUrl, notesUrl, siteIds }: SnippetInput): Snippet[] {
  if (access === "notes") {
    const site = siteIds.length > 1 ? `"site_id": "${siteIds[0]}", ` : "";
    return [
      {
        key: "github",
        label: "GitHub Actions",
        caption: "Save the token as a repository secret named LOGBEAM_TOKEN, then add this step after your deploy.",
        text: [
          "- name: Add a LogBeam chart note",
          "  run: |",
          `    curl -fsS -X POST ${notesUrl} \\`,
          '      -H "Authorization: Bearer ${{ secrets.LOGBEAM_TOKEN }}" \\',
          '      -H "Content-Type: application/json" \\',
          `      -d "{${site.replaceAll('"', '\\"')}\\"text\\": \\"Deployed \${GITHUB_SHA::7}\\"}"`,
        ].join("\n"),
      },
      {
        key: "curl",
        label: "Any script",
        caption: "Sends one note for today. Add \"day\": \"YYYY-MM-DD\" for another day. Sending the same note again keeps one.",
        text: [
          `curl -X POST ${notesUrl} \\`,
          `  -H "Authorization: Bearer ${secret}" \\`,
          '  -H "Content-Type: application/json" \\',
          `  -d '{${site}"text": "Deployed v2.3"}'`,
        ].join("\n"),
      },
    ];
  }
  return [
    {
      key: "claude",
      label: "Claude Code",
      caption: "Run this once in a terminal.",
      text: `claude mcp add --transport http logbeam ${mcpUrl} --header "Authorization: Bearer ${secret}"`,
    },
    {
      key: "cursor",
      label: "Cursor",
      caption: "Add this to ~/.cursor/mcp.json.",
      text: JSON.stringify({ mcpServers: { logbeam: { url: mcpUrl, headers: { Authorization: `Bearer ${secret}` } } } }, null, 2),
    },
    {
      key: "other",
      label: "Other clients",
      caption: "Add a remote MCP server (Streamable HTTP) with this URL and header.",
      text: `URL:     ${mcpUrl}\nHeader:  Authorization: Bearer ${secret}`,
    },
  ];
}
