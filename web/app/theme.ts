// How the site looks is a choice of the reader, kept in the browser like the language.
import { cookies } from "next/headers";

export const THEMES = ["light", "dark", "retro"] as const;
export type Theme = (typeof THEMES)[number];

export async function currentTheme(): Promise<Theme> {
  const chosen = (await cookies()).get("theme")?.value;
  return THEMES.find((theme) => theme === chosen) ?? "light";
}
