import type { Site } from "@logbeam/sites";
import { settingsHref } from "@/components/shell/settings-nav";
import { siteUrl } from "@/lib/site-metadata";
import { addonScriptUrl, collectorUrl, crawlerUrl, scriptUrl } from "@/lib/sites-core";
import { addonTag, agentAddonPrompt } from "./agent-prompt";
import { crawlersPrompt, eventsPrompt, identifyPrompt, revenuePrompt } from "./feature-prompts";

type Env = Record<string, string | undefined>;

/** A feature's setup, ready for SetupSteps: the prompt to copy, and where its settings live (in-app path). */
export interface FeatureSetup {
  prompt: string;
  settingsPath?: string;
}

type SiteInfo = Pick<Site, "id" | "domain">;

const absolute = (path: string, env: Env) => new URL(path, siteUrl(env)).toString();

export function identifySetup(site: SiteInfo, env: Env = process.env): FeatureSetup {
  return { prompt: identifyPrompt({ domain: site.domain, scriptSrc: scriptUrl(env) }) };
}

export function eventsSetup(site: SiteInfo, env: Env = process.env): FeatureSetup {
  return { prompt: eventsPrompt({ domain: site.domain, scriptSrc: scriptUrl(env) }) };
}

export function revenueSetup(site: SiteInfo, env: Env = process.env): FeatureSetup {
  const settingsPath = settingsHref(site.id, "revenue");
  return {
    prompt: revenuePrompt({ domain: site.domain, scriptSrc: scriptUrl(env), collector: new URL(collectorUrl(env)).origin, settingsUrl: absolute(settingsPath, env) }),
    settingsPath,
  };
}

export function crawlersSetup(site: SiteInfo, env: Env = process.env): FeatureSetup {
  const settingsPath = settingsHref(site.id, "crawlers");
  return {
    prompt: crawlersPrompt({ domain: site.domain, crawlerUrl: new URL(crawlerUrl(env)).origin, settingsUrl: absolute(settingsPath, env) }),
    settingsPath,
  };
}

export function vitalsSetup(site: SiteInfo, env: Env = process.env): FeatureSetup & { tag: string } {
  const src = addonScriptUrl("vitals", env);
  return { prompt: agentAddonPrompt({ domain: site.domain, addon: "vitals", src, scriptSrc: scriptUrl(env) }), tag: addonTag(src) };
}
