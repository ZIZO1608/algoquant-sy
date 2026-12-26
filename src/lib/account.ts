import { useSyncExternalStore } from "react";
import { loadDesk, moveOldStars } from "./my";
import { currentSubscription } from "./push";

// The visitor's account (server/accounts.mjs). The session is an httpOnly cookie, so the page only knows who it is.
/** `pending`: the password was right, but the emailed code is still due, so they aren't in yet. */
export type Account = { signedIn: boolean; pending?: boolean; mail: boolean; email?: string; name?: string; verified?: boolean; termsDue?: boolean; since?: string };
export type MyBot = {
  id: number; name: string; platform: string; market: string; image: string; locked: boolean; active: boolean; expiresAt: string | null; maxAccounts: number;
  files: { path: string; size: number }[];
  accounts: { login: string; addedAt: string; seenAt: string | null; server: string; demo: number | null; refused: string }[];
  nextFreeAt: string | null;
};
export type MyBots = { bots: MyBot[]; swapDays: number };

/** What went wrong, as the server names it ("wrong", "taken", …). `at` is a date some answers carry. */
export class AccountError extends Error {
  constructor(code: string, readonly at?: string) {
    super(code);
  }
}

let account: Account | null = null;
let asked = false;
const subs = new Set<() => void>();
const set = (a: Account) => {
  account = a;
  subs.forEach((f) => f());
};

export async function accountCall<T>(path: string, body?: object): Promise<T> {
  const r = await fetch(`/api/account/${path}`, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : undefined).catch(() => null);
  const j = await r?.json().catch(() => null);
  if (!r?.ok) throw new AccountError(j?.error || "failed", j?.at);
  return j as T;
}
/** A call whose answer is the account itself: signing in, accepting the terms… */
export async function accountDo(path: string, body: object = {}) {
  const a = await accountCall<Account>(path, body);
  set(a);
  return a;
}
/** Signing in or out changes whose desk this browser shows. Says whether they are in, or the emailed code comes first. */
export async function signIn(path: "login" | "signup" | "verify", body: object) {
  const a = await accountDo(path, body);
  if (a.signedIn) void moveOldStars().then(loadDesk);
  return a.signedIn;
}
export async function signOut() {
  const sub = await currentSubscription().catch(() => null);
  await accountDo("logout", { endpoint: sub?.endpoint });
  void loadDesk();
}

export async function loadAccount() {
  await accountCall<Account>("me").then(set).catch(() => account ?? set({ signedIn: false, mail: false }));
}
function subscribe(f: () => void) {
  subs.add(f);
  if (!asked) {
    asked = true;
    void loadAccount();
  }
  return () => void subs.delete(f);
}
/** null until the first answer. */
export const useAccount = () => useSyncExternalStore(subscribe, () => account, () => null);
