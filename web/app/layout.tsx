import "@fontsource/be-vietnam-pro/400.css";
import "@fontsource/be-vietnam-pro/600.css";
import "@fontsource/be-vietnam-pro/800.css";
import "@fontsource/vt323/400.css";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import "./globals.css";
import { LanguageSwitch } from "./language-switch";
import { currentLearner } from "../server/session.ts";
import { currentLocale } from "./locale";
import { LoginProvider, LoginStatus } from "./login";
import { MESSAGES } from "./messages";
import { currentTheme } from "./theme";
import { ThemeSwitch } from "./theme-switch";

export const metadata: Metadata = { title: "Learn Graphics by Game" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await currentLocale();
  const theme = await currentTheme();
  // Reading must work without a login, and so without the database.
  const learner = await currentLearner().catch((error) => {
    console.error("Cannot read the session:", error);
    return null;
  });
  return (
    <html lang={locale} data-theme={theme}>
      <body>
        <LoginProvider locale={locale} name={learner?.name ?? null}>
          <header className="site">
            <div>
              <Link href="/">Learn Graphics by Game</Link>
              <div className="site-actions">
                <LoginStatus locale={locale} />
                <ThemeSwitch current={theme} label={MESSAGES[locale].theme} names={MESSAGES[locale].themes} />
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
