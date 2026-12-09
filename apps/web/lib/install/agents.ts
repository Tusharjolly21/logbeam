import type { BrandId } from "@/lib/icons/brands";

/** A coding agent the install prompt is made for, shown by its logo so people recognise theirs at a glance. */
export interface CodingAgent {
  name: string;
  mark: BrandId;
}

/** In rough order of use. Every one has a bundled logo (never a letter tile). */
export const CODING_AGENTS: readonly CodingAgent[] = [
  { name: "Claude Code", mark: "claude" },
  { name: "Codex", mark: "chatgpt" },
  { name: "Cursor", mark: "cursor" },
  { name: "GitHub Copilot", mark: "githubcopilot" },
  { name: "Windsurf", mark: "windsurf" },
  { name: "Gemini CLI", mark: "gemini" },
];
