import type { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../db/prisma.js";
import { requireUser } from "./follow.service.js";
import { isVisibleSocialGame, publicUser, socialGame } from "./social-shared.js";
import type { SocialPage } from "../validation/social.schemas.js";

async function reviewActivity(where: Prisma.ReviewWhereInput, { page, pageSize }: SocialPage, withContent: boolean) {
  const offset = (page - 1) * pageSize;

  // Catalogue checks run on stored metadata. Scan in batches so blocked games do
  // not occupy page slots and the application never loads the whole feed at once.
  return prisma.$transaction(async tx => {
    const items = [];
    let visible = 0;
    let cursor: string | undefined;
    while (items.length <= pageSize) {
      const batch = await tx.review.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        take: 100,
        select: {
          id: true, createdAt: true, rating: true, spoiler: true, content: withContent,
          user: { select: publicUser }, game: { select: socialGame },
        },
      });
      for (const review of batch) {
        if (!isVisibleSocialGame(review.game)) continue;
        if (visible++ < offset) continue;
        items.push({
          type: "REVIEW_PUBLISHED",
          createdAt: review.createdAt,
          actor: review.user,
          game: { gameId: review.game.externalApiId, title: review.game.name, coverImage: review.game.coverImage },
          review: { id: review.id, rating: Number(review.rating), containsSpoilers: review.spoiler, ...(withContent ? { content: review.content } : {}) },
        });
        if (items.length > pageSize) break;
      }
      if (batch.length < 100) break;
      cursor = batch[batch.length - 1].id;
    }
    return { items: items.slice(0, pageSize), pagination: { page, pageSize, hasNextPage: items.length > pageSize } };
  }, { isolationLevel: "RepeatableRead" });
}

export function getFeed(userId: string, query: SocialPage) {
  return reviewActivity({ user: { followers: { some: { followerId: userId } } } }, query, false);
}

export async function getPlayerReviews(userId: string, query: SocialPage) {
  await requireUser(userId);
  return reviewActivity({ userId }, query, true);
}
