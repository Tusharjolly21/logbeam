import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@logbeam/shared", "@logbeam/auth", "@logbeam/sites"],
  serverExternalPackages: ["@clickhouse/client", "pg"],
  poweredByHeader: false,
};

export default config;
