import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { LogoFiles } from "./images";

/** Only plain file names of public/logos are ever read. */
const FILE = /^[a-z0-9-]+\.svg$/;

interface AssetsBinding {
  fetch(input: string): Promise<Response>;
}

function assets(): AssetsBinding | null {
  try {
    return (getCloudflareContext().env as { ASSETS?: AssetsBinding }).ASSETS ?? null;
  } catch {
    // Not on Cloudflare (Node: next dev, next start, tests).
    return null;
  }
}

/**
 * The brand marks in public/logos. On Cloudflare they are static assets, read through the ASSETS binding (a Worker
 * cannot fetch its own domain); on Node they are files next to the app.
 */
export const logoFiles: LogoFiles = async (file) => {
  if (!FILE.test(file)) return null;
  const binding = assets();
  if (binding) {
    const res = await binding.fetch(`https://assets.local/logos/${file}`);
    return res.ok ? res.text() : null;
  }
  return readFile(join(process.cwd(), "public/logos", file), "utf8").catch(() => null);
};
