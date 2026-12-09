import Link from "next/link";
import type { ReactNode } from "react";
import { EscapeTo } from "./escape-to";
import { ArrowLeftIcon } from "./icons";

/**
 * The way back from a detail page or a drilled-in card: "← All goals". One look everywhere: a quiet
 * pill whose arrow nudges left on hover. Escape follows it too, unless `escape` is off (a card's
 * own back link, where Escape belongs to the page around it).
 */
export function BackLink({
  href,
  children,
  escape = true,
  className = "mb-4",
}: {
  href: string;
  children: ReactNode;
  /** Escape follows the link too. Off for a link inside a card. */
  escape?: boolean;
  className?: string;
}) {
  return (
    <>
      <Link href={href} scroll={!escape ? false : undefined} className={`back-link ${className}`} title={escape ? "Go back (Esc)" : undefined}>
        <ArrowLeftIcon aria-hidden />
        {children}
      </Link>
      {escape && <EscapeTo layer="page" href={href} />}
    </>
  );
}
