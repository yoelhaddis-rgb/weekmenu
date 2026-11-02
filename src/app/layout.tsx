import type { Metadata, Viewport } from "next";
import { siteConfig } from "@/lib/site";
import "./globals.css";

const { siteUrl } = siteConfig();

export const metadata: Metadata = {
  ...(siteUrl && { metadataBase: new URL(siteUrl) }),
  title: { default: "Weekmenu", template: "%s · Weekmenu" },
  description: "Een weekmenu waarvan je mandje bij Albert Heijn zo goed mogelijk wordt opgebruikt.",
  robots: { index: false, follow: false },
  openGraph: {
    title: "Weekmenu",
    description: "Recepten voor 2 personen, zo gekozen dat je hele AH-verpakkingen opgebruikt. Eén link vult je mandje.",
    locale: "nl_NL",
    type: "website",
  },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="nl">
      <body className="antialiased">{children}</body>
    </html>
  );
}
