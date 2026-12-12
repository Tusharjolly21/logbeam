import { DEFAULT_CATALOG } from "@logbeam/billing";

/**
 * Whether LogBeam takes a waitlist instead of sign-ups. While payments are not live, a "Start free trial"
 * button would lead to a checkout that cannot take a card, so every public call to action says
 * "Join the waitlist" and opens /waitlist, which keeps the visitor's email (lib/waitlist).
 *
 * Flip to false once a real Polar checkout works and LOGBEAM_ALLOW_SIGNUP=1 is set: every button goes back
 * to /signup and its trial wording, and /waitlist sends visitors to /signup.
 */
export const WAITLIST_MODE = false;

export const WAITLIST_PATH = "/waitlist";
export const SIGNUP_PATH = "/signup";

/** Every public call-to-action string, for one mode. Components read these instead of writing their own. */
export interface LaunchCopy {
  waitlist: boolean;
  /** Where the primary button goes. */
  href: typeof WAITLIST_PATH | typeof SIGNUP_PATH;
  /** The primary button: header, footer, pricing, docs, compare and feature pages. */
  label: string;
  /** The hero's bigger button. */
  heroLabel: string;
  /** Tight spaces: the demo's phone bar. */
  compactLabel: string;
  /** Under the pricing card. */
  pricingNote: string;
  /** The closing section of the landing page. */
  closingLine: string;
  /** The card at the end of every docs page. */
  docsLine: string;
  /** The card at the end of glossary pages, after "One script tag, no cookies." */
  tryLine: string;
  /** The demo's sidebar card. */
  demoLine: string;
  /** What an edit in the public demo answers. */
  demoReadOnly: string;
  /** The page in the sitemap and llms.txt that visitors start from. */
  startPage: { path: typeof WAITLIST_PATH | typeof SIGNUP_PATH; name: string; summary: string };
}

export function launchCopy(waitlist: boolean = WAITLIST_MODE, trialDays: number = DEFAULT_CATALOG.trial.days): LaunchCopy {
  if (waitlist)
    return {
      waitlist,
      href: WAITLIST_PATH,
      label: "Join the waitlist",
      heroLabel: "Join the waitlist",
      compactLabel: "Join waitlist",
      pricingNote: `Opening soon, with a ${trialDays}-day free trial on any plan. Join the waitlist and we'll email you the day it opens.`,
      closingLine: `Add one line to your site and watch the first visitors arrive. LogBeam opens for new accounts soon: join the waitlist and we'll email you once, the day you can start.`,
      docsLine: "Join the waitlist. The day LogBeam opens, add your site and copy the tag with the key filled in.",
      tryLine: "Join the waitlist and we'll email you the day LogBeam opens.",
      demoLine: "LogBeam opens for new accounts soon. Join the waitlist to hear the day it does.",
      demoReadOnly: "This is the live demo, so nothing here can be changed. Join the waitlist to set up your own site when LogBeam opens.",
      startPage: { path: WAITLIST_PATH, name: "Waitlist", summary: `Join the waitlist: LogBeam opens for new accounts soon, with a ${trialDays}-day free trial on any plan.` },
    };
  return {
    waitlist,
    href: SIGNUP_PATH,
    label: "Start free trial",
    heroLabel: `Start your ${trialDays}-day free trial`,
    compactLabel: "Start free",
    pricingNote: `${trialDays}-day free trial on any plan. Add a card to start; cancel before it ends and pay nothing.`,
    closingLine: `Add one line to your site and watch the first visitors arrive. ${trialDays} days free, and nothing is charged until the trial ends.`,
    docsLine: "Start a free trial, add your site, and copy the tag with the key filled in.",
    tryLine: "Start a free trial and see your first visits in a minute.",
    demoLine: "Add one script tag and your numbers show up in a minute.",
    demoReadOnly: "This is the live demo, so nothing here can be changed. Start a free trial to set up your own site.",
    startPage: { path: SIGNUP_PATH, name: "Sign up", summary: "Create an account and start a free trial on any plan." },
  };
}

/** The copy for the mode the site is in now. */
export const LAUNCH = launchCopy();

type PageRoute = "show" | "redirect" | "not_found";

/**
 * /signup: the form when sign-up is open (LOGBEAM_ALLOW_SIGNUP=1, so the owner can still test it during the
 * waitlist), else the waitlist while it runs, else a 404 as before.
 */
export function signupRoute(signupOpen: boolean, waitlist: boolean = WAITLIST_MODE): PageRoute {
  if (signupOpen) return "show";
  return waitlist ? "redirect" : "not_found";
}

/** /waitlist: the form while the waitlist runs; afterwards it sends visitors to /signup when that is open. */
export function waitlistRoute(signupOpen: boolean, waitlist: boolean = WAITLIST_MODE): PageRoute {
  if (waitlist) return "show";
  return signupOpen ? "redirect" : "not_found";
}

/** The "No account yet?" link under the log-in form, if there is anywhere to send a new visitor. */
export function newAccountLink(signupOpen: boolean, waitlist: boolean = WAITLIST_MODE): { href: string; label: string } | null {
  if (waitlist) return { href: WAITLIST_PATH, label: "Join the waitlist" };
  return signupOpen ? { href: SIGNUP_PATH, label: "Sign up" } : null;
}
