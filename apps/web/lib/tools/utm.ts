import type { MarkId } from "@/lib/icons/brands";
import type { IconName } from "@/lib/marketing/content";

/** The five UTM parameters, in the order every guide and analytics tool lists them. */
export const UTM_FIELDS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"] as const;
export type UtmField = (typeof UTM_FIELDS)[number];
export type UtmValues = Record<UtmField, string>;

/** Source, medium and campaign are the three every campaign report groups by; the other two are optional. */
export const REQUIRED_FIELDS: readonly UtmField[] = ["utm_source", "utm_medium", "utm_campaign"];

export const EMPTY_UTM: UtmValues = { utm_source: "", utm_medium: "", utm_campaign: "", utm_term: "", utm_content: "" };

/** What each parameter is for, shown beside its field and in the guide below the builder. */
export const UTM_FIELD_INFO: Record<UtmField, { label: string; icon: IconName; hint: string; example: string }> = {
  utm_source: { label: "Source", icon: "globe", hint: "Where the click comes from: the site, app or list.", example: "newsletter" },
  utm_medium: { label: "Medium", icon: "route", hint: "The kind of link: cpc, social, email, referral.", example: "email" },
  utm_campaign: { label: "Campaign", icon: "tag", hint: "The launch, sale or push this link belongs to.", example: "spring-launch" },
  utm_term: { label: "Term", icon: "filter", hint: "Optional. The paid search keyword.", example: "web-analytics" },
  utm_content: { label: "Content", icon: "layers", hint: "Optional. Tells apart two links in the same campaign.", example: "header-button" },
};

/** A place people post links, with the source and medium most teams use for it. */
export interface UtmPreset {
  id: string;
  label: string;
  /** A bundled logo, or null when the preset is drawn with `icon`. */
  mark: MarkId | null;
  icon?: IconName;
  source: string;
  medium: string;
}

export const UTM_PRESETS: readonly UtmPreset[] = [
  { id: "google-ads", label: "Google Ads", mark: "google", source: "google", medium: "cpc" },
  { id: "facebook", label: "Facebook", mark: "facebook", source: "facebook", medium: "social" },
  { id: "facebook-ads", label: "Facebook ads", mark: "facebook", source: "facebook", medium: "paid_social" },
  { id: "instagram", label: "Instagram", mark: "instagram", source: "instagram", medium: "social" },
  { id: "linkedin", label: "LinkedIn", mark: "linkedin", source: "linkedin", medium: "social" },
  { id: "x", label: "X", mark: "x", source: "x", medium: "social" },
  { id: "reddit", label: "Reddit", mark: "reddit", source: "reddit", medium: "social" },
  { id: "youtube", label: "YouTube", mark: "youtube", source: "youtube", medium: "video" },
  { id: "tiktok", label: "TikTok", mark: "tiktok", source: "tiktok", medium: "social" },
  { id: "producthunt", label: "Product Hunt", mark: "producthunt", source: "producthunt", medium: "referral" },
  { id: "newsletter", label: "Newsletter", mark: null, icon: "mail", source: "newsletter", medium: "email" },
];

/**
 * A value as analytics tools group it: trimmed, lower case, spaces as hyphens. "Spring Launch" and
 * "spring launch" would otherwise show as two campaigns.
 */
export function tidyValue(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, "-");
}

export type UtmError = "missing_url" | "bad_url" | UtmField;

export type UtmResult = { ok: true; url: string } | { ok: false; errors: readonly UtmError[] };

/**
 * The page address with the UTM tags added. Keeps the page's own query parameters and #fragment,
 * replaces any UTM tags already on it, and adds https:// when no scheme is given. Every value is
 * tidied (see tidyValue) and empty optional fields are left out.
 */
export function buildUtmUrl(page: string, values: Partial<UtmValues>): UtmResult {
  const errors: UtmError[] = [];
  const trimmed = page.trim();
  let url: URL | null = null;
  if (!trimmed) errors.push("missing_url");
  else {
    try {
      url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
      if (url.protocol !== "http:" && url.protocol !== "https:") url = null;
      else if (!url.hostname.includes(".") && url.hostname !== "localhost") url = null;
    } catch {
      url = null;
    }
    if (!url) errors.push("bad_url");
  }
  const tidy = Object.fromEntries(UTM_FIELDS.map((f) => [f, tidyValue(values[f] ?? "")])) as UtmValues;
  for (const f of REQUIRED_FIELDS) if (!tidy[f]) errors.push(f);
  if (errors.length || !url) return { ok: false, errors };
  for (const f of UTM_FIELDS) url.searchParams.delete(f);
  for (const f of UTM_FIELDS) if (tidy[f]) url.searchParams.set(f, tidy[f]);
  return { ok: true, url: url.toString() };
}

/** The words shown under a field that stops the link being built. */
export function utmErrorText(e: UtmError): string {
  if (e === "missing_url") return "Enter the page the link should open.";
  if (e === "bad_url") return "That doesn't look like a web address.";
  return `Add a ${UTM_FIELD_INFO[e].label.toLowerCase()}.`;
}
