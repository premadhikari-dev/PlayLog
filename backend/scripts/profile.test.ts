import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import test from "node:test";
import bcrypt from "bcryptjs";
import { demoAvatar } from "../prisma/demo-profiles.js";
import app from "../src/app.js";
import { env } from "../src/config/env.js";
import { prisma } from "../src/db/prisma.js";

test("players can edit their profile, picture and password", async t => {
  const server = app.listen(0, "127.0.0.1");
  const tag = randomUUID().slice(0, 8);
  const email = `profile_${tag}@example.invalid`;
  const password = randomUUID();
  t.after(async () => {
    server.close();
    await prisma.user.deleteMany({ where: { username: { contains: tag } } });
    await prisma.$disconnect();
  });
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  const passwordHash = await bcrypt.hash(password, 4);
  const { id } = await prisma.user.create({ data: { username: "Profile_" + tag, email, passwordHash } });
  await prisma.user.create({ data: { username: "Taken_" + tag, email: "other_" + email, passwordHash } });

  let cookie = "";
  async function send(method: string, path: string, status: number, body?: unknown, type = "application/json", origin = env.FRONTEND_URL) {
    const response = await fetch(base + path, {
      method, headers: { Origin: origin, Cookie: cookie, "Content-Type": type },
      body: Buffer.isBuffer(body) ? new Uint8Array(body) : JSON.stringify(body),
    });
    assert.equal(response.status, status, `${method} ${path}`);
    return response;
  }
  const login = (secret: string, status: number) => send("POST", "/auth/login", status, { email, password: secret });
  const data = async (response: Response) => (await response.json()).data;

  await send("PATCH", "/profile", 401, { bio: "Guest" });
  cookie = (await login(password, 200)).headers.get("set-cookie")!.split(";")[0];

  const { genres, minimum } = await data(await send("GET", "/profile/genre-options", 200));
  assert.equal(minimum, 5);
  const chosen: string[] = genres.slice(0, 5);
  await send("PATCH", "/profile", 403, { bio: "x" }, "application/json", "https://example.invalid");
  for (const body of [{}, { name: " " }, { bio: "x".repeat(501) }, { genres: chosen.slice(1) },
    { genres: [...chosen.slice(1), chosen[1]] }, { genres: [...chosen, "Not a genre"] }, { email: "new@example.invalid" }]) {
    await send("PATCH", "/profile", 400, body);
  }
  await send("PATCH", "/profile", 409, { name: "taken_" + tag });
  const edited = await data(await send("PATCH", "/profile", 200, { name: "Renamed_" + tag, bio: " Hello ", genres: chosen }));
  assert.equal(edited.user.username, "Renamed_" + tag);
  await send("PATCH", "/profile", 200, { name: "renamed_" + tag }); // Changing only the case of your own name is allowed.
  const shown = await data(await send("GET", "/users/" + id, 200));
  assert.equal(shown.bio, "Hello");
  assert.deepEqual([...shown.favouriteGenres].sort(), [...chosen].sort());
  await send("PATCH", "/profile", 200, { bio: "" });
  assert.equal((await data(await send("GET", "/users/" + id, 200))).bio, null);

  const picture = demoAvatar(tag);
  await send("GET", `/users/${id}/avatar`, 404);
  await send("PUT", "/profile/avatar", 400, Buffer.from("<svg onload=alert(1)>"), "image/png");
  await send("PUT", "/profile/avatar", 400, picture, "image/svg+xml");
  await send("PUT", "/profile/avatar", 413, Buffer.alloc(600 * 1024), "image/png");
  const { user } = await data(await send("PUT", "/profile/avatar", 200, picture, "image/png"));
  const image = await send("GET", user.profileImage, 200);
  assert.equal(image.headers.get("content-type"), "image/png");
  assert.equal(image.headers.get("cross-origin-resource-policy"), "cross-origin");
  assert.ok(picture.equals(Buffer.from(await image.arrayBuffer())));
  assert.equal((await data(await send("DELETE", "/profile/avatar", 200))).user.profileImage, null);

  const newPassword = randomUUID();
  await send("POST", "/profile/password", 400, { currentPassword: "wrong", newPassword });
  await send("POST", "/profile/password", 400, { currentPassword: password, newPassword: "short" });
  await send("POST", "/profile/password", 200, { currentPassword: password, newPassword });
  await login(password, 401);
  await login(newPassword, 200);
});
