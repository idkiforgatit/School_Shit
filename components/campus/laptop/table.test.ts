import assert from "node:assert/strict";
import { test } from "node:test";
// @ts-expect-error Node needs the .ts extension, which tsconfig doesn't allow in imports
import { type Element, ELEMENTS } from "./table.ts";

test("every element has its own place in the table", () => {
  assert.equal(ELEMENTS.length, 118);
  assert.equal(new Set(ELEMENTS.map((e: Element) => e.symbol)).size, 118);
  assert.equal(new Set(ELEMENTS.map((e: Element) => `${e.row} ${e.column}`)).size, 118);
  const spots = { H: [1, 1], He: [1, 18], Be: [2, 2], B: [2, 13], Al: [3, 13], Sc: [4, 3], Fe: [4, 8], Kr: [4, 18], I: [5, 17], Ba: [6, 2], La: [9, 3], Lu: [9, 17], Hf: [6, 4], Au: [6, 11], Ra: [7, 2], U: [10, 6], Rf: [7, 4], Og: [7, 18] };
  for (const [symbol, spot] of Object.entries(spots)) {
    const found = ELEMENTS.find((e: Element) => e.symbol === symbol);
    assert.deepEqual([found?.row, found?.column], spot, symbol);
  }
  assert.equal(ELEMENTS[25].name, "Iron");
  assert.equal(ELEMENTS[78].name, "Gold");
  assert.equal(ELEMENTS[91].name, "Uranium");
});
