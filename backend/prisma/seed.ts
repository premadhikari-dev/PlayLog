import { writeFile } from "node:fs/promises";
import type { LibraryStatus } from "../generated/prisma/client.js";
import { env } from "../src/config/env.js";
import { prisma } from "../src/db/prisma.js";
import { registerUser } from "../src/services/auth.service.js";
import { comments } from "../src/services/comment.service.js";
import { follows } from "../src/services/follow.service.js";
import { libraryService } from "../src/services/library.service.js";
import { getGameDetails } from "../src/services/rawg.service.js";
import { reviewLikes } from "../src/services/review-like.service.js";
import { reviews } from "../src/services/review.service.js";
import { AppError } from "../src/utils/app-error.js";
import { buildPlayers, EXTRA_GAME_IDS, PLAYERS } from "./demo-players.js";
import { demoAvatar, demoProfile } from "./demo-profiles.js";
import { profiles } from "../src/services/profile.service.js";

// Demo accounts for local testing. Safe to rerun: existing records are kept and only missing ones are added.
const DETAILS_FILE = new URL("../../DEMO_USERS.txt", import.meta.url);
const DEMO_PASSWORD = "PlaylogDemo1!";

// Verified RAWG IDs.
const GAMES = {
  baldursGate: 324997, borderlands: 802, discoElysium: 545015, dota: 10213, ghost: 58550, gta: 3498, hades: 274755,
  halfLife: 13537, hollowKnight: 9767, lastOfUs: 3636, lifeIsStrange: 3439, limbo: 1030, mario: 28026, minecraft: 22509,
  portal: 13536, portal2: 4200, redDead: 28, skyrim: 5679, stardew: 654, walkingDead: 23027, witcher: 3328,
} as const;
type GameKey = keyof typeof GAMES;
type DemoUser = {
  library: Partial<Record<GameKey, LibraryStatus>>;
  reviews: Partial<Record<GameKey, [rating: number, content: string, containsSpoilers?: boolean]>>;
  follows: string[];
};

const USERS: Record<string, DemoUser> = {
  maya: { // Role-playing games
    library: { witcher: "COMPLETED", skyrim: "PLAYED", baldursGate: "PLAYING", dota: "DROPPED", hades: "WANT_TO_PLAY" },
    reviews: {
      witcher: [5, "Even the small side quests feel like complete stories. I kept putting off the main plot to help one more village."],
      skyrim: [4, "Combat is simple, but walking in any direction and finding something new never got old."],
      dota: [2, "Impressive depth, but the learning curve was too steep for me."],
    },
    follows: ["arjun", "sofia", "liam"],
  },
  arjun: { // Shooters
    library: { halfLife: "COMPLETED", borderlands: "PLAYED", portal2: "COMPLETED", gta: "PLAYING", stardew: "DROPPED" },
    reviews: {
      halfLife: [5, "The gravity gun still makes every room interesting. Great pacing from start to finish."],
      borderlands: [4, "Best with friends. The loot loop is hard to put down."],
      stardew: [2.5, "Charming, but too slow for me."],
    },
    follows: ["maya", "noah"],
  },
  sofia: { // Story-driven games
    library: { lifeIsStrange: "COMPLETED", walkingDead: "COMPLETED", lastOfUs: "PLAYED", discoElysium: "PLAYING" },
    reviews: {
      lifeIsStrange: [4.5, "The rewind idea works because the quiet moments matter as much as the big choices."],
      walkingDead: [5, "The final goodbye between Lee and Clementine stayed with me for days.", true],
      lastOfUs: [4.5, "Tense and beautifully acted. Ellie and Joel carry the whole journey."],
    },
    follows: ["maya", "emma"],
  },
  liam: { // Indie platformers
    library: { hollowKnight: "COMPLETED", limbo: "PLAYED", hades: "PLAYING", mario: "WANT_TO_PLAY" },
    reviews: {
      hollowKnight: [5, "Tough but fair. Exploring without a map at first made the world feel huge."],
      limbo: [4, "Short, eerie and clever. The silence does a lot of the work."],
      hades: [4.5, "Losing a run is fun because the story moves forward every time."],
    },
    follows: ["maya", "emma", "noah"],
  },
  emma: { // Relaxed games
    library: { stardew: "PLAYING", minecraft: "PLAYED", mario: "COMPLETED", gta: "DROPPED" },
    reviews: {
      stardew: [5, "My favourite way to relax after class. One more day always turns into five."],
      minecraft: [4.5, "Still the best game for building something silly with friends."],
      mario: [4, "Every kingdom has a new surprise and the controls feel great."],
    },
    follows: ["liam", "sofia"],
  },
  noah: { // Open worlds and puzzles
    library: { redDead: "COMPLETED", ghost: "PLAYED", portal: "COMPLETED", witcher: "WANT_TO_PLAY" },
    reviews: {
      redDead: [5, "A slow burn that earns its ending. Just riding around is enjoyable."],
      ghost: [4.5, "Following the wind instead of a marker is such a good idea."],
      portal: [4.5, "Short, funny and not a single wasted puzzle."],
    },
    follows: ["arjun", "maya"],
  },
};

const LIKES: Array<[user: string, author: string, game: GameKey]> = [
  ["arjun", "maya", "witcher"], ["sofia", "maya", "witcher"], ["noah", "maya", "witcher"], ["liam", "maya", "skyrim"],
  ["maya", "sofia", "lifeIsStrange"], ["emma", "sofia", "lastOfUs"], ["emma", "liam", "hollowKnight"],
  ["maya", "liam", "hades"], ["noah", "arjun", "halfLife"], ["liam", "emma", "stardew"], ["arjun", "noah", "redDead"],
];

const COMMENTS: Array<[user: string, author: string, game: GameKey, content: string]> = [
  ["noah", "maya", "witcher", "This convinced me to finally start it."],
  ["sofia", "maya", "witcher", "The side quests really are the best part."],
  ["emma", "liam", "hollowKnight", "Is it too hard for a beginner?"],
  ["liam", "emma", "stardew", "Same here, I lost a whole weekend to fishing."],
  ["maya", "arjun", "halfLife", "Agreed, it has aged really well."],
  ["arjun", "noah", "redDead", "That ending was worth the wait."],
];

/** A conflict means an earlier run or manual testing already created the record. */
async function skipExisting(action: Promise<unknown>): Promise<void> {
  try {
    await action;
  } catch (error) {
    if (!(error instanceof AppError && error.statusCode === 409)) throw error;
  }
}

/** Bulk history is written directly so it can carry past dates; services always use the current time. */
async function addPlayers(ids: Record<string, string>) {
  const rows = await prisma.game.findMany({
    where: { externalApiId: { in: [...EXTRA_GAME_IDS] }, hidden: false }, select: { id: true, externalApiId: true },
  });
  const gameIds = new Map(rows.map(row => [row.externalApiId, row.id]));
  const { library, reviews: written, follows: followed } = buildPlayers(new Date(), Object.keys(USERS));
  await prisma.$transaction([
    prisma.userGame.createMany({ skipDuplicates: true, data: library.flatMap(({ user, game, ...entry }) =>
      gameIds.has(game) ? [{ ...entry, userId: ids[user], gameId: gameIds.get(game)! }] : []) }),
    prisma.review.createMany({ skipDuplicates: true, data: written.flatMap(({ user, game, ...review }) =>
      gameIds.has(game) ? [{ ...review, userId: ids[user], gameId: gameIds.get(game)! }] : []) }),
    prisma.follow.createMany({ skipDuplicates: true, data: followed.map(([follower, following]) =>
      ({ followerId: ids[follower], followingId: ids[following] })) }),
  ]);
}

async function writeDetails(ids: string[]) {
  const users = await prisma.user.findMany({
    where: { id: { in: ids } },
    select: {
      username: true, email: true,
      library: { select: { status: true } },
      genres: { select: { genre: { select: { name: true } } }, orderBy: { genre: { name: "asc" } } },
      _count: { select: { reviews: true, followers: true, following: true } },
    },
  });
  const rows = users.map(({ username, email, library, genres, _count }) => {
    const wanted = library.filter(({ status }) => status === "WANT_TO_PLAY").length;
    return { username, email, played: library.length - wanted, wanted, ..._count, genres: genres.map(({ genre }) => genre.name).join(", ") };
  }).sort((a, b) => b.played - a.played || b.reviews - a.reviews || a.username.localeCompare(b.username));
  const line = (cells: Array<string | number>) => cells.map((cell, i) => String(cell).padEnd([4, 16, 30, 8, 14, 9, 11, 11][i] ?? 0)).join("").trimEnd();
  await writeFile(DETAILS_FILE, [
    "PLAYLOG DEMO USERS",
    "",
    "For the local database only. Log in with the email and this password (the same for everyone):",
    DEMO_PASSWORD,
    "",
    "Most games played first. Running npm run db:seed in the backend folder updates this file.",
    "",
    line(["#", "Username", "Email", "Played", "Want to play", "Reviews", "Followers", "Following", "Favourite genres"]),
    ...rows.map((row, i) => line([i + 1, row.username, row.email, row.played, row.wanted, row.reviews, row.followers, row.following, row.genres])),
    "",
  ].join("\r\n"));
}

async function main() {
  // These accounts share a public password, so they must never reach a hosted database.
  const host = new URL(env.DATABASE_URL).hostname;
  if (env.NODE_ENV === "production" || !["localhost", "127.0.0.1", "[::1]"].includes(host)) {
    throw new Error("Demo data can only be added to a local development database.");
  }

  for (const externalApiId of new Set([...Object.values(GAMES), ...EXTRA_GAME_IDS])) {
    // Viewing a game imports it through the normal catalogue checks.
    if (!await prisma.game.findUnique({ where: { externalApiId }, select: { id: true } })) await getGameDetails(externalApiId);
  }

  const ids: Record<string, string> = {};
  for (const name of [...Object.keys(USERS), ...Object.keys(PLAYERS)]) {
    const email = `${name}@demo.example.com`;
    const { bio, genres } = demoProfile(name);
    if (!await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
      await registerUser({ name: `demo_${name}`, email, password: DEMO_PASSWORD, genres });
    }
    const user = await prisma.user.findUniqueOrThrow({
      where: { email }, select: { id: true, bio: true, profileImage: true, _count: { select: { genres: true } } },
    });
    ids[name] = user.id;
    // Only fill what is empty, so edits made while testing are kept.
    if (!user.bio) await profiles.update(user.id, { bio });
    if (!user._count.genres) await profiles.update(user.id, { genres });
    if (!user.profileImage) await profiles.setAvatar(user.id, demoAvatar(name));
  }

  for (const [name, user] of Object.entries(USERS)) {
    for (const [game, status] of Object.entries(user.library)) {
      await skipExisting(libraryService.addGame(ids[name], { gameId: GAMES[game as GameKey], status }));
    }
    for (const [game, [rating, content, containsSpoilers]] of Object.entries(user.reviews)) {
      await skipExisting(reviews.create(ids[name], { gameId: GAMES[game as GameKey], rating, content, containsSpoilers }));
    }
    for (const followed of user.follows) await skipExisting(follows.add(ids[name], ids[followed]));
  }

  // A review deleted during testing is recreated above, so every lookup here succeeds.
  const reviewId = async (author: string, game: GameKey) => (await prisma.review.findFirstOrThrow({
    where: { userId: ids[author], game: { externalApiId: GAMES[game] } }, select: { id: true },
  })).id;
  for (const [name, author, game] of LIKES) await skipExisting(reviewLikes.add(ids[name], await reviewId(author, game)));
  for (const [name, author, game, content] of COMMENTS) {
    const review = await reviewId(author, game);
    if (!await prisma.comment.findFirst({ where: { userId: ids[name], reviewId: review } })) {
      await comments.create(ids[name], review, content);
    }
  }

  await addPlayers(ids);

  const userId = { in: Object.values(ids) };
  const [library, reviewCount, followCount, likes, commentCount] = await Promise.all([
    prisma.userGame.count({ where: { userId } }), prisma.review.count({ where: { userId } }),
    prisma.follow.count({ where: { followerId: userId } }), prisma.reviewLike.count({ where: { userId } }),
    prisma.comment.count({ where: { userId } }),
  ]);
  console.info(`Demo data ready: ${userId.in.length} users, ${library} library entries, ${reviewCount} reviews, ${followCount} follows, ${likes} likes, ${commentCount} comments.`);
  await writeDetails(userId.in);
  console.info("Every login is listed in DEMO_USERS.txt in the project folder.");
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : "Adding demo data failed.");
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
