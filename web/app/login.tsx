"use client";

// Logging in happens in a dialog over the page, so the Learner never leaves the Challenge or the code they wrote.
import type { Locale } from "@lgbg/content";
import { useRouter } from "next/navigation";
import { createContext, useContext, useRef, useState, type FormEvent, type ReactNode } from "react";
import { MESSAGES } from "./messages";

type Login = {
  /** null when nobody is logged in. */
  name: string | null;
  /** Resolves to whether the Learner logged in. */
  ask: () => Promise<boolean>;
};

const LoginContext = createContext<Login>({ name: null, ask: async () => false });
export const useLogin = () => useContext(LoginContext);

export function LoginProvider({ locale, name, children }: { locale: Locale; name: string | null; children: ReactNode }) {
  const t = MESSAGES[locale];
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const answer = useRef<(loggedIn: boolean) => void>(undefined);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function ask() {
    setProblem(null);
    dialog.current!.showModal();
    return new Promise<boolean>((resolve) => (answer.current = resolve));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { username, password } = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setProblem(null);
    const status = await fetch("/api/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username, password }),
    }).then((response) => response.status, () => 0);
    setBusy(false);
    if (status === 401) return setProblem(t.wrongLogin);
    if (status !== 200) return setProblem(t.loginUnavailable);
    answer.current?.(true);
    dialog.current!.close();
    router.refresh();
  }

  return (
    <LoginContext value={{ name, ask }}>
      {children}
      <dialog
        ref={dialog}
        className="login"
        aria-label={t.logIn}
        onClose={() => {
          form.current!.reset(); // The password does not stay on the page.
          answer.current?.(false); // Nothing happens if it already resolved to true.
        }}
      >
        <h2>{t.logIn}</h2>
        <p>{t.whyLogIn}</p>
        <form ref={form} method="post" onSubmit={submit}>
          <label>{t.username}<input name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={256} /></label>
          <label>{t.password}<input name="password" type="password" autoComplete="current-password" required maxLength={1024} /></label>
          <p role="alert">{problem}</p>
          <div className="actions">
            <button disabled={busy}>{busy ? t.loggingIn : t.logIn}</button>
            <button type="button" className="quiet" onClick={() => dialog.current!.close()}>{t.notNow}</button>
          </div>
        </form>
      </dialog>
    </LoginContext>
  );
}

export function LoginStatus({ locale }: { locale: Locale }) {
  const t = MESSAGES[locale];
  const { name, ask } = useLogin();
  const router = useRouter();
  if (name === null) return <button type="button" onClick={ask}>{t.logIn}</button>;
  return (
    <>
      <span>{name}</span>
      <button type="button" onClick={() => fetch("/api/login", { method: "DELETE" }).finally(() => router.refresh())}>{t.logOut}</button>
    </>
  );
}
