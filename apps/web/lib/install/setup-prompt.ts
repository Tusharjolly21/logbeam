/**
 * "Set up everything": the owner ticks what they want (the script, its add-ons, People, custom events, revenue, AI
 * crawlers) and copies one prompt that does it all. The text comes from the same sections the single-feature prompts
 * use, joined by combinedPrompt, so a feature reads the same whether it is copied alone or with others.
 */

import { addonsSection, INSTALL_ADDONS, type InstallAddon, installSection } from "./agent-prompt";
import { crawlersSection, eventsSection, identifySection, revenueSection } from "./feature-prompts";
import { combinedPrompt, type PromptSection } from "./prompt-builder";

export type SetupFeature = "script" | InstallAddon | "identify" | "events" | "revenue" | "crawlers";

/** Every feature, in the order the prompt's parts and the picker's rows follow. */
export const SETUP_FEATURES: readonly SetupFeature[] = ["script", "vitals", "scroll", "problems", "identify", "events", "revenue", "crawlers"];

/** Features that link visits to a person or a payment, so the site must keep a visitor id (Product mode). */
export const NEEDS_VISITOR_IDS: readonly SetupFeature[] = ["identify", "revenue"];

/** Features whose part may not fit a site (no sign-in, no payments, no server): the prompt has the agent skip those. */
export const MAY_NOT_APPLY: readonly SetupFeature[] = ["identify", "revenue", "crawlers"];

export type SetupSelection = Readonly<Record<SetupFeature, boolean>>;

/** What everything in a setup prompt needs to know about the site and this deployment. */
export interface SetupPromptContext {
  domain: string;
  /** The site's tracking tag, key and mode filled in. */
  snippet: string;
  scriptSrc: string;
  addonSrc: Record<InstallAddon, string>;
  docsUrl: string;
  hosts: { script: string; events: string };
  origins: readonly string[];
  /** The collector's origin, for the revenue API. */
  collector: string;
  /** The crawler endpoint's origin. */
  crawlerUrl: string;
  /** Absolute links to the site's Revenue and AI crawler settings, where the owner finishes those two. */
  settingsUrls: { revenue: string; crawlers: string };
}

export function selectionOf(features: Iterable<SetupFeature>): SetupSelection {
  const on = new Set(features);
  return Object.fromEntries(SETUP_FEATURES.map((f) => [f, on.has(f)])) as Record<SetupFeature, boolean>;
}

export function chosen(selection: SetupSelection): SetupFeature[] {
  return SETUP_FEATURES.filter((f) => selection[f]);
}

/**
 * What is picked when the picker opens: the script while it isn't live yet, plus whatever a feature page's link (or
 * the settings page's suggestion) asked for. A live site starts with just those, never the script it already has.
 */
export function initialSelection(features: readonly SetupFeature[], live: boolean): SetupSelection {
  return selectionOf(live ? features : ["script", ...features]);
}

/**
 * What a selection can really set up on this site. Without visitor ids (Private mode) signed-in users and payments have
 * nothing to join visits with, so they stay out of the prompt until the owner turns ids on, even when a feature
 * page's link asked for them.
 */
export function usableSelection(selection: SetupSelection, productMode: boolean): SetupSelection {
  return productMode ? selection : selectionOf(chosen(selection).filter((f) => !NEEDS_VISITOR_IDS.includes(f)));
}

/** Reads `?with=revenue,identify` (a feature page's "set up more" link): unknown names are dropped. */
export function parseFeatures(value: string | string[] | undefined): SetupFeature[] {
  const raw = (Array.isArray(value) ? value.join(",") : (value ?? "")).split(",").map((v) => v.trim());
  return SETUP_FEATURES.filter((f) => raw.includes(f));
}

/** The sections a selection makes, in order. Add-ons ride on the script's part, or get a part of their own without it. */
export function setupSections(selection: SetupSelection, ctx: SetupPromptContext): PromptSection[] {
  const addons = INSTALL_ADDONS.filter((a) => selection[a]).map((name) => ({ name, src: ctx.addonSrc[name] }));
  const sections: PromptSection[] = [];
  if (selection.script) sections.push(installSection({ domain: ctx.domain, snippet: ctx.snippet, addons, docsUrl: ctx.docsUrl, hosts: ctx.hosts, origins: ctx.origins }));
  else if (addons.length) sections.push(addonsSection({ addons, scriptSrc: ctx.scriptSrc }));
  if (selection.identify) sections.push(identifySection());
  if (selection.events) sections.push(eventsSection({ scriptSrc: ctx.scriptSrc }));
  if (selection.revenue) sections.push(revenueSection({ collector: ctx.collector, settingsUrl: ctx.settingsUrls.revenue }));
  if (selection.crawlers) sections.push(crawlersSection({ domain: ctx.domain, crawlerUrl: ctx.crawlerUrl, settingsUrl: ctx.settingsUrls.crawlers }));
  return sections;
}

/** The one prompt for everything chosen, or null when nothing is. */
export function setupPrompt(selection: SetupSelection, ctx: SetupPromptContext): string | null {
  const sections = setupSections(selection, ctx);
  return sections.length ? combinedPrompt(sections, { domain: ctx.domain, scriptSrc: ctx.scriptSrc }) : null;
}
