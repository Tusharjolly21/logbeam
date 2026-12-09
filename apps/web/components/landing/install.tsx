import { FRAMEWORKS, INSTALL_SNIPPET, INSTALL_STEPS, SOURCE_PUBLIC, SOURCE_URL, TRACK_SNIPPET } from "@/lib/marketing/content";
import { BrandChip } from "../brand-chip";
import { CodeBlock } from "../code-block";
import { IconTile } from "../icon-tile";
import { BranchIcon, ExternalIcon } from "../icons";
import { LogoMark } from "../logo";
import { Icon } from "./icon";
import { Reveal } from "./reveal";
import { SectionHeading } from "./section-heading";

/** Three steps to the first event, the snippet itself, and (once the code is public) the open source band. */
export function Install() {
  return (
    <section id="install" className="scroll-mt-20 border-y border-line bg-surface-1 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading kicker="Install" title="One line. Live in a minute.">
          A tiny script that loads after your page, so it never slows it down.
        </SectionHeading>

        <div className="mt-14 grid items-start gap-10 lg:grid-cols-2 lg:gap-14 [&>*]:min-w-0">
          <ol className="space-y-7">
            {INSTALL_STEPS.map((s, i) => (
              <li key={s.title}>
                <Reveal delay={i * 0.08} className="flex gap-4">
                  <IconTile tone="accent">
                    <Icon name={s.icon} />
                  </IconTile>
                  <div>
                    <p className="text-xs font-medium text-muted">Step {i + 1}</p>
                    <h3 className="font-display text-lg font-semibold tracking-tight">{s.title}</h3>
                    <p className="mt-1 leading-relaxed text-muted">{s.body}</p>
                  </div>
                </Reveal>
              </li>
            ))}
          </ol>
          <Reveal delay={0.24} className="-mt-4 flex flex-wrap gap-2 pl-[3.25rem] lg:col-start-1">
            <span className="sr-only">Install guides for:</span>
            {FRAMEWORKS.map((f) => (
              <BrandChip key={f.label} id={f.id} label={f.label} />
            ))}
          </Reveal>
          <Reveal delay={0.1} className="space-y-3 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <CodeBlock label="In your page's <head>" text={INSTALL_SNIPPET} />
            <CodeBlock label="Track anything that matters" text={TRACK_SNIPPET} />
          </Reveal>
        </div>

        {SOURCE_PUBLIC && (
          <Reveal>
            <div className="tray mt-20">
              <div className="tray-body flex flex-col items-start gap-6 p-7 sm:flex-row sm:items-center sm:p-9">
                <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-ink text-surface-1">
                  <LogoMark height="22px" />
                </span>
                <div className="flex-1">
                  <h3 className="font-display text-xl font-semibold tracking-tight">Open source, MIT licensed</h3>
                  <p className="mt-1.5 max-w-2xl leading-relaxed text-muted">
                    Read every line that touches your visitors&apos; data. Host it yourself for free, or let us run it for you on LogBeam Cloud. Same code either way.
                  </p>
                </div>
                <a href={SOURCE_URL} className="btn h-11 shrink-0 rounded-full !px-5" rel="noopener">
                  <BranchIcon />
                  View the source
                  <ExternalIcon width={13} height={13} className="text-muted" />
                </a>
              </div>
            </div>
          </Reveal>
        )}
      </div>
    </section>
  );
}
