import "dotenv/config";
import assert from "node:assert/strict";
import { randomInt, randomUUID } from "node:crypto";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import test from "node:test";
import app from "../src/app.js";
import { prisma } from "../src/db/prisma.js";
import { env } from "../src/config/env.js";

test("review API with PostgreSQL and cookie authentication", async t => {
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
  const base = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
  async function api(method: string, path: string, status: number, cookie = "", body?: unknown) {
    const response = await fetch(base + "/api/reviews" + path, {
      method, headers: { Origin: env.FRONTEND_URL, Cookie: cookie, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    assert.equal(response.status, status, method + " " + path);
    return (await response.json()).data;
  }

  async function account() {
    const name = "review_" + randomUUID().slice(0, 8);
    const credentials = { email: name + "@example.invalid", password: randomUUID() + "Aa1!" };
    const res = await fetch(base + "/api/auth/register", {
      method: "POST", headers: { Origin: env.FRONTEND_URL, "Content-Type": "application/json" },
      body: JSON.stringify({ name, genres: ["Action", "Indie", "Puzzle", "RPG", "Strategy"], ...credentials }),
    });
    assert.equal(res.status, 201);
    const { data } = await res.json();
    users.push(data.user.id);
    const login = await fetch(base + "/api/auth/login", {
      method: "POST", headers: { Origin: env.FRONTEND_URL, "Content-Type": "application/json" },
      body: JSON.stringify(credentials),
    });
    assert.equal(login.status, 200);
    const cookie = login.headers.get("set-cookie");
    assert.ok(cookie);
    return { name, cookie: cookie.split(";")[0] };
  }

  async function game(name: string) {
    const row = await prisma.game.create({ data: { name, externalApiId: randomInt(1500000000, 2100000000) } });
    games.push(row.id);
    return row.externalApiId;
  }

  const a = await account();
  const b = await account();
  const gameId = await game("Silver Mountain");
  const blocked = await game("Untitled Game");
  const path = "/game/" + gameId;
  const mine = "/mine/" + gameId;
  const submission = { gameId, rating: 4.5, containsSpoilers: true, content: "  Excellent ending.  " };

  await api("POST", "", 401, "", submission);
  await api("GET", mine, 401);
  assert.equal((await api("GET", mine, 200, a.cookie)).review, null);
  for (const rating of [0, 5.5, 1.2, "4.5"]) await api("POST", "", 400, a.cookie, { gameId, rating });
  await api("POST", "", 400, a.cookie, { ...submission, userId: users[1] });
  await api("POST", "", 404, a.cookie, { ...submission, gameId: blocked });
  await api("GET", "/game/" + blocked + "/stats", 404);
  let absentId: number;
  do { absentId = randomInt(1500000000, 2100000000); }
  while (await prisma.game.findUnique({ where: { externalApiId: absentId } }));
  await api("POST", "", 404, a.cookie, { ...submission, gameId: absentId });
  await api("GET", "/game/" + absentId, 404);
  await api("GET", "/game/invalid", 400);
  await api("GET", path + "?pageSize=0", 400);

  const first = (await api("POST", "", 201, a.cookie, submission)).review;
  assert.equal(first.username, a.name);
  assert.equal(first.content, "Excellent ending.");
  assert.equal(first.containsSpoilers, true);
  assert.equal(first.rating, 4.5);
  assert.equal(first.gameId, gameId);
  assert.equal(first.authorId, users[0]);
  assert.equal(first.likeCount, 0);
  assert.equal(first.commentCount, 0);
  assert.deepEqual(Object.keys(first).sort(), ["id","gameId","username","authorId","likeCount","commentCount","rating","content","containsSpoilers","createdAt","updatedAt"].sort());
  await api("POST", "", 409, a.cookie, submission);
  assert.deepEqual((await api("GET", mine, 200, a.cookie)).review, first);
  assert.equal((await api("GET", mine, 200, b.cookie)).review, null);
  const second = (await api("POST", "", 201, b.cookie, { gameId, rating: 5 })).review;
  assert.equal(second.content, "");
  assert.equal(second.containsSpoilers, false);
  for (const [sort, ids] of [
    ["oldest", [first.id, second.id]], ["newest", [second.id, first.id]], ["highest-rated", [second.id, first.id]],
  ] as const) {
    for (const [index, id] of ids.entries()) {
      const page = await api("GET", path + "?sortBy=" + sort + "&pageSize=1&page=" + (index + 1), 200);
      assert.deepEqual(page.items.map((r: { id: string }) => r.id), [id]);
      assert.equal(page.pagination.totalPages, 2);
    }
  }
  const stats = (await api("GET", path + "/stats", 200)).stats;
  assert.equal(stats.averageRating, 4.75);
  assert.equal(stats.totalRatings, 2);
  assert.equal(stats.reviewCount, 1);
  assert.deepEqual(Object.values(stats.distribution).filter(n => n === 0).length, 8);
  assert.equal(stats.distribution["4.5"], 1);
  assert.equal(stats.distribution["5.0"], 1);
  const item = "/" + first.id;
  await api("PATCH", item, 404, b.cookie, { rating: 1 });
  await api("DELETE", item, 404, b.cookie);
  for (const body of [{}, { gameId }, { userId: users[1] }, { containsSpoilers: 1 }, { rating: 0.4 }, { content: 123 }])
    await api("PATCH", item, 400, a.cookie, body);
  const edited = (await api("PATCH", item, 200, a.cookie, { rating: 0.5, content: "", containsSpoilers: false })).review;
  assert.equal(edited.containsSpoilers, false);
  assert.equal(edited.rating, 0.5);
  assert.equal((await api("GET", path + "/stats", 200)).stats.reviewCount, 0);
  await api("DELETE", item, 200, a.cookie);
  await api("PATCH", item, 404, a.cookie, { rating: 1 });
  await api("DELETE", item, 404, a.cookie);
  await api("DELETE", "/" + second.id, 200, b.cookie);
  const empty = (await api("GET", path + "/stats", 200)).stats;
  assert.equal(empty.averageRating, null);
  assert.equal(empty.totalRatings, 0);
  assert.ok(Object.values(empty.distribution).every(n => n === 0));
  assert.equal((await api("GET", mine, 200, a.cookie)).review, null);
});
