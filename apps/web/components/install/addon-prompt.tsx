"use client";

import { CopyButton } from "@/components/copy-button";
import { CopyPrompt } from "./copy-prompt";

/**
 * Adding one add-on later (from its own empty page): a prompt for the coding agent, and the bare tag for anyone adding
 * it by hand.
 */
export function AddonPrompt({ prompt, tag }: { prompt: string; tag: string }) {
  return (
    <div className="flex flex-col items-center gap-2.5">
      <CopyPrompt text={prompt} />
      <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-muted">
        <span>Paste it into your coding agent, or add the tag by hand:</span>
        <CopyButton text={tag} label="Copy tag" />
      </p>
    </div>
  );
}
