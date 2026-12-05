export const PAGE_SIZE = 50;
export const MAX_ROWS = 500;

/** `?limit=` rounded down to a whole number of pages, between one page and MAX_ROWS. Anything invalid is one page. */
export function parseLimit(value: string | undefined): number {
  const n = Number.parseInt(value ?? "", 10);
  return Number.isFinite(n) && n >= PAGE_SIZE ? Math.min(MAX_ROWS, Math.floor(n / PAGE_SIZE) * PAGE_SIZE) : PAGE_SIZE;
}
