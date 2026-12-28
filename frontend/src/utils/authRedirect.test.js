import assert from "node:assert/strict";
import test from "node:test";
import { getPostLoginRedirect } from "./authRedirect.js";

test("login without a requested page uses the role landing route", () => {
  assert.equal(getPostLoginRedirect(undefined), "/");
  assert.equal(getPostLoginRedirect("/"), "/");
});

test("analytics routes opened before login return users to their role landing", () => {
  assert.equal(getPostLoginRedirect("/analytics"), "/");
  assert.equal(getPostLoginRedirect("/analytics/"), "/");
  assert.equal(getPostLoginRedirect("/reports"), "/");
});

test("other protected destinations retain their existing post-login redirect", () => {
  assert.equal(getPostLoginRedirect("/pos/checkout"), "/pos/checkout");
  assert.equal(getPostLoginRedirect("/inventory"), "/inventory");
});
