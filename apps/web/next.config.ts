import type { NextConfig } from "next";
import { SECURITY_HEADERS } from "./lib/security-headers";

const config: NextConfig = {
  transpilePackages: ["@logbeam/shared", "@logbeam/auth", "@logbeam/sites", "@logbeam/access-tokens", "@logbeam/oauth", "@logbeam/mcp", "@logbeam/mailer"],
  serverExternalPackages: ["pg", "nodemailer"],
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: [...SECURITY_HEADERS] }];
  },
};

export default config;
