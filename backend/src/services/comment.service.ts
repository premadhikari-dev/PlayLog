import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../db/prisma.js";
import { notify } from "./notification.service.js";
import { isVisibleSocialGame, missing, pageResult, pageSlice, publicUser, requireVisibleReview, socialGame } from "./social-shared.js";
import type { SocialPage } from "../validation/social.schemas.js";

const commentFields = {
  id: true, reviewId: true, content: true, createdAt: true, updatedAt: true,
  user: { select: publicUser },
} satisfies Prisma.CommentSelect;

export const comments = {
  async create(userId: string, reviewId: string, content: string) {
    try {
      return await prisma.$transaction(async tx => {
        const review = await requireVisibleReview(reviewId, tx);
        const comment = await tx.comment.create({ data: { userId, reviewId, content }, select: commentFields });
        await notify(tx, { type: "COMMENT", userId: review.userId, actorId: userId, reviewId, commentId: comment.id });
        return comment;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") throw missing("REVIEW");
      throw error;
    }
  },
  async list(reviewId: string, query: SocialPage) {
    await requireVisibleReview(reviewId);
    const where = { reviewId };
    const [items, count] = await prisma.$transaction([
      prisma.comment.findMany({
        where, ...pageSlice(query), select: commentFields, orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      }),
      prisma.comment.count({ where }),
    ], { isolationLevel: "RepeatableRead" });
    return pageResult(items, query, count);
  },
  async update(userId: string, id: string, content: string) {
    const where = { id, userId };
    const owned = await prisma.comment.findUnique({
      where, select: { review: { select: { game: { select: socialGame } } } },
    });
    if (!owned || !isVisibleSocialGame(owned.review.game)) throw missing("COMMENT");
    try {
      return await prisma.comment.update({ where, data: { content }, select: commentFields });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") throw missing("COMMENT");
      throw error;
    }
  },
  async remove(userId: string, id: string) {
    const result = await prisma.comment.deleteMany({ where: { id, userId } });
    if (!result.count) throw missing("COMMENT");
    return { removed: true };
  },
};
