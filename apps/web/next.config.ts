import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@logbeam/shared", "@logbeam/auth", "@logbeam/sites", "@logbeam/access-tokens", "@logbeam/mcp"],
  serverExternalPackages: ["@clickhouse/client", "pg"],
  poweredByHeader: false,
};

export default config;
