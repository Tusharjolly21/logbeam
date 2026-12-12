import { AGENTS_HUB } from "@/lib/docs/agents";
import { pageImage } from "@/lib/og/page-images";
import { OG_SIZE } from "@/lib/og/size";

export const alt = "Use LogBeam from your AI agent";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image() {
  return pageImage({ eyebrow: "Docs", title: AGENTS_HUB.title, subtitle: "Claude, Claude Code, Cursor, Codex, Copilot and Gemini CLI." });
}
