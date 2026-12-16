import { strict as assert } from "assert";
import { test } from "node:test";
import { addonsOf, patchNumber } from "../demoFile";

test("patchNumber reads the header's patch, null when missing or not a number", () => {
  assert.equal(patchNumber("14201"), 14201);
  assert.equal(patchNumber(undefined), null);
  assert.equal(patchNumber(""), null);
  assert.equal(patchNumber("x"), null);
});

test("addonsOf keeps the header's addons as given, null when there is none", () => {
  assert.equal(addonsOf("3070563536"), "3070563536");
  assert.equal(addonsOf(" de_rooftop "), "de_rooftop");
  assert.equal(addonsOf(""), null);
  assert.equal(addonsOf("   "), null);
  assert.equal(addonsOf(undefined), null);
  assert.equal(addonsOf(null), null);
  assert.equal(addonsOf(3070563536), null);
});
