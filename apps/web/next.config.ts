import type { NextConfig } from "next";
import { NOINDEX_HEADER, NOINDEX_SOURCES } from "./lib/marketing/crawl-rules";
import { EMBED_HEADERS, EMBED_PATH, FRAMED_NEVER, SECURITY_HEADERS } from "./lib/security-headers";

const config: NextConfig = {
  transpilePackages: ["@logbeam/shared", "@logbeam/auth", "@logbeam/sites", "@logbeam/access-tokens", "@logbeam/oauth", "@logbeam/mcp", "@logbeam/mailer", "@logbeam/script"],
  serverExternalPackages: ["pg", "nodemailer"],
  poweredByHeader: false,
  async redirects() {
    return [
      // There is no blog. Google found a link to this address (Search Console, 12 Dec 2026) and logged it as a 404;
      // the page it means is the cookieless analytics feature page.
      { source: "/blog/cookieless-analytics", destination: "/features/cookieless-analytics", permanent: true },
    ];
  },
  async headers() {
    return [
      { source: FRAMED_NEVER, headers: [...SECURITY_HEADERS] },
      { source: EMBED_PATH, headers: [...EMBED_HEADERS] },
      ...NOINDEX_SOURCES.map((source) => ({ source, headers: [NOINDEX_HEADER] })),
    ];
  },
};

export default config;
