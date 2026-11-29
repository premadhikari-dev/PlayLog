import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import bcrypt from "bcryptjs";
import app from "../src/app.js";
import { env } from "../src/config/env.js";
import { prisma } from "../src/db/prisma.js";

type ApiResponse = {
  success?: boolean;
  data?: Record<string, any>;
  error?: { code?: string; message?: string };
};

const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
const password = `LibraryCheck-${suffix}!`;
const users: Array<{ id: string; email: string }> = [];
const createdGameIds: string[] = [];
let createdGenreId: string | undefined;
let server: ReturnType<typeof app.listen> | undefined;
let apiBase = "";

async function unusedRawgId(): Promise<number> {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const id = 1_500_000_000 + Math.floor(Math.random() * 600_000_000);
    const existing = await prisma.game.findUnique({ where: { externalApiId: id }, select: { id: true } });
    if (!existing) return id;
  }
  throw new Error("Could not allocate a unique temporary RAWG ID for smoke checks.");
}

async function createGame(label: string) {
  const game = await prisma.game.create({
    data: {
      externalApiId: await unusedRawgId(),
      name: `Playlog Library Fixture ${suffix} ${label}`,
      description: "Temporary controlled record for Playlog library smoke checks.",
      releaseDate: new Date("2024-01-01T00:00:00.000Z"),
      coverImage: "https://example.invalid/library-fixture.jpg",
    },
    select: { id: true, externalApiId: true, name: true },
  });
  createdGameIds.push(game.id);
  return game;
}

async function createUser(label: string) {
  const email = `library-${suffix}-${label}@example.com`;
  const user = await prisma.user.create({
    data: {
      username: `lib_${suffix}_${label}`,
      email,
      passwordHash: await bcrypt.hash(password, 4),
    },
    select: { id: true, email: true },
  });
  users.push(user);
  return user;
}

async function request(path: string, options: { method?: string; body?: unknown; cookie?: string } = {}): Promise<Response> {
  const headers = new Headers({ Origin: env.FRONTEND_URL });
  if (options.body !== undefined) headers.set("Content-Type", "application/json");
  if (options.cookie) headers.set("Cookie", options.cookie);
  return fetch(`${apiBase}${path}`, {
    method: options.method ?? "GET",
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });
}

async function bodyOf(response: Response): Promise<ApiResponse> {
  return await response.json() as ApiResponse;
}

async function expectStatus(response: Response, status: number, description: string): Promise<ApiResponse> {
  assert.equal(response.status, status, `${description}: expected HTTP ${status}, got ${response.status}`);
  return bodyOf(response);
}

async function login(email: string): Promise<string> {
  const response = await request("/api/auth/login", { method: "POST", body: { email, password } });
  await expectStatus(response, 200, `login ${email}`);
  const setCookie = response.headers.get("set-cookie");
  assert.ok(setCookie, "login should set the HttpOnly authentication cookie");
  return setCookie.split(";", 1)[0]!;
}

async function addGame(cookie: string, gameId: number, status: string, extra: Record<string, unknown> = {}) {
  return request("/api/library", {
    method: "POST",
    cookie,
    body: { gameId, status, ...extra },
  });
}

try {
  const userOne = await createUser("one");
  const userTwo = await createUser("two");
  const [gameA, gameB, gameC, gameD, gameE, otherUserGame] = await Promise.all([
    createGame("A"),
    createGame("B"),
    createGame("C"),
    createGame("D"),
    createGame("E"),
    createGame("Other"),
  ]);

  const genre = await prisma.genre.create({ data: { name: `Library Genre ${suffix}` }, select: { id: true, name: true } });
  createdGenreId = genre.id;
  await prisma.gameGenre.create({ data: { gameId: gameB.id, genreId: genre.id } });

  const blockedRawgId = 993099;
  let blockedGame = await prisma.game.findUnique({ where: { externalApiId: blockedRawgId }, select: { id: true } });
  if (!blockedGame) {
    const created = await prisma.game.create({
      data: {
        externalApiId: blockedRawgId,
        name: `Hentai Clicker temporary filter fixture ${suffix}`,
        description: "Temporary controlled record for blocked-game checks.",
      },
      select: { id: true },
    });
    createdGameIds.push(created.id);
    blockedGame = created;
  }

  server = app.listen(0, "127.0.0.1");
  const port = await new Promise<number>((resolve, reject) => {
    server!.once("listening", () => resolve((server!.address() as AddressInfo).port));
    server!.once("error", reject);
  });
  apiBase = `http://127.0.0.1:${port}`;
  const [cookieOne, cookieTwo] = await Promise.all([login(userOne.email), login(userTwo.email)]);

  // Authentication, validation, local-only lookup and blocked catalogue checks.
  await expectStatus(await addGame("", gameA.externalApiId, "PLAYING"), 401, "guest cannot add a game");
  await expectStatus(await addGame(cookieOne, gameA.externalApiId, "PLAYING", { userId: userTwo.id }), 400, "owner cannot be mass-assigned");
  await expectStatus(await addGame(cookieOne, gameA.externalApiId, "INVALID"), 400, "invalid status is rejected");
  await expectStatus(await addGame(cookieOne, await unusedRawgId(), "PLAYING"), 404, "unknown local game is unavailable");
  await expectStatus(await addGame(cookieOne, blockedRawgId, "PLAYING"), 404, "blocked game cannot be added");

  // Each allowed status is represented once, then one status is changed through PATCH.
  assert.equal((await expectStatus(await addGame(cookieOne, gameA.externalApiId, "PLAYING"), 201, "add first game")).data?.entry?.gameId, gameA.externalApiId);
  await expectStatus(await addGame(cookieOne, gameA.externalApiId, "PLAYING"), 409, "duplicate library entry");
  await expectStatus(await addGame(cookieOne, gameB.externalApiId, "WANT_TO_PLAY"), 201, "add second game");
  await expectStatus(await addGame(cookieOne, gameC.externalApiId, "PLAYED"), 201, "add third game");
  await expectStatus(await addGame(cookieOne, gameD.externalApiId, "DROPPED"), 201, "add fourth game");
  await expectStatus(await addGame(cookieOne, gameE.externalApiId, "COMPLETED"), 201, "add fifth game");
  await expectStatus(await addGame(cookieTwo, otherUserGame.externalApiId, "PLAYING"), 201, "second user adds a game");

  const updated = await expectStatus(
    await request(`/api/library/${gameE.externalApiId}`, { method: "PATCH", cookie: cookieOne, body: { status: "PLAYING" } }),
    200,
    "owner updates status",
  );
  assert.equal(updated.data?.entry?.status, "PLAYING");
  await expectStatus(
    await request(`/api/library/${gameA.externalApiId}`, { method: "PATCH", cookie: cookieOne, body: { status: "COMPLETED" } }),
    200,
    "owner changes another status to completed",
  );
  await expectStatus(
    await request(`/api/library/${gameE.externalApiId}`, { method: "PATCH", cookie: cookieOne, body: { status: "PENDING" } }),
    400,
    "invalid patch status is rejected",
  );
  await expectStatus(
    await request(`/api/library/${gameA.externalApiId}`, { method: "PATCH", cookie: cookieTwo, body: { status: "DROPPED" } }),
    404,
    "user cannot update another user's entry",
  );
  await expectStatus(
    await request(`/api/library/${await unusedRawgId()}`, { method: "PATCH", cookie: cookieOne, body: { status: "DROPPED" } }),
    404,
    "missing library entry cannot be updated",
  );

  // Inject a legacy blocked entry only for this disposable user to prove reads/stats still filter it.
  await prisma.userGame.create({ data: { userId: userOne.id, gameId: blockedGame.id, status: "PLAYING" } });
  const libraryBody = await expectStatus(await request("/api/library", { cookie: cookieOne }), 200, "retrieve own library");
  const library = libraryBody.data!;
  const items = library.items as Array<{ gameId: number; status: string; game: Record<string, unknown> }>;
  const listedIds = items.map((entry) => entry.gameId);
  assert.deepEqual(new Set(listedIds), new Set([gameA.externalApiId, gameB.externalApiId, gameC.externalApiId, gameD.externalApiId, gameE.externalApiId]));
  assert.equal(items.some((entry) => entry.gameId === blockedRawgId), false, "blocked legacy entries must not be returned");
  assert.equal(items[0]?.game?.title !== undefined, true, "library returns game titles");
  assert.equal(items[0]?.game?.backgroundImage !== undefined, true, "library returns stored image information");
  assert.equal(items[0]?.game?.releaseDate !== undefined, true, "library returns stored release dates");
  assert.equal(JSON.stringify(libraryBody).includes("passwordHash"), false);
  assert.equal(JSON.stringify(libraryBody).includes("esrb_rating"), false);

  const userTwoLibrary = await expectStatus(await request("/api/library", { cookie: cookieTwo }), 200, "retrieve second user's own library");
  const userTwoItems = userTwoLibrary.data?.items as Array<{ gameId: number }>;
  assert.deepEqual(userTwoItems.map((entry) => entry.gameId), [otherUserGame.externalApiId]);
  await expectStatus(await request(`/api/library?userId=${encodeURIComponent(userOne.id)}`, { cookie: cookieTwo }), 400, "owner cannot be selected through query parameters");
  await expectStatus(await request("/api/library"), 401, "guest cannot retrieve a library");

  const statusFiltered = await expectStatus(await request("/api/library?status=PLAYED", { cookie: cookieOne }), 200, "filter by status");
  assert.deepEqual((statusFiltered.data?.items as Array<{ gameId: number }>).map((entry) => entry.gameId), [gameC.externalApiId]);
  await expectStatus(await request("/api/library?status=not-a-status", { cookie: cookieOne }), 400, "invalid status filter is rejected");
  const genreFiltered = await expectStatus(
    await request(`/api/library?genre=${encodeURIComponent(genre.name)}`, { cookie: cookieOne }),
    200,
    "filter by a locally stored genre",
  );
  assert.deepEqual((genreFiltered.data?.items as Array<{ gameId: number }>).map((entry) => entry.gameId), [gameB.externalApiId]);

  const pageOne = await expectStatus(await request("/api/library?page=1&pageSize=2", { cookie: cookieOne }), 200, "first page");
  const pageTwo = await expectStatus(await request("/api/library?page=2&pageSize=2", { cookie: cookieOne }), 200, "second page");
  const pageThree = await expectStatus(await request("/api/library?page=3&pageSize=2", { cookie: cookieOne }), 200, "last page");
  assert.equal(pageOne.data?.pagination?.totalItems, 5);
  assert.equal(pageOne.data?.pagination?.totalPages, 3);
  const pagedIds = [pageOne, pageTwo, pageThree].flatMap((page) => (page.data?.items as Array<{ id: string }>).map((entry) => entry.id));
  assert.equal(pagedIds.length, 5);
  assert.equal(new Set(pagedIds).size, 5, "pages contain each safe library entry exactly once");
  const sorted = await expectStatus(await request("/api/library?sortBy=title&sortOrder=asc", { cookie: cookieOne }), 200, "sort by title");
  const sortedNames = (sorted.data?.items as Array<{ game: { title: string } }>).map((entry) => entry.game.title);
  assert.deepEqual(sortedNames, [...sortedNames].sort((a, b) => a.localeCompare(b)));

  const statsBody = await expectStatus(await request("/api/library/stats", { cookie: cookieOne }), 200, "library stats");
  assert.deepEqual(statsBody.data?.stats, {
    PLAYING: 1,
    PLAYED: 1,
    WANT_TO_PLAY: 1,
    COMPLETED: 1,
    DROPPED: 1,
    total: 5,
  });
  await expectStatus(await request("/api/library/stats"), 401, "guest cannot read stats");

  await expectStatus(
    await request(`/api/library/${gameA.externalApiId}`, { method: "DELETE", cookie: cookieTwo }),
    404,
    "user cannot remove another user's entry",
  );
  await expectStatus(
    await request(`/api/library/${await unusedRawgId()}`, { method: "DELETE", cookie: cookieOne }),
    404,
    "missing library entry cannot be removed",
  );
  await expectStatus(
    await request(`/api/library/${gameD.externalApiId}`, { method: "DELETE", cookie: cookieOne }),
    200,
    "owner removes own entry",
  );
  assert.ok(await prisma.game.findUnique({ where: { id: gameD.id }, select: { id: true } }), "removing a library entry must not delete the catalogue game");
  const statsAfterDelete = await expectStatus(await request("/api/library/stats", { cookie: cookieOne }), 200, "stats after removal");
  assert.equal(statsAfterDelete.data?.stats?.total, 4);

  console.info("Library smoke checks passed: auth, ownership, safe filtering, status changes, genres, pagination, stats, and removal.");
} catch (error) {
  console.error(error instanceof Error ? error.message : "Library smoke checks failed.");
  process.exitCode = 1;
} finally {
  if (server?.listening) {
    await new Promise<void>((resolve) => server!.close(() => resolve()));
  }
  try {
    if (users.length > 0) {
      const userIds = users.map((user) => user.id);
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      assert.equal(await prisma.user.count({ where: { id: { in: userIds } } }), 0, "temporary users must be removed");
    }
    if (createdGameIds.length > 0) {
      await prisma.game.deleteMany({ where: { id: { in: createdGameIds } } });
      assert.equal(await prisma.game.count({ where: { id: { in: createdGameIds } } }), 0, "temporary games must be removed");
    }
    if (createdGenreId) {
      await prisma.genre.deleteMany({ where: { id: createdGenreId } });
      assert.equal(await prisma.genre.count({ where: { id: createdGenreId } }), 0, "temporary genre must be removed");
    }
  } finally {
    await prisma.$disconnect();
  }
}
