import { brandForHost, brandIcon, type BrandId } from "../icons/brands";
import type { IconBody } from "../icons/fetch";
import { siteDomain } from "../icons/resolve";
import type { CardShot } from "./model";

/** Reads one file of public/logos ("google.svg") as SVG text, or null when it is not there. */
export type LogoFiles = (file: string) => Promise<string | null>;

/** The pictures an image draws, ready as data URLs: next/og (Satori) cannot reach same-origin files itself. */
export interface ShotImages {
  /** Full-colour brand marks; a brand missing here is drawn from its one-colour path. */
  art: ReadonlyMap<BrandId, string>;
  /** Favicons of other sites by domain; a domain missing here is drawn as a globe. */
  favicons: ReadonlyMap<string, string>;
  /** The shared site's own mark: a bundled logo, its favicon, or null for a globe. */
  site: { brand: BrandId | null; favicon: string | null };
}

export interface ImageSources {
  logos: LogoFiles;
  /** Fetches a favicon (lib/icons/fetch.ts), or null when remote icons are off. */
  favicon: ((domain: string) => Promise<IconBody | null>) | null;
  /** Dark images use a brand's dark-background copy where it has one. */
  dark: boolean;
}

const svgUrl = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
const bodyUrl = (b: IconBody) => `data:${b.contentType};base64,${Buffer.from(b.bytes).toString("base64")}`;

async function artFor(id: BrandId, src: ImageSources): Promise<string | null> {
  const art = brandIcon(id).art;
  if (!art) return null;
  const svg = (src.dark && art.dark ? await src.logos(`${id}-dark.svg`) : null) ?? (await src.logos(`${id}.svg`));
  return svg ? svgUrl(svg) : null;
}

/**
 * Gathers every picture the shot draws: the brand marks of its rows and of the site, and favicons for other domains.
 * Each one that cannot be had is left out, and the renderer falls back to the brand's path or a globe: a missing
 * icon never stops the image.
 */
export async function resolveImages(shot: CardShot, src: ImageSources): Promise<ShotImages> {
  const ownDomain = siteDomain(shot.site.domain);
  const siteBrand = ownDomain ? brandForHost(ownDomain) : null;
  const brands = new Set<BrandId>(siteBrand ? [siteBrand] : []);
  const domains = new Set<string>();
  for (const r of shot.rows) {
    if (r.mark?.kind === "brand") brands.add(r.mark.id);
    if (r.mark?.kind === "site") domains.add(r.mark.domain);
  }
  if (!siteBrand && ownDomain) domains.add(ownDomain);
  const fetchFavicon = src.favicon;
  const [art, favicons] = await Promise.all([
    Promise.all([...brands].map(async (id) => [id, await artFor(id, src).catch(() => null)] as const)),
    Promise.all([...domains].map(async (d) => [d, fetchFavicon ? await fetchFavicon(d).catch(() => null) : null] as const)),
  ]);
  const artMap = new Map(art.filter((e): e is readonly [BrandId, string] => e[1] !== null));
  const favMap = new Map(favicons.flatMap(([d, b]) => (b ? [[d, bodyUrl(b)] as const] : [])));
  return { art: artMap, favicons: favMap, site: { brand: siteBrand, favicon: ownDomain && !siteBrand ? (favMap.get(ownDomain) ?? null) : null } };
}
