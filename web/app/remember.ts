const ONE_YEAR = 365 * 24 * 60 * 60;

/** Keeps a choice of the reader in this browser, where the server can read it too. */
export function remember(name: string, value: string) {
  document.cookie = `${name}=${value}; path=/; max-age=${ONE_YEAR}; samesite=lax`;
}
