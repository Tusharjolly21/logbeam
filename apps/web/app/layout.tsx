import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import { OwnAnalytics } from "@/components/analytics/own-analytics";
import { FocusSource } from "@/components/focus-source";
import { THEME_INIT_SCRIPT } from "@/components/theme-toggle";
import { inter } from "@/lib/font";
import { siteMetadata } from "@/lib/site-metadata";
import "./globals.css";

// A function, not a constant: LOGBEAM_APP_URL is read per request (Cloudflare sets it at run time).
export function generateMetadata(): Metadata {
  return siteMetadata(process.env);
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f5f7" },
    { media: "(prefers-color-scheme: dark)", color: "#0f0f10" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: the init script may set data-theme before React sees the tag.
    <html lang="en" data-scroll-behavior="smooth" className={inter.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen">
        <FocusSource />
        {children}
        <OwnAnalytics />
      </body>
    </html>
  );
}
