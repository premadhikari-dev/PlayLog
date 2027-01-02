import type { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../db/prisma.js";
import { AppError } from "../utils/app-error.js";
import type { SocialPage } from "../validation/social.schemas.js";
import { isApprovedCatalogueGame } from "./catalogue-filter.service.js";

export const publicUser = { id: true, username: true, profileImage: true } satisfies Prisma.UserSelect;

export const socialGame = {
  externalApiId: true,
  hidden: true,
  name: true,
  coverImage: true,
  description: true,
  genres: { select: { genre: { select: { name: true } } } },
} satisfies Prisma.GameSelect;

export function isVisibleSocialGame(game: Prisma.GameGetPayload<{ select: typeof socialGame }>) {
  return isApprovedCatalogueGame({
    id: game.externalApiId,
    hidden: game.hidden,
    name: game.name,
    description: game.description,
    genres: game.genres.map(({ genre }) => genre),
  });
}

export async function requireVisibleReview(id: string, db: Pick<Prisma.TransactionClient, "review"> = prisma) {
  const review = await db.review.findUnique({
    where: { id }, select: { userId: true, game: { select: socialGame } },
  });
  if (!review || !isVisibleSocialGame(review.game)) throw missing("REVIEW");
  return review;
}

export function missing(resource: "USER" | "REVIEW" | "FOLLOW" | "LIKE" | "COMMENT" | "NOTIFICATION" | "PICTURE") {
  return new AppError(404, `${resource}_NOT_FOUND`, `That ${resource.toLowerCase()} is unavailable.`);
}

export function pageResult<T>(items: T[], query: SocialPage, totalItems: number) {
  return { items, pagination: { ...query, totalItems, totalPages: Math.ceil(totalItems / query.pageSize) } };
}

export function pageSlice({ page, pageSize }: SocialPage) {
  return { skip: (page - 1) * pageSize, take: pageSize };
}
