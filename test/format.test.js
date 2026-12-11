// Tests for the small helpers shared by both screens.

import { test } from "node:test";
import assert from "node:assert/strict";
import { formatNo, formatWait, escapeHtml, statusClass } from "../public/shared/format.js";

test("appointment numbers are padded to three digits", () => {
  assert.equal(formatNo(7), "007");
  assert.equal(formatNo(42), "042");
  assert.equal(formatNo(1234), "1234");
});

test("estimated waits read naturally", () => {
  assert.equal(formatWait(0), "Next");
  assert.equal(formatWait(1), "~1 min");
  assert.equal(formatWait(25), "~25 min");
  assert.equal(formatWait(90), "~1 h 30 min");
  assert.equal(formatWait(undefined), "");
});

test("patient names cannot inject HTML", () => {
  assert.equal(escapeHtml(`<img src=x onerror="alert(1)">`), "&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
});

test("status badges get a class per status", () => {
  assert.equal(statusClass("Called"), "badge badge-called");
});
