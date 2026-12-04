"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { authConfig } from "@/lib/auth";
import { verifyPassword } from "@/lib/password";
import { AttemptLimiter, createSessionToken, SESSION_COOKIE, SESSION_TTL_MS } from "@/lib/session";

const limiter = new AttemptLimiter();

export interface LoginState {
  error?: string;
  /** Echoed back so the form keeps the email after React resets it. */
  email?: string;
}

export async function login(_prev: LoginState, form: FormData): Promise<LoginState> {
  const cfg = authConfig();
  if (!cfg.configured) return { error: "Login is not set up on this server. See apps/web/README.md." };

  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const h = await headers();
  const ip = h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const key = `${ip}|${email}`;
  if (limiter.blocked(key) || limiter.blocked(ip)) return { error: "Too many attempts. Try again in 15 minutes.", email };

  // Always run the hash, so a wrong email takes as long as a wrong password.
  const passwordOk = await verifyPassword(password, cfg.passwordHash);
  if (!passwordOk || email !== cfg.email) {
    limiter.fail(key);
    limiter.fail(ip);
    return { error: "Wrong email or password.", email };
  }
  limiter.reset(key);

  const jar = await cookies();
  jar.set(SESSION_COOKIE, createSessionToken(email, cfg.secret), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_MS / 1000,
  });
  redirect("/dashboard");
}

export async function logout(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  redirect("/login");
}
