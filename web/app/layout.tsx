import "@fontsource/be-vietnam-pro/400.css";
import "@fontsource/be-vietnam-pro/600.css";
import "@fontsource/be-vietnam-pro/800.css";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import "./globals.css";
import { LanguageSwitch } from "./language-switch";
import { currentLocale } from "./locale";
import { MESSAGES } from "./messages";

export const metadata: Metadata = { title: "Learn Graphics by Game" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await currentLocale();
  return (
    <html lang={locale}>
      <body>
        <header className="site">
          <div>
            <Link href="/">Learn Graphics by Game</Link>
            <LanguageSwitch current={locale} label={MESSAGES[locale].language} />
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}
