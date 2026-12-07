/**
 * The instant before which a workspace that keeps `months` of events loses them: the start of the
 * UTC day `months` calendar months before `now`. Days past the end of a shorter month clamp to its
 * last day (31 March minus one month is 28 or 29 February), so the cutoff never jumps forward.
 */
export function retentionCutoff(now: Date, months: number): Date {
  if (!Number.isInteger(months) || months < 1) throw new RangeError(`retention must be a whole number of months, at least 1 (got ${months})`);
  const total = now.getUTCFullYear() * 12 + now.getUTCMonth() - months;
  const year = Math.floor(total / 12);
  const month = total - year * 12;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(now.getUTCDate(), lastDay)));
}
