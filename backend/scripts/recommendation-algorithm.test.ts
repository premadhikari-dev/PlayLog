import assert from "node:assert/strict";
import test from "node:test";
import { jaccardSimilarity } from "../src/algorithms/jaccard-similarity.js";
import { buildPreferredGenres } from "../src/algorithms/preference-builder.js";

test("identical sets score one", () => {
  assert.equal(jaccardSimilarity(new Set(["RPG", "Adventure"]), new Set(["Adventure", "RPG"])), 1);
});
test("disjoint sets score zero", () => {
  assert.equal(jaccardSimilarity(new Set(["RPG"]), new Set(["Sports"])), 0);
});
test("partial overlap counts unique intersection and union and is symmetric", () => {
  const a = new Set(["RPG", "Adventure", "Action", "RPG"]);
  const b = new Set(["RPG", "Adventure", "Strategy"]);
  assert.equal(jaccardSimilarity(a, b), 2 / 4);
  assert.equal(jaccardSimilarity(b, a), 2 / 4);
  assert.equal(jaccardSimilarity(new Set(["RPG"]), a), 1 / 3);
});
test("one or both sets empty score zero", () => {
  const empty = new Set<string>();
  assert.equal(jaccardSimilarity(empty, empty), 0);
  assert.equal(jaccardSimilarity(empty, new Set(["RPG"])), 0);
});
test("preferences deduplicate genres and combine library and review signals", () => {
  assert.deepEqual(buildPreferredGenres([
    { status: "PLAYED", genreIds: ["RPG"] },
    { status: "COMPLETED", genreIds: ["RPG", "Adventure"] },
    { status: "PLAYING", reviewRating: 3, genreIds: ["Action"] },
    { status: "WANT_TO_PLAY", genreIds: ["Sports"] },
    { status: "DROPPED", reviewRating: 5, genreIds: ["Strategy"] },
    { status: "COMPLETED", reviewRating: 2.5, genreIds: ["Fighting"] },
    { reviewRating: 3.5, genreIds: ["Racing"] },
    { reviewRating: 4, genreIds: ["Puzzle"] },
  ]), new Set(["RPG", "Adventure", "Action", "Puzzle"]));
});
