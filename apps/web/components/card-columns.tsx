import type { ReactNode } from "react";

export interface ColumnCard {
  key: string;
  node: ReactNode;
  /** Rough height, in table rows: a card goes to whichever column is shorter so far. */
  weight: number;
  /** Spans both columns, below them: for a card that would otherwise sit alone in one column. */
  wide?: boolean;
}

/** Splits cards into two columns, each next card into the shorter one so far, keeping their order within a column. */
export function balanceColumns<T extends { weight: number }>(cards: readonly T[]): [T[], T[]] {
  const left: T[] = [];
  const right: T[] = [];
  let l = 0;
  let r = 0;
  for (const c of cards) {
    if (l <= r) {
      left.push(c);
      l += c.weight;
    } else {
      right.push(c);
      r += c.weight;
    }
  }
  return [left, right];
}

/**
 * Cards in two columns that each stack on their own, so a short card (Devices with three rows) never leaves a hole
 * beside a tall one (Countries with its map). Each card goes to the shorter column, and the last card of each column
 * stretches so both end on the same line. A `wide` card spans the full width below. On narrow screens it is one
 * column, the left column first.
 */
export function CardColumns({ cards }: { cards: readonly ColumnCard[] }) {
  const [left, right] = balanceColumns(cards.filter((c) => !c.wide));
  const wide = cards.filter((c) => c.wide);
  const column = "flex min-w-0 flex-col gap-5 [&>*:last-child]:flex-1";
  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-5 md:grid-cols-2">
        <div className={column}>{left.map((c) => <Slot key={c.key}>{c.node}</Slot>)}</div>
        {right.length > 0 && <div className={column}>{right.map((c) => <Slot key={c.key}>{c.node}</Slot>)}</div>}
      </div>
      {wide.map((c) => (
        <div key={c.key} className="min-w-0">
          {c.node}
        </div>
      ))}
    </div>
  );
}

/** A card's place in a column: a flex box, so the card inside fills it when the column stretches it. */
function Slot({ children }: { children: ReactNode }) {
  return <div className="flex min-w-0 flex-col [&>*]:flex-1">{children}</div>;
}
