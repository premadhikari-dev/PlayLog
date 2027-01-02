import { z } from "zod";
import { env } from "../config/env.js";
import { prisma } from "../db/prisma.js";
import { AppError } from "../utils/app-error.js";
import { TAG_GENRES } from "../config/tag-genres.config.js";
import { MANUALLY_BLOCKED_RAWG_GAME_IDS } from "../config/catalogue-filter.config.js";
import { isApprovedCatalogueGame, isApprovedCatalogueGenre, isTrustedRawgGame } from "./catalogue-filter.service.js";
import type { CatalogueCandidate } from "./catalogue-quality.service.js";
import type { GamesQuery, GenresQuery } from "../validation/games.schemas.js";

const CACHE_TTL_MS = 60_000;
const CACHE_MAX_ENTRIES = 100;
const REQUEST_TIMEOUT_MS = 8_000;
const RAWG_PAGE_SIZE = 40;
const MAX_RAWG_PAGES_PER_REQUEST = 8;
const RAWG_API_BASE = "https://api.rawg.io/api";

const rawgGenreSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().min(1).max(100),
  slug: z.string().optional(),
  games_count: z.number().int().nonnegative().optional(),
  image_background: z.string().nullable().optional(),
}).passthrough();

// Keep unknown RAWG metadata so content checks can inspect esrb_rating, tags,
// descriptions, and future safety signals before the public response is mapped.
const rawgGameSchema = z.record(z.string(), z.unknown());

const rawgGamesPageSchema = z.object({
  count: z.number().int().nonnegative(),
  next: z.string().nullable().optional(),
  previous: z.string().nullable().optional(),
  results: z.array(rawgGameSchema),
}).passthrough();

const rawgGenresPageSchema = z.object({
  count: z.number().int().nonnegative(),
  next: z.string().nullable().optional(),
  previous: z.string().nullable().optional(),
  results: z.array(rawgGenreSchema),
}).passthrough();

type RawgCandidate = z.infer<typeof rawgGameSchema>;
type RawgGenre = z.infer<typeof rawgGenreSchema>;
type RawgGame = {
  id: number;
  name: string;
  slug?: string;
  description?: string | null;
  released?: string | null;
  background_image?: string | null;
  rating?: number | null;
  metacritic?: number | null;
  genres?: RawgGenre[];
  platforms?: unknown[];
  developers?: unknown[];
  publishers?: unknown[];
  website?: string | null;
};
type CacheEntry = { expiresAt: number; payload: unknown };

// Brief process-local caching both coalesces simultaneous requests and reduces calls
// against RAWG. Durable data is kept in the normalized games/genres join tables.
const responseCache = new Map<string, CacheEntry>();
const pendingRequests = new Map<string, Promise<unknown>>();

function evictExpiredEntries(now: number): void {
  for (const [key, entry] of responseCache) {
    if (entry.expiresAt <= now) responseCache.delete(key);
  }
  while (responseCache.size >= CACHE_MAX_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey === undefined) return;
    responseCache.delete(oldestKey);
  }
}

async function rawgGet<T>(path: string, query: URLSearchParams, schema: z.ZodType<T>): Promise<T> {
  const rawgApiKey = env.RAWG_API_KEY?.trim();
  if (!rawgApiKey) {
    throw new AppError(503, "RAWG_NOT_CONFIGURED", "The game catalogue is not configured yet.");
  }

  const cacheKey = `${path}?${query.toString()}`;
  const now = Date.now();
  const cached = responseCache.get(cacheKey);
  if (cached && cached.expiresAt > now) return schema.parse(cached.payload);

  const pending = pendingRequests.get(cacheKey);
  if (pending) return schema.parse(await pending);

  const request = (async () => {
    const url = new URL(`${RAWG_API_BASE}${path}`);
    for (const [key, value] of query) url.searchParams.set(key, value);
    // RAWG requires its key as a query parameter; the URL is never logged or returned.
    url.searchParams.set("key", rawgApiKey);

    let response: Response;
    try {
      response = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
        throw new AppError(504, "RAWG_TIMEOUT", "The game catalogue took too long to respond.");
      }
      throw new AppError(502, "RAWG_UNAVAILABLE", "The game catalogue is temporarily unavailable.");
    }

    if (response.status === 404) {
      throw new AppError(404, "GAME_NOT_FOUND", "No game matches that RAWG ID.");
    }
    if (response.status === 429) {
      throw new AppError(429, "RAWG_RATE_LIMITED", "The game catalogue is temporarily rate limited. Try again shortly.");
    }
    if (response.status === 401 || response.status === 403 || !response.ok) {
      throw new AppError(502, "RAWG_UNAVAILABLE", "The game catalogue is temporarily unavailable.");
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new AppError(502, "RAWG_INVALID_RESPONSE", "The game catalogue returned an invalid response.");
    }

    const parsed = schema.safeParse(payload);
    if (!parsed.success) {
      throw new AppError(502, "RAWG_INVALID_RESPONSE", "The game catalogue returned an invalid response.");
    }

    evictExpiredEntries(Date.now());
    responseCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, payload });
    return payload;
  })();

  pendingRequests.set(cacheKey, request);
  try {
    return schema.parse(await request);
  } finally {
    pendingRequests.delete(cacheKey);
  }
}

function rawgDate(value: string | null | undefined): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function propertyIsPresent<T extends object, K extends PropertyKey>(
  value: T,
  key: K,
): value is T & Record<K, unknown> {
  return Object.prototype.hasOwnProperty.call(value, key);
}

async function cacheGames(games: RawgGame[]): Promise<void> {
  if (games.length === 0) return;

  // One sorted insert outside the transaction, so concurrent imports cannot deadlock on new genres.
  const genreNames = [...new Set(games.flatMap(({ genres = [] }) => genres.map(({ name }) => name)))].sort();
  await prisma.genre.createMany({ data: genreNames.map((name) => ({ name })), skipDuplicates: true });

  await prisma.$transaction(async (tx) => {
    for (const game of games) {
      const create = {
        externalApiId: game.id,
        name: game.name,
        description: game.description ?? null,
        releaseDate: rawgDate(game.released) ?? null,
        // The existing schema has one image field; RAWG's catalogue background image
        // is stored there, with no schema or migration changes.
        coverImage: game.background_image ?? null,
      };
      const update: {
        name: string;
        description?: string | null;
        releaseDate?: Date | null;
        coverImage?: string | null;
        hidden: boolean;
      } = { name: game.name, hidden: false };

      if (propertyIsPresent(game, "description")) update.description = game.description ?? null;
      if (propertyIsPresent(game, "released")) update.releaseDate = rawgDate(game.released) ?? null;
      if (propertyIsPresent(game, "background_image")) update.coverImage = game.background_image ?? null;

      const cachedGame = await tx.game.upsert({
        where: { externalApiId: game.id },
        create,
        update,
        select: { id: true },
      });

      if (game.genres === undefined) continue;

      const names = game.genres.map(({ name }) => name);
      const cachedGenres = await tx.genre.findMany({ where: { name: { in: names } }, select: { id: true } });
      const genreIds = cachedGenres.map(({ id }) => id);

      await tx.gameGenre.deleteMany({
        where: {
          gameId: cachedGame.id,
          ...(genreIds.length > 0 ? { genreId: { notIn: genreIds } } : {}),
        },
      });
      if (genreIds.length > 0) {
        await tx.gameGenre.createMany({
          data: genreIds.map((genreId) => ({ gameId: cachedGame.id, genreId })),
          skipDuplicates: true,
        });
      }
    }
  });
}

async function cacheGenres(genres: z.infer<typeof rawgGenreSchema>[]): Promise<void> {
  if (genres.length === 0) return;
  await prisma.$transaction(async (tx) => {
    for (const genre of genres) {
      await tx.genre.upsert({
        where: { name: genre.name },
        create: { name: genre.name },
        update: {},
      });
    }
  });
}

function pageQuery(page: number, pageSize: number): URLSearchParams {
  return new URLSearchParams({ page: String(page), page_size: String(pageSize) });
}

function readRecord(value: unknown): CatalogueCandidate | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as CatalogueCandidate
    : undefined;
}

function readNullableString(value: unknown): string | null | undefined {
  if (value === null || typeof value === "string") return value;
  return undefined;
}

function readNullableNumber(value: unknown): number | null | undefined {
  if (value === null || (typeof value === "number" && Number.isFinite(value))) return value;
  return undefined;
}

function sanitizeGenre(value: unknown): RawgGenre | undefined {
  const candidate = readRecord(value);
  if (!candidate || !isApprovedCatalogueGenre(candidate)) return undefined;

  const genre: RawgGenre = { id: candidate.id, name: candidate.name.trim() };
  if (typeof candidate.slug === "string") genre.slug = candidate.slug;
  // RAWG's games_count includes unfiltered records, so omit it rather than imply a filtered total.
  if (candidate.image_background === null || typeof candidate.image_background === "string") {
    genre.image_background = candidate.image_background;
  }
  return genre;
}

/** RAWG lists only one or two genres for most games, so its descriptive tags fill in the rest. */
function genresFromTags(tags: unknown): RawgGenre[] {
  if (!Array.isArray(tags)) return [];
  return tags.flatMap((value) => {
    const tag = readRecord(value);
    if (typeof tag?.id !== "number" || typeof tag.slug !== "string") return [];
    const { id } = tag;
    return (TAG_GENRES.get(tag.slug) ?? []).map((name) => ({ id, name }));
  });
}

function sanitizeGame(candidate: RawgCandidate, manuallyBlockedIds: ReadonlySet<number>): RawgGame | undefined {
  if (!isApprovedCatalogueGame(candidate, manuallyBlockedIds) || !isTrustedRawgGame(candidate)) return undefined;

  const game: RawgGame = { id: candidate.id, name: candidate.name.trim() };
  const slug = typeof candidate.slug === "string" ? candidate.slug : undefined;
  const description = readNullableString(candidate.description);
  const released = readNullableString(candidate.released);
  const backgroundImage = readNullableString(candidate.background_image);
  const rating = readNullableNumber(candidate.rating);
  const metacritic = readNullableNumber(candidate.metacritic);
  const website = readNullableString(candidate.website);

  if (slug !== undefined) game.slug = slug;
  if (description !== undefined) game.description = description;
  if (released !== undefined) game.released = released;
  if (backgroundImage !== undefined) game.background_image = backgroundImage;
  if (rating !== undefined) game.rating = rating;
  if (metacritic !== undefined) game.metacritic = metacritic;
  if (website !== undefined) game.website = website;
  if (Array.isArray(candidate.genres)) {
    const genres = candidate.genres.flatMap((genre) => {
      const safeGenre = sanitizeGenre(genre);
      return safeGenre ? [safeGenre] : [];
    }).concat(genresFromTags(candidate.tags));
    game.genres = genres.filter(({ name }, index) => genres.findIndex((genre) => genre.name === name) === index);
  }
  if (Array.isArray(candidate.platforms)) game.platforms = candidate.platforms;
  if (Array.isArray(candidate.developers)) game.developers = candidate.developers;
  if (Array.isArray(candidate.publishers)) game.publishers = candidate.publishers;
  return game;
}

function toPublicGame(game: RawgGame) {
  return {
    id: game.id,
    name: game.name,
    ...(game.slug !== undefined ? { slug: game.slug } : {}),
    ...(game.description !== undefined ? { description: game.description } : {}),
    ...(game.released !== undefined ? { released: game.released } : {}),
    ...(game.background_image !== undefined ? { background_image: game.background_image } : {}),
    ...(game.rating !== undefined ? { rating: game.rating } : {}),
    ...(game.metacritic !== undefined ? { metacritic: game.metacritic } : {}),
    ...(game.genres !== undefined ? { genres: game.genres } : {}),
    ...(game.platforms !== undefined ? { platforms: game.platforms } : {}),
    ...(game.developers !== undefined ? { developers: game.developers } : {}),
    ...(game.publishers !== undefined ? { publishers: game.publishers } : {}),
    ...(game.website !== undefined ? { website: game.website } : {}),
  };
}

type PageResult<T> = {
  count: number;
  page: number;
  pageSize: number;
  hasNextPage: boolean;
  totalIsExact: boolean;
  results: T[];
};

function pageResult<T>(page: number, pageSize: number, count: number, hasNextPage: boolean, totalIsExact: boolean, results: T[]): PageResult<T> {
  return {
    count,
    page,
    pageSize,
    hasNextPage,
    totalIsExact,
    results,
  };
}

export type RawgGet = <T>(path: string, query: URLSearchParams, schema: z.ZodType<T>) => Promise<T>;
export type RawgCatalogueService = {
  listGames(input: GamesQuery): Promise<PageResult<ReturnType<typeof toPublicGame>>>;
  getGameDetails(rawgId: number): Promise<ReturnType<typeof toPublicGame>>;
  listGenres(input: GenresQuery): Promise<PageResult<RawgGenre>>;
};

type CatalogueServiceDependencies = {
  rawgGet: RawgGet;
  cacheGames: (games: RawgGame[]) => Promise<void>;
  cacheGenres: (genres: RawgGenre[]) => Promise<void>;
  manuallyBlockedIds?: ReadonlySet<number>;
};

function rawgHasNextPage(page: { count: number; next?: string | null }, requestedPage: number): boolean {
  if (page.next !== undefined) return page.next !== null;
  return requestedPage * RAWG_PAGE_SIZE < page.count;
}

function ensurePageFitsScanLimit(page: number, pageSize: number): void {
  const lastRequiredApprovedResult = (page - 1) * pageSize + pageSize;
  if (lastRequiredApprovedResult > RAWG_PAGE_SIZE * MAX_RAWG_PAGES_PER_REQUEST) {
    throw new AppError(400, "CATALOGUE_SCAN_LIMIT", "This page is beyond the safe catalogue scan limit. Refine your search or start from an earlier page.");
  }
}

/** The same filter/pagination pipeline is injectable for deterministic endpoint tests. */
export function createRawgCatalogueService({
  rawgGet: fetchRawg,
  cacheGames: persistGames,
  cacheGenres: persistGenres,
  manuallyBlockedIds = MANUALLY_BLOCKED_RAWG_GAME_IDS,
}: CatalogueServiceDependencies): RawgCatalogueService {
  async function listGames(input: GamesQuery) {
    ensurePageFitsScanLimit(input.page, input.pageSize);
    const offset = (input.page - 1) * input.pageSize;
    const neededWithLookahead = offset + input.pageSize + 1;
    const approved: RawgGame[] = [];
    const seenIds = new Set<number>();
    let sourceHasNext = false;
    let totalIsExact = false;

    for (let sourcePage = 1; sourcePage <= MAX_RAWG_PAGES_PER_REQUEST; sourcePage += 1) {
      const query = pageQuery(sourcePage, RAWG_PAGE_SIZE);
      if (input.search) query.set("search", input.search);
      // Browse critic-reviewed games only, so the bounded scan is not spent on records the filter rejects.
      else query.set("metacritic", "1,100");
      if (input.genre) query.set("genres", input.genre);
      // RAWG's relevance search is lost when `ordering` is combined with `search`.
      if (input.ordering && !input.search) query.set("ordering", input.ordering);

      const page = await fetchRawg("/games", query, rawgGamesPageSchema);
      sourceHasNext = rawgHasNextPage(page, sourcePage);
      totalIsExact = !sourceHasNext;

      for (const candidate of page.results) {
        const game = sanitizeGame(candidate, manuallyBlockedIds);
        if (!game || seenIds.has(game.id)) continue;
        seenIds.add(game.id);
        approved.push(game);
      }

      if (!sourceHasNext || approved.length >= neededWithLookahead) break;
    }

    const pageGames = approved.slice(offset, offset + input.pageSize);
    const hasNextPage = approved.length > offset + input.pageSize;
    await persistGames(pageGames);
    return pageResult(input.page, input.pageSize, approved.length, hasNextPage, totalIsExact, pageGames.map(toPublicGame));
  }

  async function getGameDetails(rawgId: number) {
    const notFound = () => new AppError(404, "GAME_NOT_FOUND", "No game matches that RAWG ID.");
    if (manuallyBlockedIds.has(rawgId)) throw notFound();

    const candidate = await fetchRawg(`/games/${rawgId}`, new URLSearchParams(), rawgGameSchema);
    const game = sanitizeGame(candidate, manuallyBlockedIds);
    if (!game || game.id !== rawgId) throw notFound();

    await persistGames([game]);
    return toPublicGame(game);
  }

  async function listGenres(input: GenresQuery) {
    ensurePageFitsScanLimit(input.page, input.pageSize);
    const offset = (input.page - 1) * input.pageSize;
    const neededWithLookahead = offset + input.pageSize + 1;
    const approved: RawgGenre[] = [];
    const seenIds = new Set<number>();
    let sourceHasNext = false;
    let totalIsExact = false;

    for (let sourcePage = 1; sourcePage <= MAX_RAWG_PAGES_PER_REQUEST; sourcePage += 1) {
      const page = await fetchRawg("/genres", pageQuery(sourcePage, RAWG_PAGE_SIZE), rawgGenresPageSchema);
      sourceHasNext = rawgHasNextPage(page, sourcePage);
      totalIsExact = !sourceHasNext;

      for (const rawGenre of page.results) {
        const genre = sanitizeGenre(rawGenre);
        if (!genre || seenIds.has(genre.id)) continue;
        seenIds.add(genre.id);
        approved.push(genre);
      }

      if (!sourceHasNext || approved.length >= neededWithLookahead) break;
    }

    const pageGenres = approved.slice(offset, offset + input.pageSize);
    const hasNextPage = approved.length > offset + input.pageSize;
    await persistGenres(pageGenres);
    return pageResult(input.page, input.pageSize, approved.length, hasNextPage, totalIsExact, pageGenres);
  }

  return { listGames, getGameDetails, listGenres };
}

const productionCatalogueService = createRawgCatalogueService({
  rawgGet,
  cacheGames,
  cacheGenres,
});

export const { listGames, getGameDetails, listGenres } = productionCatalogueService;
