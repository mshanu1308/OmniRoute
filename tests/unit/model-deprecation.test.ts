import test from "node:test";
import assert from "node:assert/strict";

const {
  resolveModelAlias,
  getDeprecationNotice,
  isDeprecated,
  setCustomAliases,
  getCustomAliases,
  addCustomAlias,
  removeCustomAlias,
  getAllAliases,
  getBuiltInAliases,
} = await import("../../open-sse/services/modelDeprecation.ts");

// ─── resolveModelAlias ──────────────────────────────────────────────────────

test("resolveModelAlias: returns original for non-deprecated model", () => {
  assert.equal(resolveModelAlias("claude-opus-4-6"), "claude-opus-4-6");
});

test("resolveModelAlias: resolves deprecated Gemini model", () => {
  // Gemini 2.5 Pro / Flash were deprecated 2026-12-01, so legacy ids skip them.
  assert.equal(resolveModelAlias("gemini-pro"), "gemini-3.8-flash");
  assert.equal(resolveModelAlias("gemini-1.5-pro"), "gemini-3.8-flash");
  assert.equal(resolveModelAlias("gemini-1.5-flash"), "gemini-3.8-flash");
  // Retired 2.0 Flash-Lite (Google shutdown 2026-06-01) + renamed flash-lite preview
  // both forward to the live GA gemini-3.1-flash-lite.
  assert.equal(resolveModelAlias("gemini-2.0-flash-lite"), "gemini-3.1-flash-lite");
  assert.equal(resolveModelAlias("gemini-3.1-flash-lite-preview"), "gemini-3.1-flash-lite");
  // Retired free Gemma (was in the gemini-free pool) forwards to the current
  // gemini-free model instead of erroring with model-not-found.
  assert.equal(resolveModelAlias("gemma-4"), "gemini-3.1-flash-lite");
});

test("resolveModelAlias: resolves deprecated Claude model", () => {
  // #11503: the previous targets (claude-opus-4-20250514 / claude-sonnet-4-20250514)
  // were themselves retired on 2026-06-15. These are the replacements Anthropic publishes.
  assert.equal(resolveModelAlias("claude-3-opus-20240229"), "claude-opus-4-8");
  assert.equal(resolveModelAlias("claude-3-5-sonnet-latest"), "claude-sonnet-4-6");
});

test("resolveModelAlias: forwards retired Claude Sonnet 4.5 to Sonnet 5.5", () => {
  assert.equal(resolveModelAlias("claude-sonnet-4-5-20250929"), "claude-sonnet-5-5");
  assert.equal(resolveModelAlias("claude-sonnet-4-5"), "claude-sonnet-5-5");
  assert.equal(resolveModelAlias("claude-sonnet-4.5"), "claude-sonnet-5-5");
  // The first-party registries no longer list it, so the forward applies there.
  assert.equal(resolveModelAlias("claude-sonnet-4-5-20250929", "claude"), "claude-sonnet-5-5");
  assert.equal(resolveModelAlias("claude-sonnet-4.5", "anthropic"), "claude-sonnet-5-5");
});

test("resolveModelAlias: forwards GPT-5 / o3 (shut down 2026-12-11) to OpenAI's replacements", () => {
  for (const [from, to] of [
    ["gpt-5", "gpt-6.2-sol"],
    ["gpt-5-2025-08-07", "gpt-6.2-sol"],
    ["gpt-5-mini", "gpt-6.1-terra"],
    ["gpt-5-mini-2025-08-07", "gpt-6.1-terra"],
    ["gpt-5-nano", "gpt-6-luna"],
    ["gpt-5-nano-2025-08-07", "gpt-6-luna"],
    ["o3", "gpt-6.2-sol"],
    ["o3-2025-04-16", "gpt-6.2-sol"],
  ]) {
    assert.equal(resolveModelAlias(from, "openai"), to, from);
  }
  // -pro replacements need reasoning.mode "pro"; they are rejected, not rewritten.
  assert.equal(resolveModelAlias("o3-pro", "openai"), "o3-pro");
  assert.equal(resolveModelAlias("gpt-5-pro", "openai"), "gpt-5-pro");
});

test("resolveModelAlias: does not silently reroute retired OpenAI models", () => {
  assert.equal(resolveModelAlias("gpt-4-turbo-preview"), "gpt-4-turbo-preview");
  assert.equal(resolveModelAlias("gpt-3.5-turbo-0125"), "gpt-3.5-turbo-0125");
});

test("resolveModelAlias: handles null/empty", () => {
  assert.equal(resolveModelAlias(""), "");
  assert.equal(resolveModelAlias(null), null);
  assert.equal(resolveModelAlias(undefined), undefined);
});

// ─── getDeprecationNotice ───────────────────────────────────────────────────

test("getDeprecationNotice: returns message for deprecated model", () => {
  const notice = getDeprecationNotice("gemini-pro");
  assert.ok(notice);
  assert.ok(notice.includes("deprecated"));
  assert.ok(notice.includes("gemini-3.8-flash"));
});

test("getDeprecationNotice: returns null for non-deprecated model", () => {
  assert.equal(getDeprecationNotice("claude-opus-4-6"), null);
});

test("getDeprecationNotice: returns null for empty/null", () => {
  assert.equal(getDeprecationNotice(""), null);
  assert.equal(getDeprecationNotice(null), null);
});

// ─── isDeprecated ───────────────────────────────────────────────────────────

test("isDeprecated: true for deprecated model", () => {
  assert.equal(isDeprecated("gemini-pro"), true);
});

test("isDeprecated: false for current model", () => {
  assert.equal(isDeprecated("claude-opus-4-6"), false);
});

// ─── Custom Aliases ─────────────────────────────────────────────────────────

test("custom aliases override built-in", () => {
  setCustomAliases({ "gemini-pro": "gemini-3.1-pro" });
  assert.equal(resolveModelAlias("gemini-pro"), "gemini-3.1-pro"); // custom wins
  setCustomAliases({}); // reset
});

test("addCustomAlias and removeCustomAlias", () => {
  addCustomAlias("my-old-model", "my-new-model");
  assert.equal(resolveModelAlias("my-old-model"), "my-new-model");

  const removed = removeCustomAlias("my-old-model");
  assert.equal(removed, true);
  assert.equal(resolveModelAlias("my-old-model"), "my-old-model");
});

test("removeCustomAlias: returns false for non-existent", () => {
  assert.equal(removeCustomAlias("nonexistent"), false);
});

test("getAllAliases: includes both built-in and custom", () => {
  addCustomAlias("test-from", "test-to");
  const all = getAllAliases();
  assert.ok(all["gemini-pro"]); // built-in
  assert.equal(all["test-from"], "test-to"); // custom
  removeCustomAlias("test-from"); // cleanup
});

test("getBuiltInAliases: returns built-in aliases", () => {
  const builtIn = getBuiltInAliases();
  assert.ok(builtIn["gemini-pro"]);
  assert.ok(builtIn["claude-3-opus-20240229"]);
});
