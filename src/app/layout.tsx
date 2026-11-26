import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, DM_Sans } from "next/font/google";
import { motionCssVars } from "@/lib/motion";
import { siteConfig } from "@/lib/site";
import { RouteChangeNotifier } from "./route-change-notifier";
import { SiteHeader } from "./site-header";
import "./globals.css";

const { siteUrl } = siteConfig();

// Titels in een eigenwijze displayletter, tekst in een rustige schreefloze. next/font haalt ze bij het bouwen binnen.
const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage", display: "swap" });
const sans = DM_Sans({ subsets: ["latin"], variable: "--font-dm-sans", display: "swap" });

export const metadata: Metadata = {
  ...(siteUrl && { metadataBase: new URL(siteUrl) }),
  title: { default: "Weekmenu", template: "%s · Weekmenu" },
  description: "Een weekmenu waarvan je mandje bij Albert Heijn zo goed mogelijk wordt opgebruikt.",
  robots: { index: false, follow: false },
  openGraph: {
    title: "Weekmenu",
    description: "Kies je gerechten voor 1 tot 6 personen, zo dat je hele AH-verpakkingen opgaan. Eén link vult je mandje.",
    locale: "nl_NL",
    type: "website",
  },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="nl" className={`${display.variable} ${sans.variable}`} style={motionCssVars()}>
      <body className="font-sans antialiased">
        <RouteChangeNotifier />
        <a href="#inhoud" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:bg-card focus:px-4 focus:py-3">Naar de inhoud</a>
        <SiteHeader />
        <div id="inhoud">{children}</div>
      </body>
    </html>
  );
}
