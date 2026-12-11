import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { LAUNCH, launchCopy, newAccountLink, signupRoute, WAITLIST_MODE, waitlistRoute } from "./launch";
import { publicPages } from "./public-pages";

const WEB = new URL("../../", import.meta.url).pathname;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "node_modules" ? [] : sourceFiles(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

describe("launch copy", () => {
  it("sends every button to the waitlist while it runs, and to sign-up after", () => {
    const w = launchCopy(true, 14);
    expect(w).toMatchObject({ waitlist: true, href: "/waitlist", label: "Join the waitlist", heroLabel: "Join the waitlist" });
    const open = launchCopy(false, 14);
    expect(open).toMatchObject({ waitlist: false, href: "/signup", label: "Start free trial", heroLabel: "Start your 14-day free trial" });
  });

  it("never promises a trial that can start today while the waitlist runs", () => {
    const strings = Object.values(launchCopy(true, 14)).flatMap((v) => (typeof v === "string" ? [v] : typeof v === "object" ? Object.values(v).map(String) : []));
    for (const s of strings) {
      expect(s).not.toMatch(/start (a|your) (free|\d+-day)|start free|add a card/i);
      expect(s).not.toMatch(/\/signup/);
    }
  });

  it("names the trial length it is given", () => {
    expect(launchCopy(true, 30).pricingNote).toContain("30-day free trial");
    expect(launchCopy(false, 30).closingLine).toContain("30 days free");
  });

  it("puts the page visitors start from in the sitemap", () => {
    const paths = publicPages().map((p) => p.path);
    expect(paths).toContain(LAUNCH.startPage.path);
    expect(paths).not.toContain(WAITLIST_MODE ? "/signup" : "/waitlist");
  });
});

describe("routes", () => {
  it("/signup shows the form when sign-up is open, else the waitlist while it runs, else 404", () => {
    expect(signupRoute(true, true)).toBe("show");
    expect(signupRoute(false, true)).toBe("redirect");
    expect(signupRoute(true, false)).toBe("show");
    expect(signupRoute(false, false)).toBe("not_found");
  });

  it("/waitlist shows while it runs; afterwards it sends to /signup when that is open", () => {
    expect(waitlistRoute(false, true)).toBe("show");
    expect(waitlistRoute(true, true)).toBe("show");
    expect(waitlistRoute(true, false)).toBe("redirect");
    expect(waitlistRoute(false, false)).toBe("not_found");
  });

  it("log in links the waitlist while it runs, sign-up only when open", () => {
    expect(newAccountLink(false, true)).toEqual({ href: "/waitlist", label: "Join the waitlist" });
    expect(newAccountLink(true, false)).toEqual({ href: "/signup", label: "Sign up" });
    expect(newAccountLink(false, false)).toBeNull();
  });
});

describe("one switch", () => {
  // Public pages must take their buttons from LAUNCH, so flipping WAITLIST_MODE changes all of them.
  // The signed-in billing page is the one place that really starts a trial.
  const ALLOWED = [/^app\/billing\//, /^lib\/billing/, /^lib\/marketing\/launch\.ts$/, /^app\/signup\//];
  const files = [...sourceFiles(join(WEB, "app")), ...sourceFiles(join(WEB, "components")), ...sourceFiles(join(WEB, "lib"))]
    .map((f) => relative(WEB, f))
    .filter((f) => !ALLOWED.some((re) => re.test(f)));

  const PATTERNS = [/href=["'{]+\/signup/, /href:\s*["']\/signup/, />\s*Start (free trial|free|your \{)/, /Start a free trial/];

  it("no public page has a hard-coded sign-up button", () => {
    expect(files.length).toBeGreaterThan(100);
    const offenders = files.filter((f) => {
      const src = readFileSync(join(WEB, f), "utf8");
      return PATTERNS.some((re) => re.test(src));
    });
    expect(offenders).toEqual([]);
  });

  it("would catch one", () => {
    for (const src of ['<Link href="/signup" className="btn">', "{ href: \"/signup\", label: \"x\" }", "<Link href={x}>\n  Start free trial", "Start a free trial today"])
      expect(PATTERNS.some((re) => re.test(src))).toBe(true);
  });
});
