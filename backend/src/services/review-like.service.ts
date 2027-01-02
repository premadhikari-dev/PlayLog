import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../db/prisma.js";
import { AppError } from "../utils/app-error.js";
import { notify } from "./notification.service.js";
import { missing, requireVisibleReview } from "./social-shared.js";

export const reviewLikes = {
  async add(userId: string, reviewId: string) {
    try {
      await prisma.$transaction(async tx => {
        const review = await requireVisibleReview(reviewId, tx);
        await tx.reviewLike.create({ data: { userId, reviewId } });
        await notify(tx, { type: "REVIEW_LIKE", userId: review.userId, actorId: userId, reviewId });
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === "P2002") throw new AppError(409, "ALREADY_LIKED", "You already liked this review.");
        if (error.code === "P2003") throw missing("REVIEW");
      }
      throw error;
    }
    return { liked: true };
  },
  async remove(userId: string, reviewId: string) {
    const result = await prisma.reviewLike.deleteMany({ where: { userId, reviewId } });
    if (!result.count) throw missing("LIKE");
    return { liked: false };
  },
  async count(reviewId: string) {
    await requireVisibleReview(reviewId);
    return { likeCount: await prisma.reviewLike.count({ where: { reviewId } }) };
  },
  async status(userId: string, reviewId: string) {
    await requireVisibleReview(reviewId);
    const row = await prisma.reviewLike.findUnique({ where: { userId_reviewId: { userId, reviewId } } });
    return { liked: row !== null };
  },
};
