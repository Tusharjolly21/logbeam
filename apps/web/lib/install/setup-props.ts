import type { Site } from "@logbeam/sites";
import { settingsHref } from "@/components/shell/settings-nav";
import { siteUrl } from "@/lib/site-metadata";
import { addonScriptUrl, collectorUrl, crawlerUrl, scriptUrl } from "@/lib/sites-core";
import { addonTag, agentAddonPrompt } from "./agent-prompt";
import { crawlersPrompt, eventsPrompt, identifyPrompt, revenuePrompt } from "./feature-prompts";
import { setupEverythingPath } from "./paths";

type Env = Record<string, string | undefined>;

/** A feature's setup, ready for SetupSteps: the prompt to copy, and where its settings live (in-app path). */
export interface FeatureSetup {
  prompt: string;
  settingsPath?: string;
  /** Install settings with this feature ticked, to set it up together with others in one prompt. */
  everythingHref: string;
}

type SiteInfo = Pick<Site, "id" | "domain">;

const absolute = (path: string, env: Env) => new URL(path, siteUrl(env)).toString();

export function identifySetup(site: SiteInfo, env: Env = process.env): FeatureSetup {
  return { prompt: identifyPrompt({ domain: site.domain, scriptSrc: scriptUrl(env) }), everythingHref: setupEverythingPath(site.id, "identify") };
}

export function eventsSetup(site: SiteInfo, env: Env = process.env): FeatureSetup {
  return { prompt: eventsPrompt({ domain: site.domain, scriptSrc: scriptUrl(env) }), everythingHref: setupEverythingPath(site.id, "events") };
}

export function revenueSetup(site: SiteInfo, env: Env = process.env): FeatureSetup {
  const settingsPath = settingsHref(site.id, "revenue");
  return {
    prompt: revenuePrompt({ domain: site.domain, scriptSrc: scriptUrl(env), collector: new URL(collectorUrl(env)).origin, settingsUrl: absolute(settingsPath, env) }),
    settingsPath,
    everythingHref: setupEverythingPath(site.id, "revenue"),
  };
}

export function crawlersSetup(site: SiteInfo, env: Env = process.env): FeatureSetup {
  const settingsPath = settingsHref(site.id, "crawlers");
  return {
    prompt: crawlersPrompt({ domain: site.domain, crawlerUrl: new URL(crawlerUrl(env)).origin, settingsUrl: absolute(settingsPath, env) }),
    settingsPath,
    everythingHref: setupEverythingPath(site.id, "crawlers"),
  };
}

export function problemsSetup(site: SiteInfo, env: Env = process.env): FeatureSetup & { tag: string } {
  const src = addonScriptUrl("problems", env);
  return { prompt: agentAddonPrompt({ domain: site.domain, addon: "problems", src, scriptSrc: scriptUrl(env) }), tag: addonTag(src), everythingHref: setupEverythingPath(site.id, "problems") };
}

export function vitalsSetup(site: SiteInfo, env: Env = process.env): FeatureSetup & { tag: string } {
  const src = addonScriptUrl("vitals", env);
  return { prompt: agentAddonPrompt({ domain: site.domain, addon: "vitals", src, scriptSrc: scriptUrl(env) }), tag: addonTag(src), everythingHref: setupEverythingPath(site.id, "vitals") };
}
