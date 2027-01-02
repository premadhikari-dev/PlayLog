import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { env } from "../src/config/env.js";
import { prisma } from "../src/db/prisma.js";

const apiBase = `http://localhost:${env.PORT}`;
const frontendOrigin = env.FRONTEND_URL;
const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
const email = `playlog-auth-${suffix}@example.com`;
const username = `auth_${suffix}`;
const adminEmail = `playlog-admin-${suffix}@example.com`;
const password = "DemoPassword-2026!";
const genres = ["Action", "Indie", "Puzzle", "RPG", "Strategy"];

type ApiResponse = {
  success?: boolean;
  data?: {
    user?: Record<string, unknown>;
    [key: string]: unknown;
  };
  error?: {
    code?: string;
    [key: string]: unknown;
  };
  [key: string]: unknown;
};

function assertStatus(response: Response, expected: number, description: string): void {
  assert.equal(response.status, expected, `${description}: expected HTTP ${expected}, got ${response.status}`);
}

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("Origin", frontendOrigin);
  return fetch(`${apiBase}${path}`, { ...init, headers });
}

async function postJson(path: string, body: unknown): Promise<Response> {
  return request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function responseJson(response: Response): Promise<ApiResponse> {
  return (await response.json()) as ApiResponse;
}

try {
  const unauthenticatedMe = await request("/api/auth/me");
  assertStatus(unauthenticatedMe, 401, "unauthenticated /me");

  const registration = await postJson("/api/auth/register", { name: username, email, password, genres });
  assertStatus(registration, 201, "registration");
  const registrationBody = await responseJson(registration);
  assert.equal(registrationBody.success, true);
  const registeredUser = registrationBody.data?.user;
  assert.ok(registeredUser, "registration should return a user profile");
  assert.equal(registeredUser.username, username);
  assert.equal(registeredUser.name, username);
  assert.equal("password" in registeredUser, false);
  assert.equal("passwordHash" in registeredUser, false);
  assert.equal(registration.headers.get("access-control-allow-origin"), frontendOrigin);
  assert.equal(registration.headers.get("access-control-allow-credentials"), "true");

  const created = await prisma.user.findUnique({ where: { email }, select: { passwordHash: true } });
  assert.ok(created?.passwordHash.startsWith("$2"), "database password value should have bcrypt prefix");
  assert.equal(await bcrypt.compare(password, created!.passwordHash), true, "stored bcrypt hash should match submitted password");
  assert.notEqual(created!.passwordHash, password, "database must not contain plaintext password");

  const duplicate = await postJson("/api/auth/register", { name: `other_${suffix}`, email, password, genres });
  assertStatus(duplicate, 409, "duplicate email registration");

  const invalid = await postJson("/api/auth/register", { name: "", email: "invalid", password: "short" });
  assertStatus(invalid, 400, "invalid registration");

  const adminAttempt = await postJson("/api/auth/register", {
    name: `admin_${suffix}`,
    email: adminEmail,
    password,
    genres,
    role: "ADMIN",
  });
  assertStatus(adminAttempt, 400, "administrator role injection");

  const fewGenres = await postJson("/api/auth/register", { name: `few_${suffix}`, email: adminEmail, password, genres: genres.slice(1) });
  assertStatus(fewGenres, 400, "registration with fewer than five genres");

  const wrongOrigin = await fetch(`${apiBase}/api/auth/me`, { headers: { Origin: "https://invalid.example" } });
  assertStatus(wrongOrigin, 403, "unexpected origin");

  const wrongPassword = await postJson("/api/auth/login", { email, password: "WrongPassword-2026!" });
  assertStatus(wrongPassword, 401, "incorrect password");
  const wrongPasswordBody = await responseJson(wrongPassword);
  assert.equal(wrongPasswordBody.error?.code, "INVALID_CREDENTIALS");
  assert.equal(JSON.stringify(wrongPasswordBody).includes("passwordHash"), false);

  const unknownEmail = await postJson("/api/auth/login", { email: adminEmail, password });
  assertStatus(unknownEmail, 401, "unknown email");
  const unknownEmailBody = await responseJson(unknownEmail);
  assert.deepEqual(unknownEmailBody, wrongPasswordBody, "unknown and incorrect credentials should return identical errors");

  const login = await postJson("/api/auth/login", { email: email.toUpperCase(), password });
  assertStatus(login, 200, "login with normalized email");
  const loginBody = await responseJson(login);
  assert.equal(loginBody.success, true);
  assert.equal("token" in (loginBody.data ?? {}), false, "JWT should not be exposed in response JSON");

  const setCookie = login.headers.get("set-cookie");
  assert.ok(setCookie, "login should set an auth cookie");
  assert.match(setCookie!, /(?:^|;\s*)HttpOnly/i);
  assert.match(setCookie!, /(?:^|;\s*)SameSite=Lax/i);
  assert.match(setCookie!, /(?:^|;\s*)Path=\//i);
  assert.match(setCookie!, /(?:^|;\s*)Max-Age=900/i);
  assert.equal(/(?:^|;\s*)Secure/i.test(setCookie!), env.NODE_ENV === "production");
  const cookie = setCookie!.split(";", 1)[0];

  const authenticatedMe = await request("/api/auth/me", { headers: { Cookie: cookie } });
  assertStatus(authenticatedMe, 200, "authenticated /me");
  const meBody = await responseJson(authenticatedMe);
  const meUser = meBody.data?.user;
  assert.ok(meUser, "authenticated /me should return a user profile");
  assert.equal(meUser.id, registeredUser.id);
  assert.equal("passwordHash" in meUser, false);

  const logout = await request("/api/auth/logout", { method: "POST", headers: { Cookie: cookie } });
  assertStatus(logout, 200, "logout");
  const clearedCookie = logout.headers.get("set-cookie");
  assert.ok(clearedCookie, "logout should clear the auth cookie");
  assert.match(clearedCookie!, /(?:^|;\s*)HttpOnly/i);
  assert.match(clearedCookie!, /(?:^|;\s*)Path=\//i);
  assert.match(clearedCookie!, /(?:^|;\s*)Expires=/i);

  const meAfterLogout = await request("/api/auth/me");
  assertStatus(meAfterLogout, 401, "/me after logout without cookie");

  console.info("Auth smoke checks passed. Temporary accounts will be removed.");
} catch (error) {
  console.error(error instanceof Error ? error.message : "Auth smoke check failed.");
  process.exitCode = 1;
} finally {
  await prisma.user.deleteMany({ where: { email: { in: [email, adminEmail] } } });
  await prisma.$disconnect();
}
