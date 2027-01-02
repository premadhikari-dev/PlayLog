import type { PlayerGamesQuery } from "../validation/social.schemas.js";
import { requireUser } from "./follow.service.js";
import { libraryService } from "./library.service.js";

const STATUS = { played: { not: "WANT_TO_PLAY" }, wishlist: "WANT_TO_PLAY" } as const;

/** The public part of a library, most recently added or updated first. Personal ratings stay private. */
export async function getPlayerGames(userId: string, { list, ...page }: PlayerGamesQuery) {
  await requireUser(userId);
  const { items, pagination } = await libraryService.getLibrary(userId, {
    ...page, ...(list ? { status: STATUS[list] } : {}), sortBy: "updatedAt", sortOrder: "desc",
  });
  return {
    items: items.map(({ gameId, status, updatedAt, game }) =>
      ({ gameId, title: game.title, coverImage: game.backgroundImage, status, updatedAt })),
    pagination,
  };
}
