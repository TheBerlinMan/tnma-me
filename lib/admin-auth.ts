// The /admin password lock. There is one password, in the ADMIN_PASSWORD
// environment variable (.env.local locally, the Vercel project's environment
// variables in production). Logging in sets a signed, HTTP-only cookie, sent
// only to /admin, that lasts SESSION_DAYS. Changing the password signs
// everyone out. With no password set, nobody can log in.
//
// Admin is also switched off unless the environment turns it on
// (ADMIN_ENABLED=true, in .env.local or a Vercel preview's variables), and is
// always off on the production site, whatever its variables say. Off, /admin is
// a 404 and every admin action refuses: the code ships, but does nothing.

import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const COOKIE = "tnma_admin";
const SESSION_DAYS = 30;

const password = () => process.env.ADMIN_PASSWORD ?? "";

/** Whether /admin exists here at all: turned on by ADMIN_ENABLED=true, never
 * on Vercel's production deployment, and only with a password set. */
export function adminEnabled(): boolean {
  return (
    process.env.ADMIN_ENABLED === "true" &&
    process.env.VERCEL_ENV !== "production" &&
    password().length > 0
  );
}

/** Compares two strings in constant time, whatever their lengths. */
const same = (a: string, b: string) =>
  timingSafeEqual(
    createHash("sha256").update(a).digest(),
    createHash("sha256").update(b).digest()
  );

/** The cookie's signature: only the server, knowing the password, can make it. */
const sign = (payload: string) =>
  createHmac("sha256", `tnma-admin-session:${password()}`)
    .update(payload)
    .digest("base64url");

export function checkAdminPassword(input: string): boolean {
  return adminEnabled() && same(input, password());
}

/** Signs this browser in to /admin (call from a server action). */
export async function startAdminSession(): Promise<void> {
  const expires = Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000;
  const payload = String(expires);
  (await cookies()).set(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/admin",
    expires: new Date(expires),
  });
}

/** Whether this request carries a valid, unexpired /admin session. */
export async function isAdmin(): Promise<boolean> {
  if (!adminEnabled()) return false;
  const value = (await cookies()).get(COOKIE)?.value;
  if (!value) return false;
  const dot = value.lastIndexOf(".");
  if (dot < 1) return false;
  const payload = value.slice(0, dot);
  if (!same(value.slice(dot + 1), sign(payload))) return false;
  return Number(payload) > Date.now();
}
