import { LibraryStatus, Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import { prisma } from "../db/prisma.js";
import { MANUALLY_BLOCKED_RAWG_GAME_IDS } from "../config/catalogue-filter.config.js";
import { isApprovedCatalogueGame } from "./catalogue-filter.service.js";
import { AppError } from "../utils/app-error.js";
import type { AddLibraryGameInput, LibraryQuery, UpdateLibraryGameInput } from "../validation/library.schemas.js";

const GAME_WITH_GENRES = {
  genres: { include: { genre: true } },
} satisfies Prisma.GameInclude;

const LIBRARY_ENTRY_INCLUDE = {
  game: { include: GAME_WITH_GENRES },
} satisfies Prisma.UserGameInclude;

/** Callers outside the owner-only library routes can ask for several statuses at once. */
type LibraryFilter = Omit<LibraryQuery, "status"> & { status?: Prisma.UserGameWhereInput["status"] };
type LibraryDatabase = Pick<PrismaClient, "game" | "userGame">;
type GameWithGenres = Prisma.GameGetPayload<{ include: typeof GAME_WITH_GENRES }>;
type LibraryEntryWithGame = Prisma.UserGameGetPayload<{ include: typeof LIBRARY_ENTRY_INCLUDE }>;

const LIBRARY_STATUSES = Object.values(LibraryStatus);

function isUniqueConstraintError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

function unavailableGame(): AppError {
  // Do not reveal whether a blocked catalogue record exists or why it was filtered.
  return new AppError(404, "GAME_NOT_FOUND", "That game is unavailable.");
}

function isApprovedLocalGame(game: GameWithGenres): boolean {
  return isApprovedCatalogueGame({
    id: game.externalApiId,
    hidden: game.hidden,
    name: game.name,
    description: game.description,
    genres: game.genres.map(({ genre }) => ({ name: genre.name })),
  });
}

function toLibraryEntry(entry: LibraryEntryWithGame) {
  return {
    id: entry.id,
    gameId: entry.game.externalApiId,
    status: entry.status,
    personalRating: entry.personalRating === null ? null : Number(entry.personalRating),
    createdAt: entry.createdAt.toISOString(),
    updatedAt: entry.updatedAt.toISOString(),
    game: {
      id: entry.game.externalApiId,
      title: entry.game.name,
      backgroundImage: entry.game.coverImage,
      releaseDate: entry.game.releaseDate?.toISOString().slice(0, 10) ?? null,
      genres: entry.game.genres.map(({ genre }) => ({ id: genre.id, name: genre.name })),
    },
  };
}

function orderBy(input: LibraryFilter): Prisma.UserGameOrderByWithRelationInput[] {
  const direction = input.sortOrder;
  switch (input.sortBy) {
    case "addedAt":
      return [{ createdAt: direction }, { id: "asc" }];
    case "updatedAt":
      return [{ updatedAt: direction }, { id: "asc" }];
    case "title":
      return [{ game: { name: direction } }, { id: "asc" }];
    case "releaseDate":
      return [{ game: { releaseDate: direction } }, { id: "asc" }];
  }
}

function libraryWhere(userId: string, input: Pick<LibraryFilter, "status" | "genre"> = {}): Prisma.UserGameWhereInput {
  const blockedIds = [...MANUALLY_BLOCKED_RAWG_GAME_IDS];
  return {
    userId,
    ...(input.status ? { status: input.status } : {}),
    game: {
      externalApiId: { notIn: blockedIds },
      ...(input.genre
        ? { genres: { some: { genre: { name: { equals: input.genre, mode: "insensitive" } } } } }
        : {}),
    },
  };
}

function requireSafeEntry(entry: LibraryEntryWithGame | null): LibraryEntryWithGame {
  if (!entry || !isApprovedLocalGame(entry.game)) throw unavailableGame();
  return entry;
}

export function createLibraryService(database: LibraryDatabase = prisma) {
  return {
    async addGame(userId: string, input: AddLibraryGameInput) {
      const game = await database.game.findUnique({
        where: { externalApiId: input.gameId },
        include: GAME_WITH_GENRES,
      });
      if (!game || !isApprovedLocalGame(game)) throw unavailableGame();

      try {
        const entry = await database.userGame.create({
          data: { userId, gameId: game.id, status: input.status },
          include: LIBRARY_ENTRY_INCLUDE,
        });
        return toLibraryEntry(entry);
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          throw new AppError(409, "ALREADY_IN_LIBRARY", "That game is already in your library.");
        }
        throw error;
      }
    },

    async getLibrary(userId: string, input: LibraryFilter) {
      // Filter in memory before slicing so legacy low-quality rows do not create short pages or inflate totals.
      const entries = await database.userGame.findMany({
        where: libraryWhere(userId, input),
        include: LIBRARY_ENTRY_INCLUDE,
        orderBy: orderBy(input),
      });
      const approved = entries.filter((entry) => isApprovedLocalGame(entry.game));
      const totalItems = approved.length;
      const offset = (input.page - 1) * input.pageSize;

      return {
        items: approved.slice(offset, offset + input.pageSize).map(toLibraryEntry),
        pagination: {
          page: input.page,
          pageSize: input.pageSize,
          totalItems,
          totalPages: Math.ceil(totalItems / input.pageSize),
        },
      };
    },

    async updateGameStatus(userId: string, rawgGameId: number, input: UpdateLibraryGameInput) {
      const existing = await database.userGame.findFirst({
        where: { userId, game: { externalApiId: rawgGameId } },
        include: LIBRARY_ENTRY_INCLUDE,
      });
      const safeExisting = requireSafeEntry(existing);

      // Both owner and game identity are part of the write predicate; no request can reassign either.
      const updated = await database.userGame.updateMany({
        where: { id: safeExisting.id, userId, game: { externalApiId: rawgGameId } },
        data: { status: input.status },
      });
      if (updated.count === 0) throw unavailableGame();

      const result = await database.userGame.findFirst({
        where: { id: safeExisting.id, userId },
        include: LIBRARY_ENTRY_INCLUDE,
      });
      return toLibraryEntry(requireSafeEntry(result));
    },

    async removeGame(userId: string, rawgGameId: number) {
      // deleteMany allows the owner check and game lookup to be enforced in the DELETE predicate itself.
      const removed = await database.userGame.deleteMany({
        where: { userId, game: { externalApiId: rawgGameId } },
      });
      if (removed.count === 0) throw unavailableGame();
      return { removed: true as const };
    },

    async getStats(userId: string) {
      const entries = await database.userGame.findMany({
        where: libraryWhere(userId),
        include: LIBRARY_ENTRY_INCLUDE,
      });
      const safeEntries = entries.filter((entry) => isApprovedLocalGame(entry.game));
      const counts: Record<(typeof LIBRARY_STATUSES)[number], number> = {
        PLAYING: 0,
        PLAYED: 0,
        WANT_TO_PLAY: 0,
        COMPLETED: 0,
        DROPPED: 0,
      };
      for (const entry of safeEntries) counts[entry.status] += 1;
      return { ...counts, total: safeEntries.length };
    },
  };
}

export const libraryService = createLibraryService();
export type LibraryService = ReturnType<typeof createLibraryService>;
