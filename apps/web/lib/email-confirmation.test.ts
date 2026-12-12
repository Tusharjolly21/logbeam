import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { CONFIRM_EMAIL_PATH, mustConfirmEmail } from "./email-confirmation";

describe("mustConfirmEmail", () => {
  it("waits for the confirmed address only where email really goes out", () => {
    expect(mustConfirmEmail({ emailVerifiedAt: null }, true)).toBe(true);
    expect(mustConfirmEmail({ emailVerifiedAt: new Date() }, true)).toBe(false);
    // A server without a mailer prints links to its log: it must never lock its own users out.
    expect(mustConfirmEmail({ emailVerifiedAt: null }, false)).toBe(false);
  });

  it("sends people to the page the emailed link opens", () => {
    expect(CONFIRM_EMAIL_PATH).toBe("/verify-email");
  });
});

/**
 * Every page, action and route that reads the signed-in user must also wait for a confirmed address, unless
 * it is one of the pages someone needs before that: signing in or up, the confirm page itself, password
 * resets, accepting an invitation, and their own account settings.
 */
describe("signed-in code waits for a confirmed address", () => {
  const root = join(__dirname, "..");
  const BEFORE_CONFIRMING = new Set([
    "app/page.tsx", // redirects signed-in people to /dashboard, which is gated
    "app/login/page.tsx",
    "app/login/actions.ts",
    "app/signup/page.tsx",
    "app/forgot-password/page.tsx",
    "app/verify-email/page.tsx",
    "app/api/auth/email-status/route.ts", // only says whether this session's address is confirmed yet
    "app/invite/page.tsx",
    "app/invite/actions.ts",
    "app/settings/account/page.tsx",
    "app/settings/account/actions.ts",
    "components/shell/app-shell.tsx", // only renders inside gated pages
  ]);
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) return files(path);
      return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
    });

  it("checks every file that reads the session", () => {
    const ungated = [...files(join(root, "app")), ...files(join(root, "components"))]
      .map((path) => ({ path: relative(root, path), code: readFileSync(path, "utf8") }))
      .filter(({ code }) => /\b(currentSession|requireUser|currentUser)\(/.test(code))
      .filter(({ code }) => !/\b(confirmEmailFirst|getCurrentWorkspace|editableSite)\(/.test(code))
      .map(({ path }) => path)
      .filter((path) => !BEFORE_CONFIRMING.has(path));
    expect(ungated).toEqual([]);
  });
});
