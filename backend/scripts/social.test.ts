import "dotenv/config";
import assert from "node:assert/strict";
import { randomInt, randomUUID } from "node:crypto";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import test from "node:test";
import bcrypt from "bcryptjs";
import app from "../src/app.js";
import { env } from "../src/config/env.js";
import { prisma } from "../src/db/prisma.js";

test("social endpoints use cookie identity and protect records in PostgreSQL", async t => {
  const server = app.listen(0, "127.0.0.1");
  const users: string[] = [];
  const games: string[] = [];
  t.after(async () => {
    try {
      await new Promise<void>(resolve => server.close(() => resolve()));
      await prisma.$transaction([
        prisma.user.deleteMany({ where: { id: { in: users } } }),
        prisma.game.deleteMany({ where: { id: { in: games } } }),
      ]);
    } finally {
      await prisma.$disconnect();
    }
  });
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  const tag = randomUUID().slice(0, 8);
  const password = randomUUID() + "Aa1!";
  const passwordHash = await bcrypt.hash(password, 4);

  async function request(method: string, path: string, status: number, cookie?: string, body?: unknown, origin = env.FRONTEND_URL) {
    const response = await fetch(base + path, {
      method, headers: { Origin: origin, "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) },
      body: JSON.stringify(body),
    });
    assert.equal(response.status, status, method + " " + path);
    const payload = await response.json();
    assert.doesNotMatch(JSON.stringify(payload), /passwordHash|"email"/);
    return payload.data;
  }

  async function account(label: string) {
    const username = `social_${tag}_${label}`;
    const email = username + "@example.invalid";
    const { id } = await prisma.user.create({ data: { username, email, passwordHash } });
    users.push(id);
    const response = await fetch(base + "/auth/login", {
      method: "POST", headers: { Origin: env.FRONTEND_URL, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(response.status, 200);
    const cookie = response.headers.get("set-cookie");
    assert.ok(cookie);
    return { id, username, cookie: cookie.split(";")[0] };
  }

  async function review(userId: string, name: string, createdAt: string) {
    const game = await prisma.game.create({ data: { name, externalApiId: randomInt(1500000000, 2100000000) } });
    games.push(game.id);
    return prisma.review.create({ data: {
      userId, gameId: game.id, createdAt: new Date(createdAt), rating: 4.5, spoiler: true, content: "Test review",
    } });
  }

  const a = await account("a");
  const b = await account("b");
  const c = await account("c");
  const target = "/users/" + b.id;
  await request("POST", target + "/follow", 401);
  await request("POST", "/users/" + a.id.toUpperCase() + "/follow", 400, a.cookie);
  await request("POST", "/users/" + randomUUID() + "/follow", 404, a.cookie);
  await request("POST", target + "/follow", 400, a.cookie, { followerId: c.id });
  await request("POST", target + "/follow", 403, a.cookie, undefined, "https://example.invalid");
  await request("POST", target + "/follow", 201, a.cookie);
  await request("POST", target + "/follow", 409, a.cookie);
  await request("DELETE", target + "/follow", 404, c.cookie);
  await request("POST", target + "/follow", 201, c.cookie);
  assert.deepEqual(await request("GET", target + "/follow-counts", 200), { followers: 2, following: 0 });
  const first = await request("GET", target + "/followers?pageSize=1", 200);
  const second = await request("GET", target + "/followers?pageSize=1&page=2", 200);
  assert.deepEqual(new Set([first.items[0].user.id, second.items[0].user.id]), new Set([a.id, c.id]));
  assert.equal(first.pagination.totalPages, 2);
  assert.equal((await request("GET", "/users/" + a.id + "/following", 200)).items[0].user.id, b.id);
  assert.equal((await request("GET", target + "/follow-status", 200, a.cookie)).following, true);

  const older = await review(b.id, "Silver Horizon", "2024-01-01");
  const newer = await review(b.id, "Northern Summit", "2024-02-01");
  await review(b.id, "Untitled Game", "2024-04-01");
  await review(c.id, "Copper Mountain", "2024-03-01");
  await request("GET", "/feed", 401);
  await request("GET", "/feed?userId=" + c.id, 400, a.cookie);
  const feed = await request("GET", "/feed?pageSize=1", 200, a.cookie);
  assert.deepEqual(feed.items.map((entry: { review: { id: string } }) => entry.review.id), [newer.id]);
  assert.equal(feed.items[0].actor.username, b.username);
  assert.equal(feed.items[0].review.content, undefined);
  assert.equal(feed.pagination.hasNextPage, true);
  const next = await request("GET", "/feed?pageSize=1&page=2", 200, a.cookie);
  assert.deepEqual(next.items.map((entry: { review: { id: string } }) => entry.review.id), [older.id]);
  assert.equal(next.pagination.hasNextPage, false);
  await request("DELETE", target + "/follow", 200, a.cookie);
  assert.equal((await request("GET", target + "/follow-status", 200, a.cookie)).following, false);
  assert.deepEqual((await request("GET", "/feed", 200, a.cookie)).items, []);

  const path = "/reviews/" + newer.id;
  await request("POST", path + "/like", 401);
  await request("POST", "/reviews/" + randomUUID() + "/like", 404, a.cookie);
  await request("POST", path + "/like", 201, a.cookie);
  await request("POST", path + "/like", 409, a.cookie);
  await request("DELETE", path + "/like", 404, c.cookie);
  assert.equal((await request("GET", path + "/likes", 200)).likeCount, 1);
  assert.equal((await request("GET", path + "/like-status", 200, a.cookie)).liked, true);
  assert.equal((await request("GET", path + "/like-status", 200, c.cookie)).liked, false);
  await request("DELETE", path + "/like", 200, a.cookie);
  assert.equal((await request("GET", path + "/likes", 200)).likeCount, 0);

  const commentList = path + "/comments";
  await request("POST", commentList, 401, undefined, { content: "Guest" });
  await request("GET", "/reviews/bad-id/comments", 400);
  for (const body of [{ content: " " }, { content: "x".repeat(2001) }, { content: "Valid", userId: b.id }]) {
    await request("POST", commentList, 400, a.cookie, body);
  }
  const { comment } = await request("POST", commentList, 201, a.cookie, { content: "  First comment  " });
  assert.equal(comment.content, "First comment");
  assert.equal(comment.user.username, a.username);
  await request("POST", commentList, 201, c.cookie, { content: "Second comment" });
  const comments = await request("GET", commentList + "?pageSize=1", 200);
  assert.equal(comments.pagination.totalItems, 2);
  assert.equal(comments.items.length, 1);
  const commentPath = "/comments/" + comment.id;
  await request("PATCH", commentPath, 404, c.cookie, { content: "Wrong author" });
  await request("DELETE", commentPath, 404, c.cookie);
  assert.equal((await request("PATCH", commentPath, 200, a.cookie, { content: "Edited" })).comment.content, "Edited");
  await request("DELETE", commentPath, 200, a.cookie);
  assert.equal((await request("GET", commentList, 200)).pagination.totalItems, 1);

  // Existing-schema notification fixtures verify read controls while event provenance awaits approval.
  const one = await prisma.notification.create({ data: { userId: b.id, type: "FOLLOW" } });
  const two = await prisma.notification.create({ data: { userId: b.id, type: "COMMENT" } });
  const other = await prisma.notification.create({ data: { userId: a.id, type: "SYSTEM" } });
  await request("GET", "/notifications", 401);
  const inbox = await request("GET", "/notifications?pageSize=1", 200, b.cookie);
  assert.equal(inbox.pagination.totalItems, 2);
  assert.equal(inbox.items.length, 1);
  await request("PATCH", "/notifications/" + other.id + "/read", 404, b.cookie);
  await request("PATCH", "/notifications/" + one.id + "/read", 200, b.cookie);
  assert.equal((await request("PATCH", "/notifications/read-all", 200, b.cookie)).updatedCount, 1);
  assert.equal((await prisma.notification.findUniqueOrThrow({ where: { id: two.id } })).isRead, true);
  assert.equal((await prisma.notification.findUniqueOrThrow({ where: { id: other.id } })).isRead, false);
});
