import test from "node:test";
import assert from "node:assert/strict";

const { getModelFamily } = await import("../../open-sse/services/modelFamilyFallback.ts");

// Claude Sonnet 4.5 (retired 2026-11-30) and Sonnet 4 (retired 2026-06-15) return 404
// on Anthropic's API, so a family fallback that lands on them only burns a retry.
const RETIRED = ["claude-sonnet-4-5-20250929", "claude-sonnet-4-20250514"];

test("Claude Sonnet family fallbacks never target a retired Sonnet", () => {
  for (const model of ["claude-sonnet-5-5", "claude-sonnet-5", "claude-sonnet-4-6"]) {
    const family = getModelFamily(model, "claude");
    assert.ok(family.length > 1, `${model} should still have fallbacks`);
    for (const retired of RETIRED) {
      assert.ok(!family.includes(retired), `${model} chain must not include ${retired}`);
    }
  }
});
