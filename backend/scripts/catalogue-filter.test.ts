import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import test from "node:test";
import express from "express";
import { z } from "zod";
import { errorHandler } from "../src/middleware/error-handler.js";
import { createGamesRouter } from "../src/routes/games.routes.js";
import { createRawgCatalogueService, type RawgGet } from "../src/services/rawg.service.js";
import { isApprovedCatalogueGame, isTrustedRawgGame } from "../src/services/catalogue-filter.service.js";
import { hasExplicitSexualContent } from "../src/services/content-filter.service.js";
import { isCatalogueQualityGame } from "../src/services/catalogue-quality.service.js";

type GameRecord = Record<string, unknown>;
type GenreRecord = Record<string, unknown>;

type ApiResponse = {
  success?: boolean;
  data?: {
    id?: number;
    count?: number;
    page?: number;
    pageSize?: number;
    hasNextPage?: boolean;
    totalIsExact?: boolean;
    results?: Array<Record<string, unknown>>;
    [key: string]: unknown;
  };
  error?: { code?: string; message?: string };
};

function game(id: number, name: string, extra: GameRecord = {}): GameRecord {
  return { id, name, slug: `game-${id}`, metacritic: 80, ...extra };
}

function genre(id: number, name: string, extra: GenreRecord = {}): GenreRecord {
  return { id, name, slug: name.toLowerCase().replace(/\s+/gu, "-"), ...extra };
}

function createService(options: {
  gamePages?: GameRecord[][];
  genres?: GenreRecord[];
  details?: Record<number, GameRecord>;
  manuallyBlockedIds?: Set<number>;
  beforeFetch?: (path: string, query: URLSearchParams) => void;
} = {}) {
  const gamePages = options.gamePages ?? [[]];
  const genres = options.genres ?? [];
  const details = options.details ?? {};
  const calls: Array<{ path: string; query: URLSearchParams }> = [];
  const cachedGames: GameRecord[] = [];
  const cachedGenres: GenreRecord[] = [];
  const rawResponseCache = new Map<string, unknown>();
  let rawResponseCacheHits = 0;
  const rawgGet: RawgGet = async <T>(path: string, query: URLSearchParams, schema: z.ZodType<T>) => {
    const copiedQuery = new URLSearchParams(query);
    calls.push({ path, query: copiedQuery });
    options.beforeFetch?.(path, copiedQuery);

    const cacheKey = `${path}?${copiedQuery.toString()}`;
    let payload = rawResponseCache.get(cacheKey);
    if (payload === undefined) {
      if (path === "/games") {
        const pageNumber = Number(query.get("page") ?? "1");
        payload = {
          count: gamePages.reduce((total, page) => total + page.length, 0),
          next: pageNumber < gamePages.length ? `https://rawg.example/games?page=${pageNumber + 1}` : null,
          previous: pageNumber > 1 ? `https://rawg.example/games?page=${pageNumber - 1}` : null,
          results: gamePages[pageNumber - 1] ?? [],
        };
      } else if (path === "/genres") {
        payload = { count: genres.length, next: null, previous: null, results: genres };
      } else {
        const id = Number(path.split("/").at(-1));
        payload = details[id] ?? game(id, "Fallback game");
      }
      rawResponseCache.set(cacheKey, payload);
    } else {
      rawResponseCacheHits += 1;
    }

    return schema.parse(payload);
  };

  const service = createRawgCatalogueService({
    rawgGet,
    cacheGames: async (items) => { cachedGames.push(...items); },
    cacheGenres: async (items) => { cachedGenres.push(...items); },
    manuallyBlockedIds: options.manuallyBlockedIds,
  });

  return { service, calls, cachedGames, cachedGenres, get rawResponseCacheHits() { return rawResponseCacheHits; } };
}

async function startTestApi(service: ReturnType<typeof createService>["service"]) {
  const app = express();
  app.use("/api", createGamesRouter(service));
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address() as AddressInfo;

  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () => new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    }),
  };
}

async function withTestApi<T>(service: ReturnType<typeof createService>["service"], run: (baseUrl: string) => Promise<T>): Promise<T> {
  const api = await startTestApi(service);
  try {
    return await run(api.baseUrl);
  } finally {
    await api.close();
  }
}

async function getApi(baseUrl: string, path: string): Promise<{ status: number; body: ApiResponse }> {
  const response = await fetch(`${baseUrl}${path}`);
  return { status: response.status, body: await response.json() as ApiResponse };
}

test("adult-content filtering uses ESRB, titles, tags, and descriptions conservatively", () => {
  assert.equal(hasExplicitSexualContent({ name: "hEnTaI Clicker" }), true);
  assert.equal(hasExplicitSexualContent({ name: "Explicit Art", description: "<p>Explicit sexual content.</p>" }), true);
  assert.equal(hasExplicitSexualContent({ name: "Romance Quest", tags: [{ id: 1, name: "Sexual Content", slug: "sexual-content" }] }), true);
  assert.equal(hasExplicitSexualContent({ name: "Adult game", esrb_rating: { id: 5, name: "Adults Only 18+", slug: "adults-only" } }), true);
  assert.equal(hasExplicitSexualContent({ name: "Dream Story", description: "<p>P&#111;rnographic gameplay.</p>" }), true);
  assert.equal(hasExplicitSexualContent({ name: "Unrated title", tags: [{ name: "Nudity", slug: "nudity" }] }), true);

  // This mirrors the actual RAWG detail shape observed for The Witcher 3.
  const ratedMatureWithNudityTag = {
    id: 3328,
    name: "The Witcher 3: Wild Hunt",
    esrb_rating: { id: 4, name: "Mature", slug: "mature" },
    tags: [{ id: 44, name: "Nudity", slug: "nudity", language: "eng" }],
  };
  assert.equal(hasExplicitSexualContent(ratedMatureWithNudityTag), false);

  assert.equal(hasExplicitSexualContent({ name: "The Last of Us", esrb_rating: { name: "Mature", slug: "mature" }, description: "Violence, horror, and intense action." }), false);
  assert.equal(hasExplicitSexualContent({ name: "Doom Eternal", description: "Fast-paced action against demons." }), false);
  assert.equal(hasExplicitSexualContent({ name: "A Summer Romance", description: "A gentle story about relationships." }), false);
  assert.equal(hasExplicitSexualContent({ name: "Xylophone Quest" }), false);
  for (const name of ["Essex Racing", "SpongeBob: Battle for Bikini Bottom", "Desperados: Wanted Dead or Alive"]) {
    assert.equal(hasExplicitSexualContent({ name }), false, name);
  }
  assert.equal(hasExplicitSexualContent({ name: "Life Story", description: "Choose the age and sex of your character." }), false);
  for (const name of ["Sex Quest", "SEX! At Alexanderplatz", "Sex-Loving Family", "Knightly Passions (Adult Game) 18+", "Femdom Waifu", "Dead or Alive 5"]) {
    assert.equal(hasExplicitSexualContent({ name }), true, name);
  }
});

test("catalogue-quality filtering rejects placeholders but keeps legitimate sparse games", () => {
  assert.equal(isCatalogueQualityGame(game(1, "test test game")), false);
  assert.equal(isCatalogueQualityGame(game(2, "Placeholder")), false);
  assert.equal(isCatalogueQualityGame(game(3, "   ")), false);
  assert.equal(isCatalogueQualityGame({ name: "Missing ID" }), false);
  assert.equal(isCatalogueQualityGame(game(0, "Invalid ID")), false);

  assert.equal(isCatalogueQualityGame(game(4, "Test Drive Unlimited")), true);
  assert.equal(isCatalogueQualityGame(game(5, "Hollow Knight", { background_image: null, description: null })), true);
  assert.equal(isCatalogueQualityGame(game(6, "A Short Hike", { rating: 0 })), true);
  assert.equal(isCatalogueQualityGame(game(7, "Unknown indie title")), true);
});

test("manual blocks and automated checks combine before a game is approved", () => {
  const manualIds = new Set([876543]);
  assert.equal(isApprovedCatalogueGame(game(876543, "Apparently harmless"), manualIds), false);
  assert.equal(isApprovedCatalogueGame(game(876544, "Hentai archive"), manualIds), false);
  assert.equal(isApprovedCatalogueGame(game(876545, "Hades"), manualIds), true);
});

test("live games need evidence of being reviewed or rated, and hidden rows stay hidden", async () => {
  const mature = { slug: "mature" };
  assert.equal(isTrustedRawgGame({ id: 1, name: "Innocent Title" }), false);
  assert.equal(isTrustedRawgGame({ id: 1, metacritic: null, esrb_rating: null, ratings_count: 500 }), false);
  assert.equal(isTrustedRawgGame({ id: 1, esrb_rating: mature, ratings_count: 2 }), false);
  assert.equal(isTrustedRawgGame({ id: 1, esrb_rating: mature, ratings_count: 20 }), true);
  assert.equal(isTrustedRawgGame({ id: 1, esrb_rating: { slug: "teen" }, ratings_count: 0 }), false);
  assert.equal(isTrustedRawgGame({ id: 1, metacritic: 70 }), true);
  assert.equal(isApprovedCatalogueGame({ id: 1, name: "Hades", hidden: true }), false);
  assert.equal(isApprovedCatalogueGame({ id: 1, name: "Hades", hidden: false }), true);

  const mock = createService({ gamePages: [[game(1, "Innocent Title", { metacritic: null }), game(2, "Hades")]] });
  const page = await mock.service.listGames({ page: 1, pageSize: 20 });
  assert.deepEqual(page.results.map(({ id }) => id), [2]);
  assert.deepEqual(mock.cachedGames.map(({ id }) => id), [2]);
});

test("catalogue endpoint backfills approved results before paginating and only persists approved games", async () => {
  const safeFirstPage = Array.from({ length: 12 }, (_, index) => game(index + 1, `Approved game ${index + 1}`));
  const rejectedRecords = [
    game(100, "Hentai Clicker"),
    game(101, "AO-rated game", { esrb_rating: { id: 5, name: "Adults Only 18+", slug: "adults-only" } }),
    game(102, "Explicit tags", { tags: [{ name: "Sexual Content", slug: "sexual-content" }] }),
    game(103, "test test game"),
    game(104, "Unrated nudity", { tags: [{ name: "Nudity", slug: "nudity" }] }),
    game(993099, "Manual block ID"),
    ...Array.from({ length: 22 }, (_, index) => game(200 + index, `XXX placeholder ${index}`)),
  ];
  const secondPage = Array.from({ length: 40 }, (_, index) => game(1_000 + index, `Page two game ${index + 1}`));
  const thirdPage = Array.from({ length: 40 }, (_, index) => game(2_000 + index, `Page three game ${index + 1}`));
  const mock = createService({ gamePages: [safeFirstPage.concat(rejectedRecords), secondPage, thirdPage] });

  await withTestApi(mock.service, async (baseUrl) => {
    const { status, body } = await getApi(baseUrl, "/api/games?page=1&pageSize=20&ordering=-rating");
    assert.equal(status, 200);
    assert.equal(body.success, true);
    assert.equal(body.data?.results?.length, 20);
    assert.equal(body.data?.hasNextPage, true);
    assert.equal(body.data?.totalIsExact, false);
    assert.equal(body.data?.count, 52);
    assert.deepEqual(body.data?.results?.slice(0, 12).map((item) => item.id), safeFirstPage.map((item) => item.id));
    assert.equal(body.data?.results?.some((item) => String(item.name).toLowerCase().includes("hentai")), false);

    const pageTwo = await getApi(baseUrl, "/api/games?page=2&pageSize=20&ordering=-rating");
    assert.equal(pageTwo.status, 200);
    assert.deepEqual(pageTwo.body.data?.results?.map((item) => item.id), secondPage.slice(8, 28).map((item) => item.id));
    assert.equal(pageTwo.body.data?.results?.some((item) => [100, 101, 102, 103, 104, 993099].includes(Number(item.id))), false);
  });

  assert.equal(mock.calls.filter((call) => call.path === "/games").every((call) => call.query.get("page_size") === "40"), true);
  assert.equal(mock.cachedGames.length, 40);
  assert.equal(mock.cachedGames.some((item) => [100, 101, 102, 103, 104, 993099].includes(Number(item.id))), false);
});

test("search remains relevance-ranked, including when a stale ordering parameter is sent", async () => {
  const mock = createService({ gamePages: [[game(1, "Hollow Knight"), game(2, "Hollow Knight: Silksong")]] });
  await withTestApi(mock.service, async (baseUrl) => {
    const { status, body } = await getApi(baseUrl, "/api/games/search?q=Hollow%20Knight&ordering=-rating&pageSize=2");
    assert.equal(status, 200);
    assert.deepEqual(body.data?.results?.map((item) => item.name), ["Hollow Knight", "Hollow Knight: Silksong"]);
  });

  const searchCall = mock.calls.find((call) => call.path === "/games");
  assert.equal(searchCall?.query.get("search"), "Hollow Knight");
  assert.equal(searchCall?.query.get("ordering"), null);
});

test("genre filtering and sorting keep using the same approved-game pipeline", async () => {
  const mock = createService({
    gamePages: [[
      game(1, "Action game", { genres: [{ id: 4, name: "Action", slug: "action" }] }),
      game(2, "Hentai action game", { genres: [{ id: 4, name: "Action", slug: "action" }] }),
    ]],
  });

  await withTestApi(mock.service, async (baseUrl) => {
    const { status, body } = await getApi(baseUrl, "/api/games?genre=action&ordering=-rating&pageSize=20");
    assert.equal(status, 200);
    assert.deepEqual(body.data?.results?.map((item) => item.name), ["Action game"]);
  });

  const call = mock.calls.find((item) => item.path === "/games");
  assert.equal(call?.query.get("genres"), "action");
  assert.equal(call?.query.get("ordering"), "-rating");
});

test("descriptive tags add genres without duplicates, store features or the raw tags", async () => {
  const mock = createService({ details: { 1: game(1, "Dark Station", {
    genres: [{ id: 5, name: "RPG", slug: "role-playing-games-rpg" }],
    tags: [
      { id: 24, name: "RPG", slug: "rpg" },
      { id: 17, name: "Survival Horror", slug: "survival-horror" },
      { id: 16, name: "Horror", slug: "horror" },
      { id: 40, name: "Steam Achievements", slug: "steam-achievements" },
      null, { slug: "stealth" },
    ],
  }) } });
  const details = await mock.service.getGameDetails(1) as GameRecord;
  assert.deepEqual((details.genres as GenreRecord[]).map(({ name }) => name), ["RPG", "Horror", "Survival"]);
  assert.equal("tags" in details, false);
});

test("genre endpoint omits explicit and placeholder genre labels and unfiltered game counts", async () => {
  const mock = createService({
    genres: [
      genre(4, "Action", { games_count: 12, image_background: "https://media.rawg.io/action.jpg" }),
      genre(40, "Hentai"),
      genre(41, "test test game"),
    ],
  });

  await withTestApi(mock.service, async (baseUrl) => {
    const { status, body } = await getApi(baseUrl, "/api/genres?page=1&pageSize=20");
    assert.equal(status, 200);
    assert.deepEqual(body.data?.results?.map((item) => item.name), ["Action"]);
    assert.equal(body.data?.results?.[0]?.games_count, undefined);
    assert.equal(body.data?.totalIsExact, true);
  });
  assert.equal(mock.cachedGenres.length, 1);
});

test("blocked game details return a generic 404 without fetching or caching the record", async () => {
  const mock = createService({
    manuallyBlockedIds: new Set([993099]),
    details: {
      900: game(900, "Ordinary title", { tags: [{ name: "Pornographic content", slug: "pornographic-content" }] }),
    },
  });

  await withTestApi(mock.service, async (baseUrl) => {
    const manuallyBlocked = await getApi(baseUrl, "/api/games/993099");
    assert.equal(manuallyBlocked.status, 404);
    assert.equal(JSON.stringify(manuallyBlocked.body).includes("Hentai"), false);

    const metadataBlocked = await getApi(baseUrl, "/api/games/900");
    assert.equal(metadataBlocked.status, 404);
    assert.equal(JSON.stringify(metadataBlocked.body).includes("Pornographic"), false);
  });

  assert.equal(mock.calls.some((call) => call.path === "/games/993099"), false);
  assert.equal(mock.cachedGames.length, 0);
});

test("every cached RAWG response is filtered again when the block list changes", async () => {
  const manuallyBlockedIds = new Set<number>();
  const cachedRawgPage = [game(800, "Cached entry")];
  const mock = createService({ gamePages: [cachedRawgPage], manuallyBlockedIds });

  const resultBeforeBlock = await mock.service.listGames({ page: 1, pageSize: 20 });
  assert.deepEqual(resultBeforeBlock.results.map((item) => item.id), [800]);
  manuallyBlockedIds.add(800);
  const resultAfterBlock = await mock.service.listGames({ page: 1, pageSize: 20 });
  assert.deepEqual(resultAfterBlock.results, []);
  assert.equal(mock.rawResponseCacheHits, 1);
});

test("previously stored records are not read back into catalogue responses", async () => {
  const mock = createService({ gamePages: [[game(10, "Approved RAWG game")]] });
  const previouslyStoredBlockedRecord = game(11, "test test game");

  await withTestApi(mock.service, async (baseUrl) => {
    const { status, body } = await getApi(baseUrl, "/api/games?page=1&pageSize=20");
    assert.equal(status, 200);
    assert.deepEqual(body.data?.results?.map((item) => item.name), ["Approved RAWG game"]);
    assert.equal(JSON.stringify(body).includes(String(previouslyStoredBlockedRecord.name)), false);
  });
});
