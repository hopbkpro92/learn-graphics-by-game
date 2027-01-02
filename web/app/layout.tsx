import "@fontsource/be-vietnam-pro/400.css";
import "@fontsource/be-vietnam-pro/600.css";
import "@fontsource/be-vietnam-pro/800.css";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import "./globals.css";
import { LanguageSwitch } from "./language-switch";
import { currentLearner } from "../server/session.ts";
import { currentLocale } from "./locale";
import { LoginProvider, LoginStatus } from "./login";
import { MESSAGES } from "./messages";

export const metadata: Metadata = { title: "Learn Graphics by Game" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await currentLocale();
  // Reading must work without a login, and so without the database.
  const learner = await currentLearner().catch((error) => {
    console.error("Cannot read the session:", error);
    return null;
  });
  return (
    <html lang={locale}>
      <body>
        <LoginProvider locale={locale} name={learner?.name ?? null}>
          <header className="site">
            <div>
              <Link href="/">Learn Graphics by Game</Link>
              <div className="site-actions">
                <LoginStatus locale={locale} />
                <LanguageSwitch current={locale} label={MESSAGES[locale].language} />
              </div>
            </div>
          </header>
          {children}
        </LoginProvider>
      </body>
    </html>
  );
}
