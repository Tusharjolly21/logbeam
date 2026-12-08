import type { NextConfig } from "next";
import { EMBED_HEADERS, EMBED_PATH, FRAMED_NEVER, SECURITY_HEADERS } from "./lib/security-headers";

const config: NextConfig = {
  transpilePackages: ["@logbeam/shared", "@logbeam/auth", "@logbeam/sites", "@logbeam/access-tokens", "@logbeam/oauth", "@logbeam/mcp", "@logbeam/mailer"],
  serverExternalPackages: ["pg", "nodemailer"],
  poweredByHeader: false,
  async headers() {
    return [
      { source: FRAMED_NEVER, headers: [...SECURITY_HEADERS] },
      { source: EMBED_PATH, headers: [...EMBED_HEADERS] },
    ];
  },
};

export default config;
