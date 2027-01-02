import { Prisma } from "../../generated/prisma/client.js";
import { MANUALLY_BLOCKED_RAWG_GAME_IDS } from "../config/catalogue-filter.config.js";
import { prisma } from "../db/prisma.js";
import { AppError } from "../utils/app-error.js";
import { notify } from "./notification.service.js";
import { missing, pageResult, pageSlice, publicUser } from "./social-shared.js";
import type { SocialPage, UserSearch } from "../validation/social.schemas.js";

export async function requireUser(id: string) {
  if (!await prisma.user.findUnique({ where: { id }, select: { id: true } })) throw missing("USER");
}

const visibleGame = { hidden: false, externalApiId: { notIn: [...MANUALLY_BLOCKED_RAWG_GAME_IDS] } };
const played = { status: { not: "WANT_TO_PLAY" }, game: visibleGame } satisfies Prisma.UserGameWhereInput;
const playerCard = {
  ...publicUser, _count: { select: { library: { where: played }, reviews: { where: { game: visibleGame } } } },
} satisfies Prisma.UserSelect;

function toPlayerCard({ _count, ...user }: Prisma.UserGetPayload<{ select: typeof playerCard }>) {
  return { ...user, gamesPlayed: _count.library, reviews: _count.reviews };
}

export const follows = {
  /** The leaderboard: most games played, then most reviews. */
  async top(limit = 10) {
    // shortcut: ranks every player in memory, move to SQL beyond a few thousand players.
    const players = await prisma.user.findMany({ where: { library: { some: played } }, select: playerCard });
    return players.map(toPlayerCard)
      .sort((a, b) => b.gamesPlayed - a.gamesPlayed || b.reviews - a.reviews || a.username.localeCompare(b.username))
      .slice(0, limit);
  },
  async search({ q, ...query }: UserSearch) {
    // Prisma passes LIKE wildcards through, and usernames often contain underscores.
    const where = { username: { contains: q.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" as const } };
    const [items, count] = await prisma.$transaction([
      prisma.user.findMany({ where, ...pageSlice(query), select: playerCard, orderBy: [{ username: "asc" }, { id: "asc" }] }),
      prisma.user.count({ where }),
    ], { isolationLevel: "RepeatableRead" });
    return pageResult(items.map(toPlayerCard), query, count);
  },
  async profile(id: string) {
    const user = await prisma.user.findUnique({
      where: { id }, select: {
        ...publicUser, bio: true, _count: { select: { followers: true, following: true } },
        genres: { select: { genre: { select: { name: true } } }, orderBy: { genre: { name: "asc" } } },
      },
    });
    if (!user) throw missing("USER");
    const { _count, genres, ...identity } = user;
    const favouriteGenres = genres.map(({ genre }) => genre.name);
    const counts = await prisma.genre.findMany({
      where: { name: { notIn: favouriteGenres }, games: { some: { game: { ...visibleGame, libraries: { some: { userId: id } } } } } },
      select: { name: true, _count: { select: { games: { where: { game: { ...visibleGame, libraries: { some: { userId: id } } } } } } } },
    });
    const libraryGenres = counts.sort((a, b) => b._count.games - a._count.games || a.name.localeCompare(b.name))
      .slice(0, 12).map(({ name }) => name);
    return { ...identity, ..._count, favouriteGenres, libraryGenres };
  },
  async add(followerId: string, followingId: string) {
    if (followerId === followingId) throw new AppError(400, "SELF_FOLLOW", "You cannot follow yourself.");
    await requireUser(followingId);
    try {
      await prisma.$transaction(async tx => {
        await tx.follow.create({ data: { followerId, followingId } });
        await notify(tx, { type: "FOLLOW", userId: followingId, actorId: followerId });
      });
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
