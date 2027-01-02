import "dotenv/config";
import assert from "node:assert/strict";
import { randomInt, randomUUID } from "node:crypto";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import test from "node:test";
import bcrypt from "bcryptjs";
import app from "../src/app.js";
import { env } from "../src/config/env.js";
import { prisma } from "../src/db/prisma.js";

test("social endpoints use cookie identity and protect records in PostgreSQL", async t => {
  const server = app.listen(0, "127.0.0.1");
  const users: string[] = [];
  const games: string[] = [];
  t.after(async () => {
    try {
      await new Promise<void>(resolve => server.close(() => resolve()));
      await prisma.$transaction([
        prisma.user.deleteMany({ where: { id: { in: users } } }),
        prisma.game.deleteMany({ where: { id: { in: games } } }),
      ]);
    } finally {
      await prisma.$disconnect();
    }
  });
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  const tag = randomUUID().slice(0, 8);
  const password = randomUUID() + "Aa1!";
  const passwordHash = await bcrypt.hash(password, 4);

  async function request(method: string, path: string, status: number, cookie?: string, body?: unknown, origin = env.FRONTEND_URL) {
    const response = await fetch(base + path, {
      method, headers: { Origin: origin, "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) },
      body: JSON.stringify(body),
    });
    assert.equal(response.status, status, method + " " + path);
    const payload = await response.json();
    assert.doesNotMatch(JSON.stringify(payload), /passwordHash|"email"/);
    return payload.data;
  }

  async function account(label: string) {
    const username = `social_${tag}_${label}`;
    const email = username + "@example.invalid";
    const { id } = await prisma.user.create({ data: { username, email, passwordHash } });
    users.push(id);
    const response = await fetch(base + "/auth/login", {
      method: "POST", headers: { Origin: env.FRONTEND_URL, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(response.status, 200);
    const cookie = response.headers.get("set-cookie");
    assert.ok(cookie);
    return { id, username, cookie: cookie.split(";")[0] };
  }

  async function review(userId: string, name: string, createdAt: string) {
    const game = await prisma.game.create({ data: { name, externalApiId: randomInt(1500000000, 2100000000) } });
    games.push(game.id);
    return prisma.review.create({ data: {
      userId, gameId: game.id, createdAt: new Date(createdAt), rating: 4.5, spoiler: true, content: "Test review",
    } });
  }

  const a = await account("a");
  const b = await account("b");
  const c = await account("c");
  const target = "/users/" + b.id;
  await request("POST", target + "/follow", 401);
  await request("POST", "/users/" + a.id.toUpperCase() + "/follow", 400, a.cookie);
  await request("POST", "/users/" + randomUUID() + "/follow", 404, a.cookie);
  await request("POST", target + "/follow", 400, a.cookie, { followerId: c.id });
  await request("POST", target + "/follow", 403, a.cookie, undefined, "https://example.invalid");
  await request("POST", target + "/follow", 201, a.cookie);
  await request("POST", target + "/follow", 409, a.cookie);
  await request("DELETE", target + "/follow", 404, c.cookie);
  await request("POST", target + "/follow", 201, c.cookie);
  assert.deepEqual(await request("GET", target + "/follow-counts", 200), { followers: 2, following: 0 });
  assert.deepEqual(await request("GET", target, 200), {
    id: b.id, username: b.username, profileImage: null, followers: 2, following: 0,
    bio: null, favouriteGenres: [], libraryGenres: [],
  });
  await request("GET", "/users/" + randomUUID(), 404);
  const first = await request("GET", target + "/followers?pageSize=1", 200);
  const second = await request("GET", target + "/followers?pageSize=1&page=2", 200);
  assert.deepEqual(new Set([first.items[0].user.id, second.items[0].user.id]), new Set([a.id, c.id]));
  assert.equal(first.pagination.totalPages, 2);
  assert.equal((await request("GET", "/users/" + a.id + "/following", 200)).items[0].user.id, b.id);
  assert.equal((await request("GET", target + "/follow-status", 200, a.cookie)).following, true);

  const older = await review(b.id, "Silver Horizon", "2024-01-01");
  const newer = await review(b.id, "Northern Summit", "2024-02-01");
  await review(b.id, "Untitled Game", "2024-04-01");
  await review(c.id, "Copper Mountain", "2024-03-01");
  const ratings = await request("GET", target + "/reviews?pageSize=1", 200);
  assert.deepEqual(ratings.items.map((entry: { review: { id: string } }) => entry.review.id), [newer.id]);
  assert.equal(ratings.items[0].review.content, "Test review");
  assert.equal(ratings.pagination.hasNextPage, true);
  const olderRatings = await request("GET", target + "/reviews?pageSize=1&page=2", 200);
  assert.deepEqual(olderRatings.items.map((entry: { review: { id: string } }) => entry.review.id), [older.id]);
  assert.equal(olderRatings.pagination.hasNextPage, false);
  await request("GET", "/users/" + randomUUID() + "/reviews", 404);

  // games[2] is "Untitled Game", which the catalogue rules hide.
  const shelf = [[0, "PLAYED"], [1, "WANT_TO_PLAY"], [3, "DROPPED"]] as const;
  await prisma.userGame.createMany({ data: shelf.map(([index, status]) => ({
    userId: b.id, gameId: games[index], status, personalRating: 9, updatedAt: new Date(2024, index, 1),
  })) });
  type PlayerGame = { title: string; status: string };
  const playerGames = async (query: string) => (await request("GET", target + "/games" + query, 200)).items
    .map((item: PlayerGame) => item.title + ":" + item.status);
  assert.deepEqual(await playerGames(""), ["Copper Mountain:DROPPED", "Northern Summit:WANT_TO_PLAY", "Silver Horizon:PLAYED"]);
  assert.deepEqual(await playerGames("?list=played"), ["Copper Mountain:DROPPED", "Silver Horizon:PLAYED"]);
  assert.deepEqual(await playerGames("?list=wishlist"), ["Northern Summit:WANT_TO_PLAY"]);
  assert.doesNotMatch(JSON.stringify(await request("GET", target + "/games", 200)), /personalRating/);
  await request("GET", target + "/games?list=other", 400);
  await request("GET", "/users/" + randomUUID() + "/games", 404);
  await request("GET", "/users/top", 401);
  const top: Array<{ gamesPlayed: number; reviews: number }> = (await request("GET", "/users/top", 200, a.cookie)).items;
  assert.ok(top.length >= 1 && top.length <= 10);
  assert.ok(top.every((player, i) => player.gamesPlayed > 0 && (i === 0 || top[i - 1].gamesPlayed > player.gamesPlayed
    || (top[i - 1].gamesPlayed === player.gamesPlayed && top[i - 1].reviews >= player.reviews))));

  await request("GET", "/users?q=" + tag, 401);
  await request("GET", "/users?q=" + "x".repeat(33), 400, a.cookie);
  const found = await request("GET", "/users?q=SOCIAL_" + tag + "&pageSize=2", 200, a.cookie);
  assert.deepEqual(found.items, [
    { id: a.id, username: a.username, profileImage: null, gamesPlayed: 0, reviews: 0 },
    { id: b.id, username: b.username, profileImage: null, gamesPlayed: 2, reviews: 3 },
  ]);
  assert.equal(found.pagination.totalItems, 3);
  assert.deepEqual((await request("GET", "/users?q=social%25" + tag, 200, a.cookie)).items, []);
  assert.ok((await request("GET", "/users", 200, a.cookie)).items.length >= 3);
  await request("GET", "/feed", 401);
  await request("GET", "/feed?userId=" + c.id, 400, a.cookie);
  const feed = await request("GET", "/feed?pageSize=1", 200, a.cookie);
  assert.deepEqual(feed.items.map((entry: { review: { id: string } }) => entry.review.id), [newer.id]);
  assert.equal(feed.items[0].actor.username, b.username);
  assert.equal(feed.items[0].review.content, undefined);
  assert.equal(feed.pagination.hasNextPage, true);
  const next = await request("GET", "/feed?pageSize=1&page=2", 200, a.cookie);
  assert.deepEqual(next.items.map((entry: { review: { id: string } }) => entry.review.id), [older.id]);
  assert.equal(next.pagination.hasNextPage, false);
  await request("DELETE", target + "/follow", 200, a.cookie);
  assert.equal((await request("GET", target + "/follow-status", 200, a.cookie)).following, false);
  assert.deepEqual((await request("GET", "/feed", 200, a.cookie)).items, []);

  const path = "/reviews/" + newer.id;
  await request("POST", path + "/like", 401);
  await request("POST", "/reviews/" + randomUUID() + "/like", 404, a.cookie);
  await request("POST", path + "/like", 201, a.cookie);
  await request("POST", path + "/like", 409, a.cookie);
  await request("DELETE", path + "/like", 404, c.cookie);
  assert.equal((await request("GET", path + "/likes", 200)).likeCount, 1);
  assert.equal((await request("GET", path + "/like-status", 200, a.cookie)).liked, true);
  assert.equal((await request("GET", path + "/like-status", 200, c.cookie)).liked, false);
  await request("DELETE", path + "/like", 200, a.cookie);
  assert.equal((await request("GET", path + "/likes", 200)).likeCount, 0);

  const commentList = path + "/comments";
  await request("POST", commentList, 401, undefined, { content: "Guest" });
  await request("GET", "/reviews/bad-id/comments", 400);
  for (const body of [{ content: " " }, { content: "x".repeat(2001) }, { content: "Valid", userId: b.id }]) {
    await request("POST", commentList, 400, a.cookie, body);
  }
  const { comment } = await request("POST", commentList, 201, a.cookie, { content: "  First comment  " });
  assert.equal(comment.content, "First comment");
  assert.equal(comment.user.username, a.username);
  const { comment: secondComment } = await request("POST", commentList, 201, c.cookie, { content: "Second comment" });
  const comments = await request("GET", commentList + "?pageSize=1", 200);
  assert.equal(comments.pagination.totalItems, 2);
  assert.equal(comments.items.length, 1);
  const commentPath = "/comments/" + comment.id;
  await request("PATCH", commentPath, 404, c.cookie, { content: "Wrong author" });
  await request("DELETE", commentPath, 404, c.cookie);
  assert.equal((await request("PATCH", commentPath, 200, a.cookie, { content: "Edited" })).comment.content, "Edited");
  await request("DELETE", commentPath, 200, a.cookie);
  assert.equal((await request("GET", commentList, 200)).pagination.totalItems, 1);

  await request("POST", path + "/like", 201, b.cookie);
  await request("POST", commentList, 201, b.cookie, { content: "My own review" });
  const other = await prisma.notification.create({ data: { userId: a.id, type: "SYSTEM" } });
  await request("GET", "/notifications", 401);
  await request("GET", "/notifications/unread-count", 401);
  assert.deepEqual(await request("GET", "/notifications/unread-count", 200, b.cookie), { unreadCount: 5 });
  const page = await request("GET", "/notifications?pageSize=1", 200, b.cookie);
  assert.equal(page.pagination.totalItems, 5);
  assert.equal(page.items.length, 1);
  const inbox = await request("GET", "/notifications", 200, b.cookie);
  type Notice = {
    id: string; type: string; actor: { username: string } | null;
    review: { id: string; gameTitle: string } | null; comment: { id: string } | null;
  };
  const notices: Notice[] = inbox.items;
  const follow = notices.filter(item => item.type === "FOLLOW");
  assert.deepEqual(new Set(follow.map(item => item.actor?.username)), new Set([a.username, c.username]));
  assert.equal(follow.length, 2);
  const likes = notices.filter(item => item.type === "REVIEW_LIKE");
  assert.equal(likes.length, 1);
  assert.equal(likes[0].actor?.username, a.username);
  assert.equal(likes[0].review?.id, newer.id);
  assert.equal(likes[0].review?.gameTitle, "Northern Summit");
  const replies = notices.filter(item => item.type === "COMMENT");
  assert.equal(replies.length, 2);
  assert.equal(replies.find(item => item.actor?.username === a.username)?.comment, null);
  assert.equal(replies.find(item => item.actor?.username === c.username)?.comment?.id, secondComment.id);
  assert.ok(notices.every(item => item.actor?.username !== b.username));

  const legacy = await request("GET", "/notifications", 200, a.cookie);
  assert.equal(legacy.items.length, 1);
  assert.equal(legacy.items[0].actor, null);
  assert.equal(legacy.items[0].review, null);
  assert.equal(legacy.items[0].comment, null);
  await request("PATCH", "/notifications/" + other.id + "/read", 404, b.cookie);
  await request("PATCH", "/notifications/" + follow[0].id + "/read", 200, b.cookie);
  assert.equal((await request("PATCH", "/notifications/read-all", 200, b.cookie)).updatedCount, 4);
  assert.equal((await request("PATCH", "/notifications/read-all", 200, b.cookie)).updatedCount, 0);
  assert.deepEqual(await request("GET", "/notifications/unread-count", 200, b.cookie), { unreadCount: 0 });
  assert.equal((await prisma.notification.findUniqueOrThrow({ where: { id: other.id } })).isRead, false);

  // Delete only disposable records to exercise each SET NULL relationship.
  await prisma.user.delete({ where: { id: c.id } });
  const deletedActor = (await request("GET", "/notifications", 200, b.cookie)).items
    .find((item: Notice) => item.id === follow.find(row => row.actor?.username === c.username)?.id);
  assert.equal(deletedActor.actor, null);
  await prisma.review.delete({ where: { id: newer.id } });
  const deletedReview = (await request("GET", "/notifications", 200, b.cookie)).items
    .find((item: Notice) => item.id === likes[0].id);
  assert.equal(deletedReview.review, null);
  assert.equal(deletedReview.actor.username, a.username);
});
