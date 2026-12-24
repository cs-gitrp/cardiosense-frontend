/**
 * Signing in, only for sync. Supabase issues the token (e-mail link or Google); the CardioSense API only checks it with
 * the project's public key (backend api/accounts.py). Spoken to directly over Supabase's auth REST API with PKCE, so no
 * client library rides along on every page: the verifier stays in this browser, and the code that comes back in the
 * link is worth nothing without it.
 *
 * Needs NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_KEY (the project's publishable key, which is public by
 * design). Without them, and when the API says it runs in development mode, a local token from /v1/account/dev-token
 * stands in, so the whole flow can be tried on one machine.
 */
import { API_URL } from "@/lib/cardiosense/client";

export interface Session { token: string; refresh?: string; expiresAt: number; account: string; email?: string; how: "supabase" | "dev" }
export type AuthMode = "supabase" | "development" | "off";

const URL_ = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, "");
const KEY = process.env.NEXT_PUBLIC_SUPABASE_KEY ?? "";
export const supabaseReady = () => URL_.startsWith("https://") && KEY.length > 0;

const SESSION = "cs-sync-session", VERIFIER = "cs-sync-pkce";
const ls = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  del: (k: string) => { try { localStorage.removeItem(k); } catch { /* nothing */ } },
};

export class AuthError extends Error {}

/** What the API offers: real sign-in, the local stand-in, or none. */
export async function authMode(): Promise<AuthMode> {
  try {
    const r = await fetch(`${API_URL}/v1/account/status`);
    if (!r.ok) return "off";
    const d = await r.json() as { sign_in_available?: boolean; mode?: string };
    if (!d.sign_in_available) return "off";
    return d.mode === "development" ? "development" : "supabase";
  } catch { return "off"; }
}

export function loadSession(): Session | null {
  try {
    const s = JSON.parse(ls.get(SESSION) ?? "null") as Session | null;
    return s && typeof s.token === "string" && typeof s.account === "string" ? s : null;
  } catch { return null; }
}
const keep = (s: Session) => { ls.set(SESSION, JSON.stringify(s)); return s; };

// ── PKCE ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
const b64url = (b: Uint8Array) => { let s = ""; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
async function challenge(): Promise<string> {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
  ls.set(VERIFIER, verifier);
  return b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
}
const headers = () => ({ apikey: KEY, "content-type": "application/json" });

/** Sends the sign-in link. It has to be opened in this browser: the other half of the PKCE pair is here. */
export async function sendLink(email: string, back: string): Promise<void> {
  const code_challenge = await challenge();
  let r: Response;
  try {
    r = await fetch(`${URL_}/auth/v1/otp?redirect_to=${encodeURIComponent(back)}`, {
      method: "POST", headers: headers(),
      body: JSON.stringify({ email, create_user: true, code_challenge, code_challenge_method: "s256" }),
    });
  } catch { throw new AuthError("The sign-in service could not be reached. Check the connection and try again."); }
  if (r.status === 429) throw new AuthError("Too many links asked for. Wait a minute, then try again.");
  if (!r.ok) throw new AuthError("That e-mail link could not be sent. Check the address and try again.");
}

/** Where to send the browser for Google. */
export async function googleUrl(back: string): Promise<string> {
  const q = new URLSearchParams({ provider: "google", redirect_to: back, code_challenge: await challenge(), code_challenge_method: "s256" });
  return `${URL_}/auth/v1/authorize?${q}`;
}

interface GoTrue { access_token: string; refresh_token: string; expires_in: number; user?: { id?: string; email?: string } }
const fromGoTrue = (d: GoTrue): Session => ({
  token: d.access_token, refresh: d.refresh_token, expiresAt: Date.now() + d.expires_in * 1000,
  account: d.user?.id ?? "", email: d.user?.email, how: "supabase",
});

/** Back from the link or from Google: `?code=` becomes a session; `?error_description=` becomes words. */
export async function finishSignIn(params: URLSearchParams): Promise<Session | null> {
  const failed = params.get("error_description") ?? params.get("error");
  if (failed) throw new AuthError(/expired|invalid/i.test(failed) ? "That sign-in link has run out. Ask for a new one." : "Signing in did not finish. Try again.");
  const code = params.get("code");
  if (!code) return null;
  const verifier = ls.get(VERIFIER);
  if (!verifier) throw new AuthError("Open the sign-in link in the same browser you asked for it from, or ask for a new one here.");
  let r: Response;
  try {
    r = await fetch(`${URL_}/auth/v1/token?grant_type=pkce`, { method: "POST", headers: headers(), body: JSON.stringify({ auth_code: code, code_verifier: verifier }) });
  } catch { throw new AuthError("The sign-in service could not be reached. Check the connection and try again."); }
  if (!r.ok) throw new AuthError("That sign-in link has run out or was used already. Ask for a new one.");
  ls.del(VERIFIER);
  const s = fromGoTrue(await r.json() as GoTrue);
  if (!s.account) throw new AuthError("Signing in did not finish. Try again.");
  return keep(s);
}

/** A local token from the API itself (development mode only; a real server has no such endpoint). */
export async function devSignIn(account: string): Promise<Session> {
  const r = await fetch(`${API_URL}/v1/account/dev-token`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: account, minutes: 60 }) }).catch(() => null);
  if (!r?.ok) throw new AuthError("The local sign-in is not available on this server.");
  const d = await r.json() as { token: string; id: string; expires_in_minutes: number };
  return keep({ token: d.token, account: d.id, expiresAt: Date.now() + d.expires_in_minutes * 60_000, how: "dev" });
}

/** A token good for at least another minute, refreshed when it can be; null means sign in again. */
export async function freshSession(): Promise<Session | null> {
  const s = loadSession();
  if (!s) return null;
  if (s.expiresAt - Date.now() > 60_000) return s;
  if (s.how !== "supabase" || !s.refresh || !supabaseReady()) return null;
  try {
    const r = await fetch(`${URL_}/auth/v1/token?grant_type=refresh_token`, { method: "POST", headers: headers(), body: JSON.stringify({ refresh_token: s.refresh }) });
    if (!r.ok) return null;
    return keep({ ...fromGoTrue(await r.json() as GoTrue), account: s.account, email: s.email });
  } catch { return null; }
}

/** Signs out of this browser only; the readings here, and the synced copies, stay. */
export async function signOut(): Promise<void> {
  const s = loadSession();
  ls.del(SESSION);
  if (s?.how === "supabase" && supabaseReady()) {
    await fetch(`${URL_}/auth/v1/logout?scope=local`, { method: "POST", headers: { ...headers(), authorization: `Bearer ${s.token}` } }).catch(() => undefined);
  }
}

// ── the recovery key on this device ─────────────────────────────────────────────────────────────────────────────────
/** Kept per account in this browser, beside the readings it protects, so this device can show it again. A thief with
 *  this browser already has the readings themselves; the key only guards the copies on the server. */
const keyName = (account: string) => `cs-sync-key:${account}`;
export const savedKey = (account: string) => ls.get(keyName(account));
export const saveKey = (account: string, formatted: string) => ls.set(keyName(account), formatted);
export const forgetKey = (account: string) => ls.del(keyName(account));
