// Logs Learners in with the company's LDAP directory: find the person with a reading account, then try their password.
// Passwords are never stored or logged, and neither is anything else the Learner typed.
import { randomUUID } from "node:crypto";
import { Client, InvalidCredentialsError } from "ldapts";
import type { Identity, LoginMethod } from "./login-method.ts";

const TIMEOUT_MS = 5000;

const env = process.env;
const url = env.LDAP_URL ?? "";
const startTls = env.LDAP_STARTTLS === "true";
const baseDn = env.LDAP_BASE_DN ?? "";
const usernameAttribute = env.LDAP_USERNAME_ATTRIBUTE || "uid";
const nameAttribute = env.LDAP_NAME_ATTRIBUTE || "displayName";

const configurationError = !url || !baseDn
  ? "LDAP_URL and LDAP_BASE_DN must be set"
  : !url.startsWith("ldaps://") && !startTls && env.LDAP_ALLOW_INSECURE !== "true"
    ? "the connection would not be encrypted: use ldaps:// or LDAP_STARTTLS=true"
    : null;

/** RFC 4515: the characters that mean something in a filter become plain text. */
const escapeFilter = (value: string) =>
  value.replace(/[\\*()\0]/g, (char) => `\\${char.charCodeAt(0).toString(16).padStart(2, "0")}`);

async function connected<Result>(use: (client: Client) => Promise<Result>): Promise<Result> {
  const client = new Client({ url, timeout: TIMEOUT_MS, connectTimeout: TIMEOUT_MS });
  try {
    if (startTls) await client.startTLS({ servername: new URL(url).hostname });
    return await use(client);
  } finally {
    await client.unbind().catch(() => {});
  }
}

const findPerson = (username: string) =>
  connected(async (client) => {
    if (env.LDAP_BIND_DN) {
      await client.bind(env.LDAP_BIND_DN, env.LDAP_BIND_PASSWORD ?? "").catch((error) => {
        throw new Error("Could not log in to LDAP as LDAP_BIND_DN", { cause: error });
      });
    }
    const { searchEntries } = await client.search(baseDn, {
      filter: `(&(${usernameAttribute}=${escapeFilter(username)})${env.LDAP_FILTER ?? ""})`,
      attributes: [usernameAttribute, nameAttribute],
    });
    return searchEntries.length === 1 ? searchEntries[0] : null;
  });

const passwordIsRight = (dn: string, password: string) =>
  connected((client) =>
    client.bind(dn, password).then(
      () => true,
      (error) => {
        if (error instanceof InvalidCredentialsError) return false;
        throw error;
      },
    ),
  );

export const ldapLogin: LoginMethod = {
  id: "ldap",
  async verify(username, password): Promise<Identity | null> {
    if (configurationError) throw new Error(`LDAP is not used: ${configurationError}`);
    // LDAP accepts an empty password for any account, as an anonymous visitor.
    if (!username || !password) return null;
    const person = await findPerson(username);
    // An unknown name takes the same steps as a wrong password, so the time does not tell them apart.
    const right = await passwordIsRight(person?.dn ?? `cn=${randomUUID()},${baseDn}`, password);
    if (!person || !right) return null;
    const text = (attribute: string) => [person[attribute]].flat()[0]?.toString();
    const canonical = text(usernameAttribute);
    if (!canonical) throw new Error(`LDAP gave no ${usernameAttribute} for the account`);
    return { username: canonical.toLowerCase(), name: text(nameAttribute) || canonical };
  },
};
