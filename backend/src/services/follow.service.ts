import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../db/prisma.js";
import { AppError } from "../utils/app-error.js";
import { missing, pageResult, pageSlice, publicUser } from "./social-shared.js";
import type { SocialPage } from "../validation/social.schemas.js";

async function requireUser(id: string) {
  if (!await prisma.user.findUnique({ where: { id }, select: { id: true } })) throw missing("USER");
}

export const follows = {
  async add(followerId: string, followingId: string) {
    if (followerId === followingId) throw new AppError(400, "SELF_FOLLOW", "You cannot follow yourself.");
    await requireUser(followingId);
    try {
      await prisma.follow.create({ data: { followerId, followingId } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === "P2002") throw new AppError(409, "ALREADY_FOLLOWING", "You already follow this user.");
        if (error.code === "P2003") throw missing("USER");
      }
      throw error;
    }
    return { following: true };
  },

  async remove(followerId: string, followingId: string) {
    await requireUser(followingId);
    const removed = await prisma.follow.deleteMany({ where: { followerId, followingId } });
    if (!removed.count) throw missing("FOLLOW");
    return { following: false };
  },

  async counts(id: string) {
    const user = await prisma.user.findUnique({
      where: { id }, select: { _count: { select: { followers: true, following: true } } },
    });
    if (!user) throw missing("USER");
    return user._count;
  },

  async status(followerId: string, followingId: string) {
    await requireUser(followingId);
    const row = await prisma.follow.findUnique({ where: { followerId_followingId: { followerId, followingId } } });
    return { following: row !== null };
  },

  async list(id: string, direction: "followers" | "following", query: SocialPage) {
    await requireUser(id);
    const incoming = direction === "followers";
    const where = incoming ? { followingId: id } : { followerId: id };
    const tieBreaker = incoming ? { followerId: "asc" as const } : { followingId: "asc" as const };
    const [rows, count] = await prisma.$transaction([
      prisma.follow.findMany({
        where, ...pageSlice(query),
        orderBy: [{ createdAt: "desc" }, tieBreaker],
        select: { follower: { select: publicUser }, following: { select: publicUser }, createdAt: true },
      }),
      prisma.follow.count({ where }),
    ], { isolationLevel: "RepeatableRead" });
    return pageResult(rows.map(row => ({ user: incoming ? row.follower : row.following, createdAt: row.createdAt })), query, count);
  },
};
