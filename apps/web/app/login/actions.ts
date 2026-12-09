"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { auth, requireUser } from "@/lib/auth";
import { billing } from "@/lib/billing";
import { CONFIRM_EMAIL_PATH } from "@/lib/email-confirmation";
import { mail } from "@/lib/mail";
import { authErrorMessage, clientIp, SESSION_COOKIE, signupEnabled } from "@/lib/auth-core";
import { safeNextPath } from "@/lib/teams-core";
import { TURNSTILE_FIELD, turnstileConfig, turnstileMessage, verifyTurnstile } from "@/lib/turnstile";

export interface AuthFormState {
  error?: string;
  /** Echoed back so the form keeps the email after React resets it. */
  email?: string;
}

export async function setSessionCookie(token: string, expiresAt: Date) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

function fields(form: FormData) {
  return { email: String(form.get("email") ?? "").trim(), password: String(form.get("password") ?? "") };
}

export async function login(_prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const { email, password } = fields(form);
  const result = await auth().service.signIn(email, password, clientIp(await headers()));
  if (!result.ok) return { error: authErrorMessage(result.error), email };
  await setSessionCookie(result.value.token, result.value.expiresAt);
  redirect(safeNextPath(form.get("next")));
}

export async function signup(_prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const { email, password } = fields(form);
  if (!signupEnabled()) return { error: "Sign-up is closed on this server.", email };
  const ip = clientIp(await headers());
  const turnstile = turnstileConfig();
  if (turnstile) {
    const check = await verifyTurnstile(String(form.get(TURNSTILE_FIELD) ?? ""), ip, turnstile.secretKey);
    if (!check.ok) return { error: turnstileMessage(check.reason), email };
  }
  const result = await auth().service.signUp(email, password, ip);
  if (!result.ok) return { error: authErrorMessage(result.error), email };
  await setSessionCookie(result.value.token, result.value.expiresAt);
  await startTrial(result.value.token);
  const userId = result.value.user.id;
  after(async () => {
    const sent = await auth().service.sendEmailVerification(userId);
    if (!sent.ok) console.warn(`[auth] verification email after sign-up not sent: ${sent.error}`);
  });
  // Where email really goes out, the app waits for the confirmed address (see lib/email-confirmation.ts).
  redirect(mail().delivers ? CONFIRM_EMAIL_PATH : "/dashboard");
}

export interface ForgotPasswordState {
  error?: string;
  email?: string;
  /** True once the request is accepted. The page says the same thing whether or not the account exists. */
  sent?: boolean;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function requestPasswordReset(_prev: ForgotPasswordState, form: FormData): Promise<ForgotPasswordState> {
  const email = String(form.get("email") ?? "").trim();
  if (!EMAIL_RE.test(email)) return { error: authErrorMessage("invalid_email"), email };
  const ip = clientIp(await headers());
  // After the response, so how long the request takes does not reveal whether the account exists.
  after(async () => {
    const r = await auth().service.requestPasswordReset(email, ip);
    if (!r.ok && r.error !== "rate_limited") console.warn(`[auth] password reset email not sent: ${r.error}`);
  });
  return { sent: true, email };
}

export interface ResetPasswordState {
  error?: string;
  /** The link itself is unusable: show a way to ask for a new one instead of the form. */
  expired?: boolean;
}

export async function resetPassword(_prev: ResetPasswordState, form: FormData): Promise<ResetPasswordState> {
  const token = String(form.get("token") ?? "");
  const password = String(form.get("password") ?? "");
  if (password !== String(form.get("confirm") ?? "")) return { error: "The two passwords do not match." };
  const result = await auth().service.resetPassword(token, password);
  if (!result.ok) return { error: authErrorMessage(result.error), expired: result.error === "invalid_token" };
  await setSessionCookie(result.value.token, result.value.expiresAt);
  redirect("/dashboard");
}

export interface ResendVerificationState {
  error?: string;
  sent?: boolean;
}

export async function resendVerification(_prev: ResendVerificationState): Promise<ResendVerificationState> {
  const user = await requireUser();
  const r = await auth().service.sendEmailVerification(user.id);
  if (!r.ok) return { error: authErrorMessage(r.error) };
  return { sent: true };
}

/** Starts the new workspace's trial. Best effort: the dashboard starts it too if this fails. */
async function startTrial(token: string): Promise<void> {
  try {
    const b = billing();
    if (!b.enabled) return;
    const session = await auth().service.resolveSession(token);
    if (session) await b.service.startTrial(session.workspace.id);
  } catch (e) {
    console.error("[billing] could not start trial at sign-up", e);
  }
}

/** Revokes the session in the database, not just the cookie. A `next` field comes back after the next login. */
export async function logout(form?: FormData): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await auth().service.signOut(token);
  jar.delete(SESSION_COOKIE);
  const next = form?.get("next");
  redirect(typeof next === "string" && next ? `/login?next=${encodeURIComponent(safeNextPath(next))}` : "/login");
}

/** Moves this session to another of the user's workspaces, then opens its dashboard. */
export async function switchWorkspace(form: FormData): Promise<void> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (token) await auth().service.switchWorkspace(token, String(form.get("workspaceId") ?? ""));
  redirect("/dashboard");
}
