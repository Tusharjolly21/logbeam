"use client";

import { useId, useMemo, useState } from "react";
import { BrandMark } from "@/components/brand-chip";
import { IconField } from "@/components/icon-field";
import { Icon } from "@/components/landing/icon";
import { AI_CRAWLER_SOURCES, checkRobots, EXAMPLE_ROBOTS, robotsUrl, summarize, USE_LABELS, type Access, type CrawlerVerdict } from "@/lib/tools/robots";
import { ResultPanel } from "./calc-parts";

const ACCESS_WORDS: Record<Access, string> = { allowed: "Allowed", blocked: "Blocked", partly: "Partly" };
const ACCESS_STYLE: Record<Access, string> = {
  allowed: "border-good/30 bg-good/10 text-good",
  blocked: "border-critical/30 bg-critical/10 text-critical",
  partly: "border-line bg-[var(--surface-2)] text-ink",
};

/** Whole-site access, or, when a page is asked about, that page's. */
function accessFor(v: CrawlerVerdict, askedPage: boolean): Access {
  if (!askedPage) return v.site;
  return v.page ? "allowed" : "blocked";
}

function Row({ v, askedPage }: { v: CrawlerVerdict; askedPage: boolean }) {
  const access = accessFor(v, askedPage);
  const how = v.source === "named" ? "Named in your file" : v.source === "everyone" ? "Follows the * rules" : "No rule applies";
  return (
    <li className="flex items-center gap-3 py-2.5">
      <BrandMark id={v.crawler.mark} size={18} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-mono text-[0.8rem] text-ink">{v.crawler.token}</p>
        <p className="text-xs leading-snug text-muted">
          {USE_LABELS[v.crawler.use]} · {how}
          {!v.crawler.followsRobots && " · may ignore robots.txt"}
        </p>
      </div>
      <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium ${ACCESS_STYLE[access]}`}>{ACCESS_WORDS[access]}</span>
    </li>
  );
}

/**
 * Paste a robots.txt, optionally name a page, and see each AI crawler's access. Nothing is fetched: the file is read
 * in the browser, so nothing typed leaves the page. A domain field only opens that site's robots.txt in a new tab.
 */
export function AiCrawlerChecker() {
  const id = useId();
  const [text, setText] = useState(EXAMPLE_ROBOTS);
  const [page, setPage] = useState("");
  const [domain, setDomain] = useState("");
  const verdicts = useMemo(() => checkRobots(text, page || "/"), [text, page]);
  const askedPage = page.trim() !== "";
  const { allowed, blocked } = summarize(verdicts);
  const open = robotsUrl(domain);

  return (
    <section aria-label="AI crawler checker" className="card mt-10 grid gap-8 p-5 sm:p-7 lg:grid-cols-[1.1fr_1fr] [&>*]:min-w-0">
      <div className="space-y-5">
        <div>
          <label htmlFor={`${id}-domain`} className="text-sm font-medium">
            Your site (optional)
          </label>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
            <div className="min-w-0 flex-1">
              <IconField icon={<Icon name="globe" />}>
                <input
                  id={`${id}-domain`}
                  type="text"
                  inputMode="url"
                  spellCheck={false}
                  placeholder="example.com"
                  value={domain}
                  onChange={(e) => setDomain(e.target.value)}
                  className="field"
                />
              </IconField>
            </div>
            <a
              href={open ?? undefined}
              target="_blank"
              rel="noopener noreferrer nofollow"
              aria-disabled={!open}
              className={`btn shrink-0 sm:mt-1.5 ${open ? "" : "pointer-events-none opacity-50"}`}
            >
              Open its robots.txt
            </a>
          </div>
          <span className="mt-1 block text-xs text-muted">Opens the file in a new tab. Copy it and paste it below.</span>
        </div>

        <label className="block">
          <span className="flex items-baseline justify-between gap-2 text-sm font-medium">
            robots.txt
            <button type="button" onClick={() => setText("")} className="text-xs font-normal text-muted hover:text-ink">
              Clear
            </button>
          </span>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
            rows={14}
            placeholder={"User-agent: GPTBot\nDisallow: /"}
            className="field mt-1.5 !h-auto min-h-[16rem] font-mono text-[0.8rem] leading-relaxed"
          />
          <span className="mt-1 block text-xs text-muted">The example blocks AI training and keeps AI search. Replace it with yours.</span>
        </label>

        <label className="block">
          <span className="text-sm font-medium">Page to check (optional)</span>
          <IconField icon={<Icon name="file" />}>
            <input type="text" spellCheck={false} placeholder="/blog/my-post" value={page} onChange={(e) => setPage(e.target.value)} className="field" />
          </IconField>
          <span className="mt-1 block text-xs text-muted">Leave empty to check the whole site.</span>
        </label>
      </div>

      <div className="flex flex-col lg:sticky lg:top-24 lg:self-start">
        <ResultPanel title={askedPage ? "Who may read this page" : "Who may read your site"} icon="bot">
          <p className="text-sm leading-relaxed">
            <strong className="font-semibold">{allowed}</strong> of {verdicts.length} AI crawlers may read {askedPage ? "this page" : "your home page"},{" "}
            <strong className="font-semibold">{blocked}</strong> {blocked === 1 ? "is" : "are"} kept out.
          </p>
          <ul className="mt-3 divide-y divide-line border-t border-line">
            {verdicts.map((v) => (
              <Row key={v.crawler.token} v={v} askedPage={askedPage} />
            ))}
          </ul>
        </ResultPanel>
        <p className="mt-3 text-xs leading-relaxed text-muted">
          Sources:{" "}
          {AI_CRAWLER_SOURCES.map(([label, url], i) => (
            <span key={url}>
              {i > 0 && ", "}
              <a href={url} target="_blank" rel="noopener noreferrer nofollow" className="underline decoration-line underline-offset-2 hover:text-ink">
                {label}
              </a>
            </span>
          ))}
          .
        </p>
      </div>
    </section>
  );
}
