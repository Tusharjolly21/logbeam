import { ImageResponse } from "next/og";
import { BRAND_ICON_DATA } from "../icons/brand-icons.generated";
import type { MarkId } from "../icons/brands";
import { ogFonts } from "./fonts";
import { PageCard, type PageCardProps } from "./page-card";
import { OG_SIZE } from "./size";

/** A public page's share image: the PageCard rendered at the standard link-preview size. */
export function pageImage(props: PageCardProps): ImageResponse {
  return new ImageResponse(<PageCard {...props} />, { ...OG_SIZE, fonts: ogFonts() });
}

/** "December 9, 2026" from an ISO date, in UTC so the build machine's zone never changes it. */
export function longDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
}

/** The top-right pill for a product or framework: its logo in its brand colour, or white for a near-black mark (the card is dark). */
export function markBadge(mark: MarkId, label: string): NonNullable<PageCardProps["badge"]> {
  const icon = BRAND_ICON_DATA[mark];
  return { path: icon.path, color: icon.color ?? "#ffffff", label };
}
