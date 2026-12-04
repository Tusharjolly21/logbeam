import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "LogBeam",
  description: "Privacy-friendly web analytics",
  robots: { index: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
