import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@logbeam/shared"],
  serverExternalPackages: ["@clickhouse/client"],
  poweredByHeader: false,
};

export default config;
