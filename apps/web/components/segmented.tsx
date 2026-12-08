"use client";

import { LayoutGroup, motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { useId, type ReactNode } from "react";

export interface SegmentedItem {
  key: string;
  label: string;
  /** A small icon or logo before the label. */
  icon?: ReactNode;
  /** Makes the item a link (works without JavaScript and keeps the URL in step). Leave out for a button. */
  href?: string;
}

interface Props {
  label: string;
  items: SegmentedItem[];
  /** Key of the selected item. */
  value: string;
  /** Called for button items. Link items navigate instead. */
  onChange?: (key: string) => void;
  /** Keep the scroll position when a link is followed. */
  scroll?: boolean;
  className?: string;
}

const SPRING = { type: "spring", stiffness: 520, damping: 38, mass: 0.8 } as const;

/**
 * Segmented control with one white pill that springs from the old option to the new one.
 * Links when items carry an `href`, buttons otherwise. The pill's layoutId is scoped per
 * instance, so several controls on one page never steal each other's pill.
 */
export function Segmented({ label, items, value, onChange, scroll = false, className = "" }: Props) {
  const scope = useId();
  const reduce = useReducedMotion();
  const asLinks = items.every((i) => i.href !== undefined);
  const Pill = (
    <motion.span
      layoutId={`pill-${scope}`}
      transition={reduce ? { duration: 0 } : SPRING}
      className="seg-pill absolute inset-0 -z-0 rounded-full"
      aria-hidden
    />
  );
  const body = items.map((i) => {
    const active = i.key === value;
    const inner = (
      <>
        {active && Pill}
        <span className="relative inline-flex items-center gap-1.5 [&>svg]:size-[13px] [&>svg]:shrink-0">
          {i.icon}
          {i.label}
        </span>
      </>
    );
    return asLinks ? (
      <Link key={i.key} href={i.href!} scroll={scroll} aria-current={active ? "page" : undefined}>
        {inner}
      </Link>
    ) : (
      <button key={i.key} type="button" aria-pressed={active} onClick={() => onChange?.(i.key)}>
        {inner}
      </button>
    );
  });
  return (
    <LayoutGroup id={scope}>
      {asLinks ? (
        <nav aria-label={label} className={`seg ${className}`}>
          {body}
        </nav>
      ) : (
        <div role="group" aria-label={label} className={`seg ${className}`}>
          {body}
        </div>
      )}
    </LayoutGroup>
  );
}
