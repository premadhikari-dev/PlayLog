import { prisma } from "../db/prisma.js";
import { missing, pageResult, pageSlice } from "./social-shared.js";
import type { SocialPage } from "../validation/social.schemas.js";

const notificationFields = { id: true, type: true, createdAt: true, isRead: true } as const;

export const notifications = {
  async list(userId: string, query: SocialPage) {
    const where = { userId };
    const [items, count] = await prisma.$transaction([
      prisma.notification.findMany({
        where, ...pageSlice(query), select: notificationFields, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      }),
      prisma.notification.count({ where }),
    ], { isolationLevel: "RepeatableRead" });
    return pageResult(items, query, count);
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
