import { env } from "@/utils/env";
import { getSupabaseClient } from "./supabase";

export const auth = getSupabaseClient()?.auth;
const base = env.apiBaseUrl + "/api/v1/auth/";

export async function authRequest(path: string, init: RequestInit = {}) {
  const res = await fetch(base + path, {
    credentials: "include",
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
    ...init,
  });
  const body = await res.json();
  if (!res.ok) {
    if (body.error === "cancelled")
      throw Error("Google sign-in was cancelled.");
    if (path === "me")
      throw Error("We could not load your account. Retry or sign out.");
    throw Error("Authentication failed. Please try again.");
  }
  return body;
}

export async function startGoogle() {
  // Avoid sending the browser to a raw provider error while Google is disabled.
  const settings = await fetch(env.supabaseUrl + "/auth/v1/settings", {
    headers: { apikey: env.supabasePublishableKey },
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  }).catch(() => null);
  if (settings?.ok && (await settings.json()).external?.google === false)
    throw Error(
      "Google sign-in is unavailable right now. Use email or continue as a guest.",
    );
  const { url } = await authRequest("google/start", { method: "POST" });
  const target = new URL(url);
  if (
    target.origin !== new URL(env.supabaseUrl).origin ||
    target.pathname !== "/auth/v1/authorize"
  )
    throw Error("Invalid sign-in destination.");
  location.assign(target.href);
}

export function hasGuestCookie() {
  return document.cookie
    .split(";")
    .some((c) => c.trim().startsWith("briefready_guest_csrf="));
}

export async function restoreGuest() {
  if (typeof document !== "undefined" && !hasGuestCookie())
    return authRequest("guest", { method: "POST" });
  const res = await fetch(base + "guest", {
    credentials: "include",
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (res.status === 401) return authRequest("guest", { method: "POST" });
  if (!res.ok) throw Error("Guest session unavailable.");
  return res.json();
}

// Capture and scrub the URL once, before React StrictMode can mount twice.
function readCallback() {
  const google = location.pathname === "/auth/callback";
  const recovery = location.pathname === "/reset-password";
  const query = new URLSearchParams(location.search);
  const hash = new URLSearchParams(location.hash.slice(1));
  const code = query.get("code");
  const error = query.get("error") || hash.get("error");
  if (!google && !recovery && !(location.pathname === "/" && (code || error)))
    return;
  history.replaceState(null, "", "/");
  return { google, recovery, code, error };
}
const callback = readCallback();
async function exchange(input: NonNullable<typeof callback>) {
  if (!auth) throw Error("Authentication is unavailable.");
  const { google, recovery, code, error } = input;
  if (google) {
    const tokens = await authRequest("google/callback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(error ? { error } : { code }),
    });
    const result = await auth.setSession(tokens);
    if (result.error || !result.data.session)
      throw Error("Please restart Google sign-in.");
  } else {
    const expired =
      "This email link is invalid or expired. Request another link in this browser.";
    if (!code || error) throw Error(expired);
    const result = await auth.exchangeCodeForSession(code);
    if (result.error || !result.data.session) throw Error(expired);
  }
  return recovery;
}
let pending: Promise<boolean> | undefined;
export function finishCallback() {
  if (callback) return (pending ??= exchange(callback));
}
