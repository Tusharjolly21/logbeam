import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { ADDS, ok, periodShape, READ_ONLY, scopedTool, siteId, writeTool, type ToolDeps } from "./shared";

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
export const MAX_NOTE_TEXT = 280;

/** get_notes: the chart notes in a window, so answers about a spike can name what happened that day. */
export function registerNoteReadTools(server: McpServer, deps: ToolDeps): void {
  const scoped = scopedTool(deps);
  server.registerTool(
    "get_notes",
    {
      title: "Chart notes",
      description:
        "Notes the team pinned to days of the site's charts (launches, deploys, campaigns, outages). " +
        "Check these when explaining a change in traffic, and before add_note so you do not repeat one.",
      inputSchema: { site_id: siteId, ...periodShape },
      annotations: READ_ONLY,
    },
    scoped("get_notes", async (site, period) => {
      const r = await deps.reader.notes(site, period);
      return ok({ period: r.period, notes: r.notes.map((n) => ({ note_id: n.id, day: n.day, text: n.text })) });
    }),
  );
}

/** add_note: pins a note to a day. Adding the same note twice keeps one. */
export function registerNoteWriteTools(server: McpServer, deps: ToolDeps): void {
  const write = writeTool(deps);
  server.registerTool(
    "add_note",
    {
      title: "Add chart note",
      description:
        "Pins a short note to one day of the site's charts, like \"Launched on Product Hunt\" or \"Deployed v2.3\". " +
        "Everyone in the workspace sees it on the dashboard. Notes cannot be edited or deleted through this connection, so ask the user first " +
        "unless they asked for the note. Adding the same text to the same day again returns the existing note.",
      inputSchema: {
        site_id: siteId,
        text: z.string().min(1).max(MAX_NOTE_TEXT).describe(`What happened, at most ${MAX_NOTE_TEXT} characters.`),
        day: z.string().regex(DAY_RE).optional().describe("Day the note is about, YYYY-MM-DD in the site's time zone. Default today."),
      },
      annotations: ADDS,
    },
    write(
      "add_note",
      (site, args: { site_id: string; text: string; day?: string }) => deps.writer.addNote(site, { text: args.text, day: args.day }),
      ({ note, existed }) => ({ note: { note_id: note.id, day: note.day, text: note.text }, already_existed: existed }),
    ),
  );
}
