import type { ReactNode } from "react";

/*
 * The settings look, shared by every settings page: a page intro (icon, title, one line), then titled groups of icon
 * rows on a tray, each row with its control at the end. On a phone each row is a card of its own instead: tile and
 * name on top, the hint under them, and the control full width at the bottom (the .settings-tray rules in
 * globals.css). Long text, code and rarely used actions fold away under a row (DisclosureRow) or into its "more" menu
 * (RowMenu). Server-safe: no hooks here.
 */

/** A line icon or a brand logo on the soft square tile that leads every row. */
export function RowTile({ children, size = "md" }: { children: ReactNode; size?: "md" | "lg" }) {
  const box = size === "lg" ? "size-10" : "size-8 sm:size-9";
  return (
    <span className={`flex ${box} shrink-0 items-center justify-center rounded-[10px] border border-line bg-[var(--surface-2)] text-ink`} aria-hidden>
      {children}
    </span>
  );
}

/** The top of a settings page: its icon, its name, one plain sentence, and an optional status at the end. */
export function SettingsIntro({ icon, title, aside, children }: { icon: ReactNode; title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    // On phones the status drops under the sentence instead of squeezing it into a narrow column.
    // On phones the rail above already shows the page's icon, so the intro is just its name and sentence.
    <header className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-3.5 gap-y-3 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
      <span className="hidden sm:contents">
        <RowTile size="lg">{icon}</RowTile>
      </span>
      <div className="min-w-0">
        <h2 className="font-display text-lg font-semibold tracking-tight">{title}</h2>
        <p className="mt-0.5 text-sm leading-relaxed text-muted">{children}</p>
      </div>
      {aside && <div className="min-w-0 sm:col-start-3 sm:mt-1">{aside}</div>}
    </header>
  );
}

/** A titled tray of rows. `hint` sits at the end of the title line, `footer` under the tray. */
export function SettingsGroup({ title, hint, footer, id, children }: { title: string; hint?: ReactNode; footer?: ReactNode; id?: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
        <h3 className="text-sm font-medium">{title}</h3>
        {hint && <p className="text-xs text-muted">{hint}</p>}
      </div>
      <div className="tray settings-tray mt-2">
        <div className="tray-body divide-y divide-[var(--border)]">{children}</div>
      </div>
      {footer && <div className="mt-3 text-xs leading-relaxed text-muted sm:mt-2">{footer}</div>}
    </section>
  );
}

/**
 * One setting: its tile, a name and a muted line, and its control at the end (under the text on a phone). `children`
 * under the row (a form, a code block) line up with the text, not the tile.
 */
export function SettingsRow({
  icon,
  title,
  hint,
  control,
  compact = false,
  id,
  children,
}: {
  icon: ReactNode;
  title: ReactNode;
  hint?: ReactNode;
  control?: ReactNode;
  /**
   * The control is small (a "⋯" menu, a pill) and stays at the end of the row on a phone too. Without it, a phone card
   * still keeps a control made only of pills (data-tone), chips (.chip, [data-small]) and menus on its top line.
   */
  compact?: boolean;
  id?: string;
  children?: ReactNode;
}) {
  return (
    <div id={id} className="scroll-mt-24">
      {/* A phone lays the row out as a card: tile and name on top, the hint under them, then the control full width
          (or at the end of the top line when it is compact). Wider, it is one line with the control at the end. */}
      <div
        className={`grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 p-4 sm:flex sm:items-center sm:gap-x-3.5 sm:gap-y-3 sm:px-4 sm:py-3.5 ${compact ? "" : "sm:flex-wrap"}`}
      >
        <span className="col-start-1 row-start-1 flex shrink-0">{icon}</span>
        <div className={`contents sm:block sm:flex-1 ${compact ? "sm:min-w-0" : "sm:min-w-[11rem]"}`}>
          <p className="col-start-2 row-start-1 min-w-0 text-[0.9375rem] font-medium sm:text-sm sm:font-normal">{title}</p>
          {hint && <p className="col-span-3 row-start-2 mt-1.5 text-xs leading-relaxed text-muted sm:mt-0">{hint}</p>}
        </div>
        {control && (
          <div
            data-wide={compact ? undefined : ""}
            className="settings-control flex shrink-0 items-center gap-2"
          >
            {control}
          </div>
        )}
      </div>
      {children}
    </div>
  );
}

/** The panel under a row, lined up with the row's text. */
export function RowBody({ children }: { children: ReactNode }) {
  return <div className="space-y-3 px-4 pb-4 sm:pl-[4.125rem]">{children}</div>;
}

export type StatusTone = "good" | "busy" | "waiting" | "bad" | "off";

/** A small status pill: a dot and a word. Good is green, busy blue, waiting amber, bad red, off grey. */
export function StatusPill({ tone, children }: { tone: StatusTone; children: ReactNode }) {
  const look = {
    good: "border-good/25 bg-good/10 text-good",
    busy: "border-accent/25 bg-accent/10 text-accent",
    bad: "border-critical/30 bg-critical/10 text-critical",
    waiting: "border-warning/30 bg-warning/10 text-warning",
    off: "border-line bg-[var(--surface-2)] text-muted",
  }[tone];
  const dot = { good: "bg-good", busy: "bg-accent animate-pulse motion-reduce:animate-none", waiting: "bg-warning", bad: "bg-critical", off: "bg-muted" }[tone];
  return (
    <span data-tone={tone} className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs ${look}`}>
      <span className={`size-1.5 rounded-full ${dot}`} aria-hidden />
      {children}
    </span>
  );
}
