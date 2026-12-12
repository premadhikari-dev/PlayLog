import assert from "node:assert/strict";
import test from "node:test";
import { commentBody, emptyBody, socialPageSchema, userParams } from "../src/validation/social.schemas.js";

test("comments trim text and reject blank, oversized, NUL, and ownership fields", () => {
  assert.deepEqual(commentBody.parse({ content: "  Hello  " }), { content: "Hello" });
  for (const input of [{ content: " " }, { content: "x".repeat(2001) }, { content: "a\0b" },
    { content: "ok", userId: "spoofed" }, { content: 123 }]) {
    assert.equal(commentBody.safeParse(input).success, false);
  }
  assert.equal(emptyBody.safeParse({ userId: "spoofed" }).success, false);
});

test("pagination defaults and bounds and UUID case normalization", () => {
  assert.deepEqual(socialPageSchema.parse({}), { page: 1, pageSize: 20 });
  for (const query of [{ page: "0" }, { pageSize: "101" }, { page: ["1", "2"] }, { userId: "spoofed" }]) {
    assert.equal(socialPageSchema.safeParse(query).success, false);
  }
  const id = "67F6CB4D-2F2F-4AE7-B5FA-28E454885BAE";
  assert.equal(userParams.parse({ userId: id }).userId, id.toLowerCase());
});
