import assert from "node:assert/strict";
import test from "node:test";
import { moonOffsetPercent } from "../app/visualization.ts";

test("moon trajectory scales from one lunar diameter left to right", () => {
  assert.equal(moonOffsetPercent(0), -100);
  assert.equal(moonOffsetPercent(0.25), -50);
  assert.equal(moonOffsetPercent(0.5), 0);
  assert.equal(moonOffsetPercent(0.75), 50);
  assert.equal(moonOffsetPercent(1), 100);
});

test("moon trajectory clamps progress outside the eclipse", () => {
  assert.equal(moonOffsetPercent(-1), -100);
  assert.equal(moonOffsetPercent(2), 100);
});
