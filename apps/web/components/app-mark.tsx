import type { BrandId } from "@/lib/icons/brands";
import { BrandMark } from "./brand-chip";
import { AssistantIcon, LinkIcon } from "./icons";
import { LogoMark } from "./logo";

const SIZE = { md: { box: "size-9 rounded-[11px]", mark: 18 }, lg: { box: "size-12 rounded-[14px]", mark: 24 } } as const;

/**
 * The logo of an app connected by signing in (Claude, Cursor, Codex…) on a white tile, or a chat bubble
 * for an app we have no logo for. Pass a brand only once appIdentity() verified it: a logo vouches for
 * who the app is. Decorative: always next to the app's name.
 */
export function AppMark({ brand, size = "md" }: { brand: BrandId | null; size?: keyof typeof SIZE }) {
  const s = SIZE[size];
  return (
    <span aria-hidden className={`flex shrink-0 items-center justify-center border border-line bg-surface-1 shadow-[var(--shadow-card)] ${s.box} ${brand ? "" : "text-accent"}`}>
      {brand ? <BrandMark id={brand} size={s.mark} /> : <AssistantIcon width={s.mark} height={s.mark} />}
    </span>
  );
}

/** "App ⇄ LogBeam": the two logos joined by a dotted line, above the consent form. Decorative. */
export function ConnectPair({ brand }: { brand: BrandId | null }) {
  return (
    <div aria-hidden className="flex items-center gap-2">
      <AppMark brand={brand} size="lg" />
      <span className="relative flex w-16 items-center justify-center">
        <span className="absolute inset-x-0 top-1/2 border-t-2 border-dotted border-line-strong" />
        <span className="relative flex size-6 items-center justify-center rounded-full border border-line bg-surface-1 text-accent shadow-[var(--shadow-card)]">
          <LinkIcon width={13} height={13} />
        </span>
      </span>
      <span className="flex size-12 shrink-0 items-center justify-center rounded-[14px] border border-line bg-surface-1 text-ink shadow-[var(--shadow-card)]">
        <LogoMark height="18px" />
      </span>
    </div>
  );
}
