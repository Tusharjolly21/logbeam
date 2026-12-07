import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@logbeam/shared", "@logbeam/auth", "@logbeam/sites", "@logbeam/access-tokens", "@logbeam/mcp", "@logbeam/mailer"],
  serverExternalPackages: ["@clickhouse/client", "pg", "nodemailer"],
  poweredByHeader: false,
};

export default config;
