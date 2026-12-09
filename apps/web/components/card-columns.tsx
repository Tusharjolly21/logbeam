import { Children, type ReactNode } from "react";

/**
 * Cards in two columns that each stack on their own, so a short card (Devices with one row) never
 * leaves a hole beside a tall one (Countries with its map). Cards go left, right, left... in order;
 * on narrow screens they become one column, the left column first.
 */
export function CardColumns({ children }: { children: ReactNode }) {
  const cards = Children.toArray(children).filter(Boolean);
  const left = cards.filter((_, i) => i % 2 === 0);
  const right = cards.filter((_, i) => i % 2 === 1);
  return (
    <div className="grid items-start gap-5 md:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-5">{left}</div>
      {right.length > 0 && <div className="flex min-w-0 flex-col gap-5">{right}</div>}
    </div>
  );
}
