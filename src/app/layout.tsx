import type { Metadata, Viewport } from "next";
import { DM_Sans, Fraunces } from "next/font/google";
import { motionCssVars } from "@/lib/motion";
import { siteConfig } from "@/lib/site";
import { RouteChangeNotifier } from "./route-change-notifier";
import "./globals.css";

const { siteUrl } = siteConfig();

// Titels in een serif (kookboek), tekst in een rustige schreefloze letter. next/font haalt ze bij het bouwen binnen.
const display = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", display: "swap" });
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
        {children}
      </body>
    </html>
  );
}
