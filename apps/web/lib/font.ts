import localFont from "next/font/local";

/**
 * Inter's Latin range, self-hosted through next/font so the page head preloads it and the fallback font is
 * sized to match (no shift when it swaps in). Other scripts (Latin Extended, Cyrillic, Greek, Vietnamese)
 * still come from @fontsource-variable/inter, imported in the root layout, which the browser fetches only
 * when a page uses them.
 */
export const inter = localFont({
  src: [{ path: "../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2", weight: "100 900", style: "normal" }],
  variable: "--font-inter",
  display: "swap",
  adjustFontFallback: "Arial",
  declarations: [
    {
      prop: "unicode-range",
      value: "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD",
    },
  ],
});
