import { ImageResponse } from "next/og";
import { ogFonts } from "./fonts";
import { PageCard, type PageCardProps } from "./page-card";
import { OG_SIZE } from "./spike-card";

/** A public page's share image: the PageCard rendered at the standard link-preview size. */
export function pageImage(props: PageCardProps): ImageResponse {
  return new ImageResponse(<PageCard {...props} />, { ...OG_SIZE, fonts: ogFonts() });
}

/** "December 9, 2026" from an ISO date, in UTC so the build machine's zone never changes it. */
export function longDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
}
