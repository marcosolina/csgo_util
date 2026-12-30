// The signature server-helper takes our calls by: the same text and key must give what ServiceSignature.java expects
import assert from "node:assert/strict";
import { test } from "node:test";
import { HEADER, signedNow } from "../src/serviceSignature.ts";

test("the signature is the one the services make (ServiceSignatureTest.java has the same)", () => {
  assert.deepEqual(signedNow("home-key-for-the-tests-0123456789abcdef", 1_800_000_000_999), { [HEADER]: "1800000000.bc74621991f55963804645ad72c7599bb69c0b76e447c9c74e25ef9dfa2b774e" });
});

test("each key signs, and without one nothing is sent", () => {
  assert.equal(signedNow("a-key, another-key ,", 0)[HEADER]?.split(".").length, 3);
  assert.deepEqual(signedNow("", 0), {});
  assert.deepEqual(signedNow(" , ", 0), {});
});
