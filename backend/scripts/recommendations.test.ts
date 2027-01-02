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
  async function get(status: number, query = "", cookie?: string, path = "/recommendations"): Promise<Result> {
    const res = await fetch(base + path + query, { headers: cookie ? { Cookie: cookie } : {} });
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
  assert.deepEqual(result.items.map(({ gameId }) => gameId), [exact.externalApiId, partial.externalApiId]);
  assert.equal(result.items[0].similarity, 1);
  assert.ok(result.items[1].similarity > 0 && result.items[1].similarity < 1);
  assert.deepEqual(result.items[0].sharedGenres, [adventure.name, rpg.name]);
  assert.ok(result.items[0].explanation.includes(rpg.name));
  assert.equal(result.emptyReason, null);
  assert.equal((await get(200, "?limit=1", alice.cookie)).items.length, 1);
  assert.deepEqual((await get(200, "", bob.cookie)).items.map(({ gameId }) => gameId), [puzzleMatch.externalApiId]);
  // Disliking puzzles pushes a puzzle hybrid below the plain RPG and removes the pure puzzle game.
  const hybrid = await game("Riddle Kingdom", [rpg.id, puzzle.id]);
  const byId = (items: Result["items"], id: number) => items.find(({ gameId }) => gameId === id);
  const before = byId((await get(200, "", alice.cookie)).items, hybrid.externalApiId)!;
  await prisma.review.create({ data: { userId: alice.id, gameId: bobAnchor.id, rating: 0.5, content: "" } });
  const after = (await get(200, "", alice.cookie)).items;
  const hybridAfter = byId(after, hybrid.externalApiId);
  assert.ok((hybridAfter?.similarity ?? 0) < before.similarity);
  assert.ok(!hybridAfter?.sharedGenres.includes(puzzle.name));
  assert.equal(byId(after, puzzleMatch.externalApiId), undefined);
  const noMatches = await get(200, "", fresh.cookie);
  assert.deepEqual(noMatches.items, []);
  assert.equal(noMatches.emptyReason, "NO_ELIGIBLE_MATCHES");
  assert.ok(noMatches.message);

  // Favourite genres alone are enough for a new user.
  const starter = await account("starter");
  await prisma.userGenre.create({ data: { userId: starter.id, genreId: puzzle.id } });
  assert.ok(byId((await get(200, "", starter.cookie)).items, puzzleMatch.externalApiId));

  const fromFollowing = async (cookie: string) => get(200, "", cookie, "/recommendations/following");
  await get(401, "", undefined, "/recommendations/following");
  assert.equal((await fromFollowing(starter.cookie)).emptyReason, "NO_FOLLOWING");
  const wished = await game("Painted Harbour", [puzzle.id]);
  const disliked = await game("Broken Harbour", [puzzle.id]);
  await prisma.follow.createMany({ data: [alice, fresh].map(({ id }) => ({ followerId: starter.id, followingId: id })) });
  await prisma.userGame.createMany({ data: [
    { userId: alice.id, gameId: puzzleMatch.id, status: "COMPLETED" },
    { userId: alice.id, gameId: wished.id, status: "WANT_TO_PLAY" },
    { userId: alice.id, gameId: disliked.id, status: "DROPPED" },
  ] });
  const social = (await fromFollowing(starter.cookie)).items as Array<Result["items"][number] & { kind: string }>;
  const kindOf = (id: number) => social.find(({ gameId }) => gameId === id)?.kind;
  assert.equal(kindOf(puzzleMatch.externalApiId), "FAMILIAR");
  assert.equal(kindOf(solo.externalApiId), "NEW");
  assert.equal(kindOf(wished.externalApiId), undefined);
  assert.equal(kindOf(disliked.externalApiId), undefined);
  assert.equal(kindOf(bobAnchor.externalApiId), undefined); // Alice rated it 0.5.
  await prisma.userGame.create({ data: { userId: starter.id, gameId: solo.id, status: "WANT_TO_PLAY" } });
  assert.equal(byId((await fromFollowing(starter.cookie)).items, solo.externalApiId), undefined);
});
