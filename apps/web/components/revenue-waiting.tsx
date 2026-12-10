import type { RevenueProvider } from "@logbeam/sites";
import Link from "next/link";
import type { ReactNode } from "react";
import { PROVIDER_GUIDES } from "@/app/dashboard/[siteId]/settings/payment-providers";
import { BrandMark } from "./brand-chip";
import { ArrowRightIcon, KeyIcon, SparkleIcon } from "./icons";
import { CopyPrompt } from "./install/copy-prompt";
import { listWords } from "@/lib/revenue/readiness";

/** "Dec 9" in the site's time zone. */
function day(at: Date, timeZone: string): string {
  return at.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone });
}

/** A green dot that breathes: the connection is live and listening. */
function Listening({ children }: { children: ReactNode }) {
  return (
    <span className="flex items-center gap-2 whitespace-nowrap rounded-full border border-good/25 bg-good/10 px-2.5 py-1 text-xs text-good">
      <span className="relative flex size-1.5" aria-hidden>
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-good opacity-60 motion-reduce:hidden" />
        <span className="relative inline-flex size-1.5 rounded-full bg-good" />
      </span>
      {children}
    </span>
  );
}

function Tile({ children }: { children: ReactNode }) {
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] border border-line bg-[var(--surface-2)] text-ink" aria-hidden>
      {children}
    </span>
  );
}

function Row({ icon, title, hint, children }: { icon: ReactNode; title: string; hint: string; children: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-3.5 gap-y-2 px-4 py-3.5">
      {icon}
      <div className="min-w-[10rem] flex-1">
        <p className="text-sm">{title}</p>
        <p className="text-xs text-muted">{hint}</p>
      </div>
      <div className="ml-[3.125rem] flex shrink-0 sm:ml-0">{children}</div>
    </li>
  );
}

export interface RevenueWaitingProps {
  listening: { provider: RevenueProvider; since: Date }[];
  unfinished: RevenueProvider[];
  keySince: Date | null;
  timeZone: string;
  /** The prompt that puts the visitor id on each checkout. */
  prompt: string;
  settingsPath: string;
}

/**
 * The Revenue page once a payment provider is connected (or a server key made) but no sale has come in yet: what is
 * listening and since when, instead of setup steps that would read as if nothing were done.
 */
export function RevenueWaiting({ listening, unfinished, keySince, timeZone, prompt, settingsPath }: RevenueWaitingProps) {
  const names = listening.map((l) => PROVIDER_GUIDES[l.provider].name);
  const lead = names.length > 0 ? `${listWords(names)} ${names.length === 1 ? "is" : "are"} connected.` : "Your server key is ready.";
  const hero = listening[0]?.provider;
  return (
    <div className="card px-4 py-10">
      <div className="mx-auto max-w-xl">
        <div className="flex flex-col items-center text-center">
          <span className="relative flex size-12 items-center justify-center rounded-2xl border border-line bg-[var(--surface-2)]" aria-hidden>
            {hero ? <BrandMark id={hero} size={24} /> : <KeyIcon width={20} height={20} />}
            <span className="absolute -bottom-1 -right-1 flex size-4 items-center justify-center rounded-full bg-[var(--surface-1)]">
              <span className="relative flex size-2.5">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-good opacity-60 motion-reduce:hidden" />
                <span className="relative inline-flex size-2.5 rounded-full bg-good" />
              </span>
            </span>
          </span>
          <p className="mt-4 text-sm font-medium">Waiting for your first sale</p>
          <p className="mt-1 max-w-md text-sm leading-relaxed text-muted">{lead} Your next payment shows up here within a minute, with the visits that led to it.</p>
        </div>

        <div className="tray mt-6 text-left">
          <ul className="tray-body divide-y divide-[var(--border)]">
            {listening.map((l) => (
              <Row key={l.provider} icon={<Tile><BrandMark id={l.provider} size={20} /></Tile>} title={PROVIDER_GUIDES[l.provider].name} hint={`Connected ${day(l.since, timeZone)}. Payments and refunds arrive by themselves.`}>
                <Listening>Listening</Listening>
              </Row>
            ))}
            {keySince && (
              <Row icon={<Tile><KeyIcon width={16} height={16} /></Tile>} title="Server key" hint={`Made ${day(keySince, timeZone)}. Sales your server sends are counted.`}>
                <Listening>Ready</Listening>
              </Row>
            )}
            {unfinished.map((p) => (
              <Row key={p} icon={<Tile><BrandMark id={p} size={20} /></Tile>} title={PROVIDER_GUIDES[p].name} hint="Its signing secret is missing, so payments are refused.">
                <Link href={`${settingsPath}#payments-${p}`} className="btn btn-sm gap-1 whitespace-nowrap">
                  Finish setup <ArrowRightIcon width={14} height={14} />
                </Link>
              </Row>
            ))}
            <Row icon={<Tile><SparkleIcon width={16} height={16} /></Tile>} title="Show which visit led to each sale" hint="Adds the visitor id to your checkout, if your agent hasn&apos;t yet.">
              <CopyPrompt text={prompt} />
            </Row>
          </ul>
        </div>

        <div className="mt-4 text-center">
          <Link href={settingsPath} className="inline-flex items-center gap-1 text-xs text-muted transition-colors hover:text-ink">
            Manage in revenue settings <ArrowRightIcon width={12} height={12} />
          </Link>
        </div>
      </div>
    </div>
  );
}
