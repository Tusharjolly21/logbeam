import { CopyButton } from "./copy-button";

/** A snippet to copy: a quiet label row with the copy button, then the code on an inset surface. */
export function CodeBlock({ label, text, copyLabel }: { label?: string; text: string; copyLabel?: string }) {
  return (
    <div className="inset overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-line px-3.5 py-2">
        <span className="text-xs font-medium text-muted">{label ?? "Snippet"}</span>
        <CopyButton text={text} label={copyLabel} />
      </div>
      <pre className="overflow-x-auto p-3.5 text-[0.8rem] leading-relaxed">
        <code className="font-mono">{text}</code>
      </pre>
    </div>
  );
}
