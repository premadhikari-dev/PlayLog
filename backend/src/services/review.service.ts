import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../db/prisma.js";
import { AppError } from "../utils/app-error.js";
import type { CreateReview, EditReview, ReviewQuery } from "../validation/review.schemas.js";
import { isApprovedCatalogueGame } from "./catalogue-filter.service.js";

const publicFields = {
  id: true, content: true, rating: true, spoiler: true, createdAt: true, updatedAt: true,
  user: { select: { id: true, username: true } },
  _count: { select: { likes: true, comments: true } },
  game: { select: { externalApiId: true } },
} satisfies Prisma.ReviewSelect;

function present(row: Prisma.ReviewGetPayload<{ select: typeof publicFields }>) {
  return {
    id: row.id, gameId: row.game.externalApiId, username: row.user.username,
    authorId: row.user.id, likeCount: row._count.likes, commentCount: row._count.comments,
    rating: Number(row.rating), content: row.content, containsSpoilers: row.spoiler,
    createdAt: row.createdAt, updatedAt: row.updatedAt,
  };
}

async function approvedGame(externalApiId: number) {
  const game = await prisma.game.findUnique({
    where: { externalApiId },
    select: { id: true, hidden: true, name: true, description: true, genres: { select: { genre: { select: { name: true } } } } },
  });
  if (!game || !isApprovedCatalogueGame({
    id: externalApiId, hidden: game.hidden, name: game.name, description: game.description, genres: game.genres.map(link => link.genre),
  })) throw new AppError(404, "GAME_NOT_FOUND", "That game is unavailable.");
  return game.id;
}

const missing = () => new AppError(404, "REVIEW_NOT_FOUND", "That review is unavailable.");

export const reviews = {
  async create(userId: string, input: CreateReview) {
    const gameId = await approvedGame(input.gameId);
    try {
      const row = await prisma.review.create({
        data: { userId, gameId, rating: input.rating, content: input.content ?? "", spoiler: input.containsSpoilers ?? false },
        select: publicFields,
      });
      return present(row);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
        throw new AppError(409, "REVIEW_EXISTS", "You already rated this game. Edit your existing review.");
      throw error;
    }
  },

  async mine(userId: string, externalId: number) {
    const gameId = await approvedGame(externalId);
    const row = await prisma.review.findUnique({ where: { userId_gameId: { userId, gameId } }, select: publicFields });
    return row ? present(row) : null;
  },

  async list(externalId: number, { page, pageSize, sortBy }: ReviewQuery) {
    const gameId = await approvedGame(externalId);
    const orderBy: Prisma.ReviewOrderByWithRelationInput[] = [];
    if (sortBy === "highest-rated") orderBy.push({ rating: "desc" });
    orderBy.push({ createdAt: sortBy === "oldest" ? "asc" : "desc" }, { id: "asc" });
    const [rows, totalItems] = await prisma.$transaction([
      prisma.review.findMany({ where: { gameId }, orderBy, select: publicFields, skip: (page - 1) * pageSize, take: pageSize }),
      prisma.review.count({ where: { gameId } }),
    ], { isolationLevel: "RepeatableRead" });
    return { items: rows.map(present), pagination: { page, pageSize, totalItems, totalPages: Math.ceil(totalItems / pageSize) } };
  },

  async update(userId: string, id: string, input: EditReview) {
    const owned = await prisma.review.findFirst({ where: { id, userId }, select: { game: { select: { externalApiId: true } } } });
    if (!owned) throw missing();
    await approvedGame(owned.game.externalApiId);
    try {
      const row = await prisma.review.update({
        where: { id, userId }, data: { rating: input.rating, content: input.content, spoiler: input.containsSpoilers }, select: publicFields,
      });
      return present(row);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") throw missing();
      throw error;
    }
  },

  async remove(userId: string, id: string) {
    const result = await prisma.review.deleteMany({ where: { id, userId } });
    if (!result.count) throw missing();
    return { removed: true };
  },

  async stats(externalId: number) {
    const gameId = await approvedGame(externalId);
    const groupedRatings = prisma.review.groupBy({
      by: ["rating"], where: { gameId }, _count: { _all: true },
    });
    const [groups, reviewCount] = await prisma.$transaction([
      groupedRatings,
      prisma.review.count({ where: { gameId, content: { not: "" } } }),
    ], { isolationLevel: "RepeatableRead" });
    const distribution: Record<string, number> = {};
    for (let half = 1; half <= 10; half++) distribution[(half / 2).toFixed(1)] = 0;
    let sum = 0;
    let totalRatings = 0;
    for (const group of groups) {
      const rating = Number(group.rating);
      distribution[rating.toFixed(1)] = group._count._all;
      totalRatings += group._count._all;
      sum += rating * group._count._all;
    }
    return { averageRating: totalRatings ? sum / totalRatings : null, totalRatings, reviewCount, distribution };
  },
};
