import assert from "node:assert/strict";
import test from "node:test";
import { followingScore, genreNovelty, noveltyScore, socialScore, trust } from "../src/algorithms/following-score.js";
import { buildTasteProfile, interactionWeight } from "../src/algorithms/preference-builder.js";
import { cosineSimilarity, gameVector, inverseDocumentFrequency } from "../src/algorithms/tf-idf.js";
import { TAG_GENRES } from "../src/config/tag-genres.config.js";

const close = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`);
const idf = inverseDocumentFrequency(100, new Map([["Action", 80], ["RPG", 30], ["Stealth", 5], ["Sports", 10]]));

test("rare genres weigh more than common ones", () => {
  close(idf.get("Action")!, Math.log(101 / 81) + 1);
  assert.ok(idf.get("Stealth")! > idf.get("RPG")! && idf.get("RPG")! > idf.get("Action")!);
});
test("game vectors have length one and ignore repeated genres", () => {
  const vector = gameVector(["Action", "RPG", "RPG"], idf);
  assert.equal(vector.size, 2);
  close(Math.hypot(...vector.values()), 1);
  assert.equal(gameVector([], idf).size, 0);
});
test("cosine similarity covers identical, unrelated, opposite and empty vectors", () => {
  const a = gameVector(["Action", "Stealth"], idf);
  const b = gameVector(["Action", "RPG"], idf);
  close(cosineSimilarity(a, a), 1);
  close(cosineSimilarity(a, b), cosineSimilarity(b, a));
  assert.equal(cosineSimilarity(a, gameVector(["Sports"], idf)), 0);
  close(cosineSimilarity(a, new Map([...a].map(([id, weight]) => [id, -weight]))), -1);
  assert.equal(cosineSimilarity(a, new Map()), 0);
});
test("followed players count by similar taste, agreement and number", () => {
  close(trust(1), 1);
  close(trust(-1), 0);
  const fan = { trust: 0.8, weight: 1 };
  close(socialScore([fan]), 0.8 / 1.8);
  assert.ok(socialScore([fan, fan]) > socialScore([fan]));
  assert.ok(socialScore([fan, { trust: 0.8, weight: -0.8 }]) < socialScore([fan]));
  assert.ok(socialScore([{ trust: 0.9, weight: 1 }]) > socialScore([{ trust: 0.3, weight: 1 }]));
  assert.equal(socialScore([]), 0);
});
test("novelty falls as a genre is played more, and decides the group", () => {
  const vector = gameVector(["Action", "Stealth"], idf);
  close(noveltyScore(vector, genreNovelty(new Map())), 1);
  close(noveltyScore(vector, genreNovelty(new Map([["Action", 3], ["Stealth", 3]]))), 0.5);
  const some = noveltyScore(vector, genreNovelty(new Map([["Action", 3]])));
  assert.ok(some > 0.5 && some < 1);
  // The same balance of genres gives the same answer for light and heavy players.
  close(genreNovelty(new Map([["Action", 1], ["RPG", 3]]))("RPG"), genreNovelty(new Map([["Action", 20], ["RPG", 60]]))("RPG"));
  assert.deepEqual(followingScore({ social: 0.5, match: 0.4, bestMatch: 0.4, novelty: 0.9 }), { kind: "FAMILIAR", score: 0.7 });
  assert.equal(followingScore({ social: 0.5, match: 0.1, bestMatch: 0.4, novelty: 0.8 }).kind, "NEW");
  assert.equal(followingScore({ social: 0.5, match: 0, bestMatch: 0, novelty: 1 }).kind, "NEW");
});
test("ratings override status except for dropped games", () => {
  assert.equal(interactionWeight({ status: "COMPLETED", reviewRating: 5 }), 1);
  assert.equal(interactionWeight({ status: "COMPLETED", reviewRating: 2.5 }), 0);
  assert.equal(interactionWeight({ reviewRating: 0.5 }), -0.8);
  assert.equal(interactionWeight({ status: "DROPPED", reviewRating: 5 }), -0.5);
  assert.equal(interactionWeight({ status: "WANT_TO_PLAY" }), 0);
  assert.equal(interactionWeight({ status: "WANT_TO_PLAY", reviewRating: 5 }), 1);
  assert.equal(interactionWeight({}), 0);
});
test("the profile adds liked games and subtracts disliked ones", () => {
  const profile = buildTasteProfile([
    { genreIds: ["RPG", "Action"], reviewRating: 5 },
    { genreIds: ["Sports", "Action"], status: "DROPPED" },
    { genreIds: ["Stealth"], status: "WANT_TO_PLAY" },
  ], idf);
  assert.ok(profile.get("RPG")! > 0 && profile.get("Sports")! < 0);
  assert.equal(profile.has("Stealth"), false);
  const score = (...genres: string[]) => cosineSimilarity(profile, gameVector(genres, idf));
  assert.ok(score("RPG") > score("RPG", "Sports") && score("RPG", "Sports") > score("Sports"));
});
test("tags map to genres, and store features are ignored", () => {
  assert.deepEqual(TAG_GENRES.get("survival-horror"), ["Horror", "Survival"]);
  assert.deepEqual(TAG_GENRES.get("fps"), ["First-Person Shooter"]);
  for (const slug of ["steam-achievements", "singleplayer", "nudity", "gore"]) assert.equal(TAG_GENRES.has(slug), false);
});
