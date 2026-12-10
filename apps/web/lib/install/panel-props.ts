import { installSnippet } from "@logbeam/sites";
import type { Site } from "@logbeam/sites";
import type { InstallStatus } from "@/lib/install-status/types";
import { DOCS_HUB } from "@/lib/docs/seo";
import { siteUrl } from "@/lib/site-metadata";
import { settingsHref } from "@/components/shell/settings-nav";
import { addonScriptUrl, collectorUrl, crawlerUrl, scriptUrl } from "@/lib/sites-core";
import type { InstallAddon } from "./agent-prompt";
import type { SetupPromptContext } from "./setup-prompt";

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
  /** Whether the site keeps a visitor id: People and Revenue need it. */
  productMode: boolean;
  /** Everything the "set up everything" prompt needs. */
  setup: SetupPromptContext;
}

export function installSiteProps(site: Pick<Site, "id" | "domain" | "publicKey" | "mode" | "allowedOrigins">, initialStatus: InstallStatus | null, env: Env = process.env): InstallSiteProps {
  const absolute = (path: string) => new URL(path, siteUrl(env)).toString();
  const snippet = installSnippet(site, scriptUrl(env));
  const addonSrc = { vitals: addonScriptUrl("vitals", env), scroll: addonScriptUrl("scroll", env), problems: addonScriptUrl("problems", env) };
  const docsUrl = absolute(DOCS_HUB.path);
  const hosts = { script: new URL(scriptUrl(env)).origin, events: new URL(collectorUrl(env)).origin };
  return {
    siteId: site.id,
    domain: site.domain,
    snippet,
    publicKey: site.publicKey,
    modeLabel: site.mode === "product" ? "Product mode" : "Private mode, no cookies",
    addonSrc,
    docsUrl,
    hosts,
    origins: site.allowedOrigins,
    initialStatus,
    productMode: site.mode === "product",
    setup: {
      domain: site.domain,
      snippet,
      scriptSrc: scriptUrl(env),
      addonSrc,
      docsUrl,
      hosts,
      origins: site.allowedOrigins,
      collector: hosts.events,
      crawlerUrl: new URL(crawlerUrl(env)).origin,
      settingsUrls: { revenue: absolute(settingsHref(site.id, "revenue")), crawlers: absolute(settingsHref(site.id, "crawlers")) },
    },
  };
}
