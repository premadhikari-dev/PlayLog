import "dotenv/config";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import app from "../src/app.js";
import { env } from "../src/config/env.js";
import { prisma } from "../src/db/prisma.js";

const rawgApiKey = env.RAWG_API_KEY?.trim();
let apiBase = "";
let server: ReturnType<typeof app.listen> | undefined;

type ApiResponse = {
  success?: boolean;
  data?: {
    id?: number;
    count?: number;
    results?: Array<{ id?: number; name?: string; slug?: string; genres?: Array<{ name?: string }> }>;
    genres?: Array<{ name?: string }>;
    [key: string]: unknown;
  };
  error?: { code?: string; [key: string]: unknown };
  [key: string]: unknown;
};

async function get(path: string): Promise<{ response: Response; body: ApiResponse }> {
  const response = await fetch(`${apiBase}${path}`);
  return { response, body: await response.json() as ApiResponse };
}

function assertNoRawgKey(body: ApiResponse): void {
  if (rawgApiKey) assert.equal(JSON.stringify(body).includes(rawgApiKey), false, "API responses must not expose RAWG_API_KEY");
}

try {
  assert.ok(rawgApiKey, "Set RAWG_API_KEY in backend/.env before running the live catalogue smoke check.");

  server = app.listen(0, "127.0.0.1");
  const port = await new Promise<number>((resolve, reject) => {
    server!.once("listening", () => {
      const address = server!.address() as AddressInfo;
      resolve(address.port);
    });
    server!.once("error", reject);
  });
  apiBase = `http://127.0.0.1:${port}`;

  const listing = await get("/api/games?page=1&pageSize=3&search=the%20witcher%203");
  assert.equal(listing.response.status, 200, "GET /api/games should return HTTP 200");
  assert.equal(listing.body.success, true);
  assert.ok((listing.body.data?.results?.length ?? 0) > 0, "search should return at least one game");
  assert.ok(listing.body.data?.results?.[0]?.id, "game result should include its RAWG ID");
  assertNoRawgKey(listing.body);

  const searched = await get("/api/games/search?q=the%20witcher%203&page=1&pageSize=3");
  assert.equal(searched.response.status, 200, "GET /api/games/search should return HTTP 200");
  assert.ok((searched.body.data?.results?.length ?? 0) > 0);
  assertNoRawgKey(searched.body);

  const rawgId = listing.body.data!.results![0]!.id!;
  const details = await get(`/api/games/${rawgId}`);
  assert.equal(details.response.status, 200, "GET /api/games/:id should return HTTP 200");
  assert.equal(details.body.data?.id, rawgId);
  assertNoRawgKey(details.body);

  const genres = await get("/api/genres?page=1&pageSize=3");
  assert.equal(genres.response.status, 200, "GET /api/genres should return HTTP 200");
  assert.ok((genres.body.data?.results?.length ?? 0) > 0);
  assertNoRawgKey(genres.body);

  const firstGenreSlug = genres.body.data?.results?.[0]?.slug;
  assert.ok(firstGenreSlug, "genre result should include its RAWG slug");
  const filteredGames = await get(`/api/games?genre=${encodeURIComponent(firstGenreSlug)}&ordering=-rating&pageSize=3`);
  assert.equal(filteredGames.response.status, 200, "genre filtering and ordering should return HTTP 200");
  assert.ok((filteredGames.body.data?.results?.length ?? 0) > 0);
  assertNoRawgKey(filteredGames.body);

  const invalidPage = await get("/api/games?page=0");
  assert.equal(invalidPage.response.status, 400, "invalid pagination should be rejected");
  const missingSearch = await get("/api/games/search");
  assert.equal(missingSearch.response.status, 400, "search endpoint should require q");
  const invalidId = await get("/api/games/not-a-rawg-id");
  assert.equal(invalidId.response.status, 400, "game endpoint should validate the RAWG ID");

  const cachedGame = await prisma.game.findUnique({
    where: { externalApiId: rawgId },
    include: { genres: { include: { genre: true } } },
  });
  assert.ok(cachedGame, "a game discovered from RAWG should be stored in PostgreSQL");
  const expectedGenreNames = (details.body.data?.genres ?? [])
    .map((genre) => genre.name)
    .filter((name): name is string => typeof name === "string")
    .sort();
  const actualGenreNames = cachedGame.genres.map(({ genre }) => genre.name).sort();
  assert.deepEqual(actualGenreNames, expectedGenreNames, "game/genre join rows should match the discovered RAWG genres");
  const duplicateCount = await prisma.game.count({ where: { externalApiId: rawgId } });
  assert.equal(duplicateCount, 1, "RAWG ID uniqueness should prevent duplicate cached games");

  const genreNames = (genres.body.data?.results ?? [])
    .map((genre) => genre.name)
    .filter((name): name is string => typeof name === "string");
  if (genreNames.length > 0) {
    const cachedGenreCount = await prisma.genre.count({ where: { name: { in: genreNames } } });
    assert.equal(cachedGenreCount, new Set(genreNames).size, "discovered genres should be cached without duplicates");
  }

  console.info("Game catalogue smoke checks passed. Discovered RAWG metadata remains cached in the catalogue.");
} catch (error) {
  console.error(error instanceof Error ? error.message : "Game catalogue smoke check failed.");
  process.exitCode = 1;
} finally {
  if (server?.listening) {
    await new Promise<void>((resolve, reject) => {
      server!.close((error) => error ? reject(error) : resolve());
    });
  }
  await prisma.$disconnect();
}
