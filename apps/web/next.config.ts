import type { NextConfig } from "next";
import { NOINDEX_HEADER, NOINDEX_SOURCES } from "./lib/marketing/crawl-rules";
import { EMBED_HEADERS, EMBED_PATH, FRAMED_NEVER, SECURITY_HEADERS } from "./lib/security-headers";

const config: NextConfig = {
  transpilePackages: ["@logbeam/shared", "@logbeam/auth", "@logbeam/sites", "@logbeam/access-tokens", "@logbeam/oauth", "@logbeam/mcp", "@logbeam/mailer", "@logbeam/script"],
  serverExternalPackages: ["pg", "nodemailer"],
  poweredByHeader: false,
  async headers() {
    return [
      { source: FRAMED_NEVER, headers: [...SECURITY_HEADERS] },
      { source: EMBED_PATH, headers: [...EMBED_HEADERS] },
      ...NOINDEX_SOURCES.map((source) => ({ source, headers: [NOINDEX_HEADER] })),
    ];
  },
};

export default config;
