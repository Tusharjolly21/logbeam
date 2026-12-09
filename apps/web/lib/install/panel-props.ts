import { installSnippet } from "@logbeam/sites";
import type { Site } from "@logbeam/sites";
import type { InstallStatus } from "@/lib/install-status/types";
import { DOCS_HUB } from "@/lib/docs/seo";
import { siteUrl } from "@/lib/site-metadata";
import { addonScriptUrl, collectorUrl, scriptUrl } from "@/lib/sites-core";
import type { InstallAddon } from "./agent-prompt";

type Env = Record<string, string | undefined>;

/** What every install view needs about a site, built once on the server so settings, setup and Overview agree. */
export interface InstallSiteProps {
  siteId: string;
  domain: string;
  snippet: string;
  publicKey: string;
  modeLabel: string;
  addonSrc: Record<InstallAddon, string>;
  docsUrl: string;
  hosts: { script: string; events: string };
  origins: string[];
  initialStatus: InstallStatus | null;
}

export function installSiteProps(site: Pick<Site, "id" | "domain" | "publicKey" | "mode" | "allowedOrigins">, initialStatus: InstallStatus | null, env: Env = process.env): InstallSiteProps {
  return {
    siteId: site.id,
    domain: site.domain,
    snippet: installSnippet(site, scriptUrl(env)),
    publicKey: site.publicKey,
    modeLabel: site.mode === "product" ? "Product mode" : "Private mode, no cookies",
    addonSrc: { vitals: addonScriptUrl("vitals", env), scroll: addonScriptUrl("scroll", env) },
    docsUrl: new URL(DOCS_HUB.path, siteUrl(env)).toString(),
    hosts: { script: new URL(scriptUrl(env)).origin, events: new URL(collectorUrl(env)).origin },
    origins: site.allowedOrigins,
    initialStatus,
  };
}
