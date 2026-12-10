import { ExternalIcon } from "./icons";

/**
 * A small "open this page" icon after a page path: opens the live page on the site in a new tab,
 * while the row itself keeps doing what it did (filter, drill down). Quiet until the row is hovered
 * or the icon is focused; always shown where there is no hover (touch screens).
 */
export function PageOpenLink({ url, label, className = "" }: { url: string | null; /** The page as the row shows it, for the accessible name. */ label: string; className?: string }) {
  if (!url) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Open ${label} in a new tab`}
      title={`Open ${url}`}
      className={`inline-flex size-5 shrink-0 items-center justify-center rounded-md text-muted opacity-60 transition-[opacity,color,background-color] duration-150 hover:bg-[var(--bar-fill)] hover:text-ink hover:opacity-100 focus-visible:opacity-100 group-hover:opacity-100 [&>svg]:size-3.5 ${className}`}
    >
      <ExternalIcon />
    </a>
  );
}
