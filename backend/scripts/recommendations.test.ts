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

test("recommendations use real PostgreSQL data and the authenticated user's activity", async t => {
  const server = app.listen(0, "127.0.0.1");
  const users: string[] = [];
  const games: string[] = [];
  const genres: string[] = [];
  t.after(async () => {
    try {
      await new Promise<void>(resolve => server.close(() => resolve()));
      await prisma.$transaction([
        prisma.user.deleteMany({ where: { id: { in: users } } }),
        prisma.game.deleteMany({ where: { id: { in: games } } }),
        prisma.genre.deleteMany({ where: { id: { in: genres } } }),
      ]);
    } finally {
      await prisma.$disconnect();
    }
  });
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  const tag = randomUUID().slice(0, 10);
  const password = randomUUID() + "Aa1!";
  const passwordHash = await bcrypt.hash(password, 4);

  async function account(label: string) {
    const username = `rec_${tag}_${label}`;
    const email = `${username}@example.invalid`;
    const user = await prisma.user.create({ data: { username, email, passwordHash } });
    users.push(user.id);
    const res = await fetch(base + "/auth/login", {
      method: "POST",
      headers: { Origin: env.FRONTEND_URL, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(res.status, 200);
    const cookie = res.headers.get("set-cookie");
    assert.ok(cookie);
    return { id: user.id, cookie: cookie.split(";")[0] };
  }
  async function genre(label: string) {
    const row = await prisma.genre.create({ data: { name: `${label} ${tag}` } });
    genres.push(row.id);
    return row;
  }
  async function game(name: string, genreIds: string[]) {
    const row = await prisma.game.create({
      data: {
        name,
        externalApiId: randomInt(1500000000, 2100000000),
        genres: { create: genreIds.map(genreId => ({ genreId })) },
      },
    });
    games.push(row.id);
    return row;
  }
  type Result = {
    items: { gameId: number; similarity: number; sharedGenres: string[]; explanation: string }[];
    emptyReason: string | null;
    message: string | null;
  };
  async function get(status: number, query = "", cookie?: string): Promise<Result> {
    const res = await fetch(base + "/recommendations" + query, { headers: cookie ? { Cookie: cookie } : {} });
    assert.equal(res.status, status, query);
    return (await res.json()).data;
  }

  await get(401);
  const alice = await account("alice");
  const bob = await account("bob");
  const fresh = await account("fresh");
  const empty = await get(200, "", fresh.cookie);
  assert.deepEqual(empty.items, []);
  assert.equal(empty.emptyReason, "INSUFFICIENT_HISTORY");
  assert.ok(empty.message);
  for (const query of ["?limit=0", "?limit=51", "?limit=1.5", "?limit=", "?limit=a", "?limit=1&limit=2", "?userId=" + bob.id]) {
    await get(400, query, alice.cookie);
  }

  const rpg = await genre("RPG");
  const adventure = await genre("Adventure");
  const puzzle = await genre("Puzzle");
  const solitary = await genre("Simulation");
  const anchor = await game("Northern Horizon", [rpg.id, adventure.id]);
  const bobAnchor = await game("Crystal Maze", [puzzle.id]);
  const solo = await game("Architect's Workshop", [solitary.id]);
  const exact = await game("Silver Mountain", [rpg.id, adventure.id]);
  const partial = await game("Copper Kingdom", [rpg.id]);
  const puzzleMatch = await game("Glass Labyrinth", [puzzle.id]);
  const dropped = await game("Lost Mountain", [rpg.id, adventure.id]);
  const reviewed = await game("Eastern Sky", [rpg.id, adventure.id]);
  await game("Untitled Game", [rpg.id, adventure.id]);
  await game("Hentai Clicker", [rpg.id, adventure.id]);

  await prisma.userGame.createMany({ data: [
    { userId: alice.id, gameId: anchor.id, status: "COMPLETED" },
    { userId: alice.id, gameId: dropped.id, status: "DROPPED" },
    { userId: fresh.id, gameId: solo.id, status: "PLAYED" },
  ] });
  await prisma.review.createMany({ data: [
    { userId: alice.id, gameId: reviewed.id, rating: 4, content: "" },
    { userId: bob.id, gameId: bobAnchor.id, rating: 5, content: "" },
  ] });

  const result = await get(200, "", alice.cookie);
  assert.deepEqual(result.items.map(({ gameId, similarity }) => [gameId, similarity]), [
    [exact.externalApiId, 1], [partial.externalApiId, 0.5],
  ]);
  assert.deepEqual(result.items[0].sharedGenres, [adventure.name, rpg.name]);
  assert.ok(result.items[0].explanation.includes(rpg.name));
  assert.equal(result.emptyReason, null);
  assert.equal((await get(200, "?limit=1", alice.cookie)).items.length, 1);
  assert.deepEqual((await get(200, "", bob.cookie)).items.map(({ gameId }) => gameId), [puzzleMatch.externalApiId]);
  const noMatches = await get(200, "", fresh.cookie);
  assert.deepEqual(noMatches.items, []);
  assert.equal(noMatches.emptyReason, "NO_ELIGIBLE_MATCHES");
  assert.ok(noMatches.message);
});
