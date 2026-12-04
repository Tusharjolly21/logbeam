/**
 * Page goal patterns. `*` matches within one path segment, `**` across segments:
 *   "/pricing"   -> only /pricing
 *   "/blog/*"    -> /blog/a, not /blog/a/b
 *   "/docs/**"   -> /docs/, /docs/a, /docs/a/b
 * The result is an anchored regular expression that means the same in JavaScript and in
 * ClickHouse's match() (RE2), so both stats adapters agree.
 */
export function pathPatternToRegex(pattern: string): string {
  let out = "^";
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i]!;
    if (c === "*") {
      if (pattern[i + 1] === "*") {
        out += ".*";
        i++;
      } else out += "[^/]*";
    } else out += /[\\^$.|?+()[\]{}]/.test(c) ? `\\${c}` : c;
  }
  return `${out}$`;
}

export function pathMatches(pattern: string, path: string): boolean {
  return new RegExp(pathPatternToRegex(pattern)).test(path);
}
