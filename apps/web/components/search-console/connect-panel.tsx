import Link from "next/link";
import type { SearchSource } from "@/lib/search-console/read";
import { BrandMark } from "../brand-chip";
import { AssistantIcon, FileIcon, LockIcon, SearchIcon } from "../icons";

const PREVIEW = [
  { icon: <SearchIcon width={15} height={15} />, title: "Searches", text: "What people typed on Google before they saw your site" },
  { icon: <AssistantIcon width={15} height={15} />, title: "AI answers", text: "How often AI Overviews and AI Mode showed your pages" },
  { icon: <FileIcon width={15} height={15} />, title: "Pages", text: "Which pages Google shows most, and how many people click" },
] as const;

/**
 * The Search report before it can read Google: connect, finish connecting (pick a property), reconnect, or, on a
 * server without a Google sign-in app, a plain note. Never sample numbers on a real site.
 */
export function ConnectPanel({ state, domain, settingsHref, connectHref, canEdit }: { state: Exclude<SearchSource, { kind: "ready" }>; domain: string; settingsHref: string; connectHref: string; canEdit: boolean }) {
  const copy = {
    not_connected: { title: "Connect Google Search Console", text: `See the Google searches that show ${domain}, and how often Google's AI answers show it.` },
    pick: { title: "Pick the Search Console property", text: `Google is connected. Choose which Search Console property belongs to ${domain} to see its numbers.` },
    broken: { title: "Reconnect Google Search Console", text: state.kind === "broken" ? state.reason : "" },
    unavailable: { title: "Google Search Console", text: `Connecting Google is not switched on for this LogBeam server yet. Once it is, this page shows the searches that bring people to ${domain}.` },
  }[state.kind];
  const action =
    !canEdit || state.kind === "unavailable" ? null : state.kind === "pick" ? (
      <Link href={settingsHref} className="btn btn-primary btn-sm">
        Pick the property
      </Link>
    ) : (
      <a href={connectHref} className="btn btn-primary btn-sm gap-2">
        <span className="flex size-[18px] items-center justify-center rounded-full bg-white" aria-hidden>
          <BrandMark id="google" size={12} />
        </span>
        {state.kind === "broken" ? "Reconnect Google" : "Connect Google"}
      </a>
    );
  return (
    <section className="card overflow-hidden">
      <div className="flex flex-col items-center px-6 pb-7 pt-9 text-center">
        <span className="flex size-12 items-center justify-center rounded-2xl border border-line bg-[var(--surface-2)]" aria-hidden>
          <BrandMark id="google" size={24} />
        </span>
        <h2 className="mt-4 font-display text-lg font-semibold tracking-tight">{copy.title}</h2>
        <p className={`mt-1.5 max-w-md text-sm leading-relaxed ${state.kind === "broken" ? "text-critical" : "text-muted"}`}>{copy.text}</p>
        {action && <div className="mt-5">{action}</div>}
        {!canEdit && state.kind !== "unavailable" && <p className="mt-4 text-xs text-muted">Owners, admins and members can connect Google in the site&apos;s settings.</p>}
        {state.kind !== "unavailable" && (
          <p className="mt-4 flex items-center gap-1.5 text-xs text-muted">
            <LockIcon width={12} height={12} /> Read-only. LogBeam never changes anything in Search Console.
          </p>
        )}
      </div>
      <div className="grid border-t border-line bg-[var(--surface-2)]/40 sm:grid-cols-3">
        {PREVIEW.map((p, i) => (
          <div key={p.title} className={`flex gap-3 px-5 py-4 ${i > 0 ? "border-line max-sm:border-t sm:border-l" : ""}`}>
            <span className="mt-0.5 text-muted">{p.icon}</span>
            <span className="min-w-0">
              <span className="block text-sm font-medium">{p.title}</span>
              <span className="block text-xs leading-relaxed text-muted">{p.text}</span>
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
