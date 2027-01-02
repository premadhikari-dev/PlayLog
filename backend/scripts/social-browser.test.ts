import assert from "node:assert/strict";
import { randomInt, randomUUID } from "node:crypto";
import { once } from "node:events";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import bcrypt from "bcryptjs";
import { chromium, type Page } from "playwright-core";
import { demoAvatar } from "../prisma/demo-profiles.js";
import app from "../src/app.js";
import { env } from "../src/config/env.js";
import { prisma } from "../src/db/prisma.js";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const link = (page: Page, name: string) => page.getByRole("link", { name, exact: true });
const bell = (page: Page, count: number) => link(page, "Notifications, " + count + " unread");

test("social walkthrough with two players and a guest", async t => {
  assert.ok(["localhost", "127.0.0.1"].includes(new URL(env.DATABASE_URL).hostname));
  assert.equal(env.FRONTEND_URL, "http://localhost:3000");
  const server = app.listen(5000, "127.0.0.1");
  t.after(() => { server.close(); });
  await once(server, "listening");
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome" });
  t.after(() => browser.close());
  const users: string[] = [];
  const games: string[] = [];
  t.after(async () => {
    try {
      await prisma.$transaction([
        prisma.user.deleteMany({ where: { id: { in: users } } }),
        prisma.game.deleteMany({ where: { id: { in: games } } }),
      ]);
    } finally { await prisma.$disconnect(); }
  });
  const tag = randomUUID().slice(0, 8);
  const password = randomUUID() + "Aa1!";
  const passwordHash = await bcrypt.hash(password, 4);
  const game = { id: randomInt(1500000000, 2100000000), name: "Moon Ridge " + tag };
  games.push((await prisma.game.create({ data: { name: game.name, externalApiId: game.id } })).id);
  const gamePath = "/games/" + game.id;
  const errors: string[] = [];

  async function session(width: number) {
    const page = await browser.newPage({ baseURL: env.FRONTEND_URL, viewport: { width, height: 844 } });
    page.setDefaultTimeout(8000);
    page.on("pageerror", error => errors.push(error.message));
    // Only replace external catalogue data. All social and auth requests reach Express.
    await page.route(/^http:\/\/localhost:5000\/api\/(games|genres)([/?]|$)/, async route => {
      const detail = new URL(route.request().url()).pathname === "/api" + gamePath;
      if (detail) await delay(450); // The review anchor mounts after the catalogue request.
      return route.fulfill({ json: { success: true, data: detail ? game : {
        results: [], count: 0, page: 1, pageSize: 20, hasNextPage: false, totalIsExact: true,
      } } });
    });
    return page;
  }

  async function login(page: Page, label: string) {
    const username = "qa_" + tag + label;
    const email = username + "@example.invalid";
    const { id } = await prisma.user.create({ data: { username, email, passwordHash } });
    users.push(id);
    await page.goto("/login");
    await page.getByLabel("Email address").fill(email);
    await page.locator('input[type="password"]').fill(password);
    await button(page, "Sign in").click();
    await bell(page, 0).waitFor();
    return username;
  }

  const a = await session(1280);
  const b = await session(390);
  const guest = await session(375);
  const author = await login(b, "b");
  const follower = await login(a, "a");
  await b.goto(gamePath);
  await b.getByLabel("Your rating").selectOption("4.5");
  await button(b, "Publish rating").click();
  await b.locator(".community-review").getByText(author).click();
  await link(b, "My account").waitFor();
  assert.equal(await button(b, "Follow").count(), 0);
  const profile = b.url();
  t.diagnostic("Published rating and verified own profile on mobile");

  await link(a, "Players").click();
  await a.getByLabel("Username").fill(author.toUpperCase());
  await button(a, "Search players").click();
  await a.locator("main").getByRole("link", { name: follower }).waitFor({ state: "detached" });
  await a.locator("main").getByRole("link", { name: author }).click();
  await a.locator("article").filter({ hasText: game.name }).getByText("4.5 / 5").waitFor();
  await button(a, "Wants to play").click();
  await a.getByText("Nothing on the list yet.").waitFor();
  await button(a, "Played").click();
  await a.getByText("No games played yet.").waitFor();
  await button(a, "Follow").click();
  await button(a, "Unfollow").waitFor();
  await button(a, "1 follower").click();
  await a.locator("main").getByRole("link", { name: follower }).waitFor();
  await link(a, "Feed").click();
  await link(a, game.name).click();
  await a.waitForURL("**/games/" + game.id + "#reviews");
  await a.waitForFunction(() => {
    const top = document.querySelector("#ratings-title")?.getBoundingClientRect().top;
    return top !== undefined && top >= 0 && top < 200;
  });
  await button(a, "Like · 0").click();
  await button(a, "Liked · 1").waitFor();
  await button(a, "Comments · 0").click();
  await a.getByLabel("Add a comment").fill("Worth trying");
  await button(a, "Post comment").click();
  await button(a, "Edit").click();
  await a.getByLabel("Edit comment").fill("Worth playing twice");
  await a.locator(".thread").getByRole("button", { name: "Save changes" }).click();
  await a.getByText("Worth playing twice", { exact: true }).waitFor();
  await a.reload();
  await button(a, "Comments · 1").click();
  await a.getByText("Worth playing twice", { exact: true }).waitFor();
  t.diagnostic("Follow, feed, like and edited comment persisted");

  await b.reload();
  await bell(b, 3).click();
  for (const text of ["followed you", "liked your review", "commented on your review"])
    await b.locator("article").filter({ hasText: text }).waitFor();
  await button(b, "Mark as read").first().click();
  await bell(b, 2).waitFor();
  await button(b, "Mark all as read").click();
  await bell(b, 0).waitFor();
  await b.reload();
  await b.locator("article").first().waitFor();
  assert.equal(await button(b, "Mark as read").count(), 0);
  await button(b, "Open navigation").click();
  await link(b, "Feed").click();
  await b.getByText(/No activity yet/).waitFor();
  await b.goto(gamePath);
  await button(b, "Comments · 1").click();
  await b.getByText("Worth playing twice", { exact: true }).waitFor();
  assert.equal(await b.locator(".thread button").filter({ hasText: /Edit|Delete/ }).count(), 0);
  t.diagnostic("Mobile inbox, read controls, menu and comment ownership passed");

  await guest.goto("/register");
  await guest.getByLabel("Username").fill("qa_" + tag + "c");
  await guest.getByLabel("Email address").fill("qa_" + tag + "c@example.invalid");
  await guest.getByLabel("Password", { exact: true }).fill(password);
  await guest.getByLabel("Confirm password").fill(password);
  for (const genre of ["Action", "Anime", "Arcade", "Card"]) await guest.getByLabel(genre, { exact: true }).check();
  await guest.locator("form button[type=submit]").click();
  await guest.getByText("Choose at least 5 genres.").waitFor();
  await guest.getByLabel("Comedy", { exact: true }).check();
  await guest.locator("form button[type=submit]").click();
  await guest.waitForURL("**/login?registered=1");
  const registered = await prisma.user.findUniqueOrThrow({
    where: { email: "qa_" + tag + "c@example.invalid" }, select: { id: true, _count: { select: { genres: true } } },
  });
  users.push(registered.id);
  assert.equal(registered._count.genres, 5);

  await guest.goto(profile);
  await link(guest, "Log in to follow").waitFor();
  await guest.goto(gamePath);
  await button(guest, "Comments · 1").click();
  await guest.getByText("Worth playing twice").waitFor();
  await link(guest, "Log in to comment").waitFor();
  for (const route of ["/notifications", "/feed", "/users"]) {
    await guest.goto(route);
    await guest.waitForURL("**/login");
  }
  a.once("dialog", dialog => dialog.accept());
  await button(a, "Delete").click();
  await a.getByText("No comments yet.").waitFor();
  await button(a, "Liked · 1").click();
  await button(a, "Like · 0").waitFor();
  await link(a, author).click();
  await button(a, "Unfollow").click();
  await button(a, "Follow").waitFor();
  await button(a, "0 followers").waitFor();
  await a.goto("/feed");
  await a.getByText(/No activity yet/).waitFor();
  await a.goto("/account");
  await a.getByLabel("About me").fill("Testing my profile");
  for (const genre of ["Action", "Anime", "Arcade", "Card", "Open World"]) await a.getByLabel(genre, { exact: true }).check();
  await button(a, "Save profile").click();
  await a.getByText("Profile saved.").waitFor();
  await a.getByLabel("Choose a picture").setInputFiles({ name: "me.png", mimeType: "image/png", buffer: demoAvatar(tag) });
  await a.getByText("Picture updated.").waitFor();
  await link(a, "View public profile").click();
  await a.getByText("Testing my profile").waitFor();
  await a.getByText("#OpenWorld", { exact: true }).waitFor();
  await a.waitForFunction(() => (document.querySelector("main .profile-avatar img") as HTMLImageElement | null)?.naturalWidth === 256);
  await link(a, "Recommendations").click();
  await button(a, "Loved by Players You Follow").click();
  await link(a, "Find players").waitFor();
  t.diagnostic("Registration genres, profile editing, picture and recommendation tabs passed");
  assert.deepEqual(errors, []);
});
