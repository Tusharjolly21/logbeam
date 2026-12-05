"use client";

import { useState } from "react";
import { CheckIcon } from "./icons";

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          setCopied(false);
        }
      }}
      className={`btn btn-sm shrink-0 ${copied ? "!border-good/40 !text-good" : ""}`}
    >
      {copied && <CheckIcon width={14} height={14} />}
      <span aria-live="polite">{copied ? "Copied" : label}</span>
    </button>
  );
}
