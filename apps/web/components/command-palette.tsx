"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { usePathname, useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ComponentType, type SVGProps } from "react";
import { GROUP_ORDER, isPaletteShortcut, paletteItems, searchItems, siteIdFromPath, type CommandIcon, type CommandItem } from "@/lib/command-palette/items";
import { AssistantIcon, BellIcon, CardIcon, DownloadIcon, GridIcon, MoonIcon, PeopleIcon, PersonIcon, PlusIcon, SearchIcon } from "./icons";
import { SiteIcon } from "./site-icon";
import { SITE_SECTIONS } from "./shell/nav";
import { toggleTheme } from "./theme-toggle";

type Icon = ComponentType<SVGProps<SVGSVGElement>>;
const NAMED: Record<Extract<CommandIcon, { kind: "named" }>["name"], Icon> = {
  grid: GridIcon,
  plus: PlusIcon,
  person: PersonIcon,
  people: PeopleIcon,
  bell: BellIcon,
  card: CardIcon,
  assistant: AssistantIcon,
  theme: MoonIcon,
  download: DownloadIcon,
};
const SECTIONS = SITE_SECTIONS.map((t) => ({ path: t.path, label: t.label }));

function ItemIcon({ icon, remoteIcons }: { icon: CommandIcon; remoteIcons: boolean }) {
  if (icon.kind === "site") return <SiteIcon domain={icon.domain} size={20} remote={remoteIcons} />;
  const Glyph = icon.kind === "section" ? (SITE_SECTIONS.find((t) => t.path === icon.path)?.icon ?? SearchIcon) : NAMED[icon.name];
  return (
    <span className="flex size-5 shrink-0 items-center justify-center text-muted group-aria-selected:text-accent">
      <Glyph width={15} height={15} />
    </span>
  );
}

/**
 * Cmd+K (Ctrl+K) command palette: jump to any section of the current site, another site, a workspace
 * page, or run an action. Arrow keys move, Enter runs, Escape closes. The header button opens it on touch screens.
 */
export function CommandPalette({
  sites,
  canEdit,
  remoteIcons = true,
  trigger: triggerStyle = "button",
}: {
  sites: { id: string; name: string; domain: string }[];
  canEdit: boolean;
  /** False when site favicons are turned off on this server. */ remoteIcons?: boolean;
  /** button: a compact bar button. row: a full-width search field look, for the sidebar. */
  trigger?: "button" | "row";
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [mac, setMac] = useState<boolean | null>(null);
  const router = useRouter();
  const pathname = usePathname();
  const reduce = useReducedMotion();
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);

  const currentSiteId = siteIdFromPath(
    pathname,
    sites.map((s) => s.id),
  );
  const items = useMemo(() => paletteItems({ sites, currentSiteId, sections: SECTIONS, canEdit }), [sites, currentSiteId, canEdit]);
  const results = useMemo(() => searchItems(items, query), [items, query]);
  // Without a query the list shows under group headings, so the order follows the groups.
  const shown = useMemo(() => (query.trim() ? results : GROUP_ORDER.flatMap((g) => results.filter((r) => r.group === g))), [results, query]);

  const close = useCallback(() => {
    setOpen(false);
    trigger.current?.focus();
  }, []);

  useEffect(() => {
    setMac(/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent));
    const onKey = (e: KeyboardEvent) => {
      if (!isPaletteShortcut(e)) return;
      e.preventDefault();
      setOpen((o) => !o);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActive(0);
    // Wait a frame so the input exists before focusing it.
    const id = requestAnimationFrame(() => input.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [open]);

  // Following a link closes the palette.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function run(item: CommandItem | undefined) {
    if (!item) return;
    if (item.run.kind === "theme") {
      toggleTheme();
      close();
      return;
    }
    if (item.run.href === pathname) {
      close();
      return;
    }
    // Close straight away: the next page can take a moment to arrive, and the palette should not hang over it.
    setOpen(false);
    router.push(item.run.href);
  }

  function onInputKey(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown" || (e.key === "n" && e.ctrlKey)) {
      e.preventDefault();
      setActive((i) => (shown.length ? (i + 1) % shown.length : 0));
    } else if (e.key === "ArrowUp" || (e.key === "p" && e.ctrlKey)) {
      e.preventDefault();
      setActive((i) => (shown.length ? (i - 1 + shown.length) % shown.length : 0));
    } else if (e.key === "Home") {
      setActive(0);
    } else if (e.key === "End") {
      setActive(Math.max(0, shown.length - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      run(shown[active]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "Tab") {
      // The dialog holds only the input; keep focus inside it.
      e.preventDefault();
    }
  }

  const optionId = (item: CommandItem) => `${listId}-${item.id}`;
  let lastGroup: string | null = null;

  return (
    <>
      <button
        ref={trigger}
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-keyshortcuts="Meta+K Control+K"
        className={triggerStyle === "row" ? "nav-item w-full !text-muted" : "btn btn-sm h-9 gap-2 !px-2.5 text-muted sm:!px-3"}
        title="Search and jump (Cmd+K)"
      >
        <SearchIcon className="shrink-0" />
        <span className={triggerStyle === "row" ? "flex-1 text-left" : "hidden text-sm md:inline"}>Search</span>
        {mac !== null && <kbd className={`rounded-md border border-line bg-surface-1 px-1.5 py-px font-sans text-[0.6875rem] font-medium text-muted ${triggerStyle === "row" ? "" : "hidden bg-surface-0 md:inline"}`}>{mac ? "⌘K" : "Ctrl K"}</kbd>}
      </button>
      {/* In a portal: the header's backdrop blur would otherwise trap the fixed overlay inside the header. */}
      {mac !== null &&
        createPortal(
          <AnimatePresence>
            {open && (
              <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]">
                <motion.button
                  type="button"
                  aria-label="Close search"
                  tabIndex={-1}
                  onClick={close}
                  className="absolute inset-0 bg-black/25 backdrop-blur-[2px]"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: reduce ? 0 : 0.15 }}
                />
                <motion.div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Search and jump"
                  className="card relative flex max-h-[min(32rem,70vh)] w-full max-w-xl flex-col overflow-hidden !shadow-[var(--shadow-pop)]"
                  initial={reduce ? false : { opacity: 0, y: -8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.98 }}
                  transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 520, damping: 36 }}
                >
                  <div className="flex items-center gap-3 border-b border-line px-4">
                    <SearchIcon className="shrink-0 text-muted" />
                    <input
                      ref={input}
                      role="combobox"
                      aria-expanded="true"
                      aria-controls={listId}
                      aria-autocomplete="list"
                      aria-activedescendant={shown[active] ? optionId(shown[active]) : undefined}
                      aria-label="Search pages, sites and actions"
                      value={query}
                      onChange={(e) => {
                        setQuery(e.target.value);
                        setActive(0);
                      }}
                      onKeyDown={onInputKey}
                      placeholder="Search pages, sites and actions"
                      maxLength={100}
                      spellCheck={false}
                      autoComplete="off"
                      className="h-12 min-w-0 flex-1 border-0 bg-transparent text-[0.9375rem] placeholder:text-muted"
                    // The global focus ring is unlayered CSS, so a utility class cannot remove it; the whole dialog is the focus here.
                    style={{ outline: "none" }}
                    />
                    <kbd className="rounded-md border border-line px-1.5 py-px text-[0.6875rem] text-muted">Esc</kbd>
                  </div>
                  {shown.length === 0 ? (
                    <p className="px-4 py-10 text-center text-sm text-muted" role="status">
                      Nothing matches “{query.trim()}”.
                    </p>
                  ) : (
                    <ul ref={list} id={listId} role="listbox" aria-label="Results" className="overflow-y-auto p-1.5">
                      {shown.map((item, i) => {
                        const heading = !query.trim() && item.group !== lastGroup ? item.group : null;
                        lastGroup = item.group;
                        return (
                          <li key={item.id} role="presentation">
                            {heading && (
                              <p className="px-3 pb-1 pt-2.5 text-[0.6875rem] font-medium uppercase tracking-[0.06em] text-muted" aria-hidden>
                                {heading}
                              </p>
                            )}
                            <div
                              id={optionId(item)}
                              role="option"
                              aria-selected={i === active}
                              data-index={i}
                              onMouseMove={() => i !== active && setActive(i)}
                              onClick={() => run(item)}
                              className="group flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm aria-selected:bg-accent/10"
                            >
                              <ItemIcon icon={item.icon} remoteIcons={remoteIcons} />
                              <span className="min-w-0 flex-1 truncate font-medium">{item.label}</span>
                              {item.hint && <span className="max-w-[45%] shrink-0 truncate text-xs text-muted">{item.hint}</span>}
                              {query.trim() && <span className="hidden shrink-0 text-[0.6875rem] text-muted sm:inline">{item.group}</span>}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  <div className="flex items-center gap-4 border-t border-line px-4 py-2 text-[0.6875rem] text-muted" aria-hidden>
                    <span>↑↓ move</span>
                    <span>↵ open</span>
                    <span>Esc close</span>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}
