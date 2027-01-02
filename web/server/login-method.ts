// How the website finds out who a Learner is. Everything else only knows this interface, so another way to log in
// means one more implementation here.
import { ldapLogin } from "./ldap.ts";

/** `username` is always written the same way for the same person, however they typed it. */
export type Identity = { username: string; name: string };

export interface LoginMethod {
  /** Stored with the Learner, so equal usernames from two methods stay two people. */
  id: string;
  /** null when the username or the password is wrong. Throws when that cannot be found out. */
  verify(username: string, password: string): Promise<Identity | null>;
}

export const loginMethod: LoginMethod = ldapLogin;
