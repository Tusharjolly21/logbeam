import Link from "next/link";
import { Fragment } from "react";
import { parseInline } from "@/lib/inline-text";

/** Text with the inline marks lib/inline-text allows: **bold**, `code` and [label](href). */
export function Rich({ text }: { text: string }) {
  return (
    <>
      {parseInline(text).map((r, i) => {
        if (r.kind === "bold") return <strong key={i} className="font-semibold text-ink">{r.text}</strong>;
        if (r.kind === "code") return <code key={i} className="rounded-md bg-surface-2 px-1.5 py-0.5 font-mono text-[0.85em] text-ink">{r.text}</code>;
        if (r.kind === "link")
          return (
            <Link key={i} href={r.href} className="font-medium text-accent underline-offset-4 hover:underline">
              {r.text}
            </Link>
          );
        return <Fragment key={i}>{r.text}</Fragment>;
      })}
    </>
  );
}
