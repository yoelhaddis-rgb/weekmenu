"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS: { href: string; label: string; match: string[] }[] = [
  { href: "/demo/kies", label: "Kies zelf", match: ["/demo/kies", "/demo/mandje", "/demo/recept", "/demo/wissel"] },
  { href: "/demo", label: "Verras me", match: ["/demo"] },
  { href: "/demo/advies", label: "Vraag het", match: ["/demo/advies"] },
];

/** Vaste kop met de theedoekrand. Op de persoonlijke pilotpagina's alleen de naam, zonder demomenu. */
export function SiteHeader() {
  const path = usePathname();
  const pilot = path.startsWith("/menu");
  const active = (item: (typeof ITEMS)[number]) => item.match.some((m) => (m === "/demo" ? path === m : path.startsWith(m)));
  return (
    <header className="border-b border-line bg-card">
      <div className="theedoek" aria-hidden="true" />
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 px-4 py-1 md:px-8">
        {pilot ? (
          <span className="flex min-h-11 items-center font-display text-xl font-bold">Weekmenu</span>
        ) : (
          <Link href="/" className="flex min-h-11 items-center font-display text-xl font-bold">
            Weekmenu
          </Link>
        )}
        {!pilot && (
          <nav aria-label="Hoofdmenu">
            <ul className="-mx-2 flex">
              {ITEMS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active(item) ? "page" : undefined}
                    className="flex min-h-11 items-center px-2 text-sm font-medium decoration-terra decoration-2 underline-offset-8 hover:underline aria-[current=page]:font-bold aria-[current=page]:underline sm:px-3"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
    </header>
  );
}
