// The language is a choice of the reader, not part of the address, so a link opens in the language of whoever opens it.
import { LOCALES, type Locale } from "@lgbg/content";
import { cookies } from "next/headers";

export async function currentLocale(): Promise<Locale> {
  const chosen = (await cookies()).get("locale")?.value;
  return LOCALES.find((locale) => locale === chosen) ?? "en";
}
