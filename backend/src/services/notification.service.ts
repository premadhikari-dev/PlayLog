import type { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../db/prisma.js";
import { isVisibleSocialGame, missing, pageResult, pageSlice, publicUser, socialGame } from "./social-shared.js";
import type { SocialPage } from "../validation/social.schemas.js";

const notificationFields = {
  id: true,
  type: true,
  createdAt: true,
  isRead: true,
  actor: { select: publicUser },
  review: { select: { id: true, game: { select: socialGame } } },
  comment: { select: { id: true } },
} satisfies Prisma.NotificationSelect;

type NotificationEvent = { userId: string; actorId: string } & (
  | { type: "FOLLOW" }
  | { type: "REVIEW_LIKE"; reviewId: string }
  | { type: "COMMENT"; reviewId: string; commentId: string }
);

/** Call once after a successful action, inside the transaction that writes it. */
export async function notify(tx: Prisma.TransactionClient, event: NotificationEvent) {
  if (event.actorId === event.userId) return;
  await tx.notification.create({ data: event });
}

export const notifications = {
  async unreadCount(userId: string) {
    return { unreadCount: await prisma.notification.count({ where: { userId, isRead: false } }) };
  },
  async list(userId: string, query: SocialPage) {
    const where = { userId };
    const [items, count] = await prisma.$transaction([
      prisma.notification.findMany({
        where, ...pageSlice(query), select: notificationFields, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      }),
      prisma.notification.count({ where }),
    ], { isolationLevel: "RepeatableRead" });
    return pageResult(items.map(({ review, comment, ...item }) => {
      const visible = review && isVisibleSocialGame(review.game);
      return {
        ...item,
        review: visible ? { id: review.id, gameId: review.game.externalApiId, gameTitle: review.game.name } : null,
        comment: visible ? comment : null,
      };
    }), query, count);
  },
  async markRead(userId: string, id: string) {
    const result = await prisma.notification.updateMany({ where: { id, userId }, data: { isRead: true } });
    if (!result.count) throw missing("NOTIFICATION");
    return { id, isRead: true };
  },
  async markAllRead(userId: string) {
    const result = await prisma.notification.updateMany({ where: { userId, isRead: false }, data: { isRead: true } });
    return { updatedCount: result.count };
  },
};
