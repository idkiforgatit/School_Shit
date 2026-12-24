import assert from "node:assert/strict";
// @ts-expect-error newer than its types here
import { registerHooks } from "node:module";
import { test } from "node:test";
// The app leaves out the ".ts" that Node needs
registerHooks({ resolve: (name: string, context: unknown, next: (name: string, context: unknown) => unknown) => next(/^\.\.?\/[\w/-]+$/.test(name) ? `${name}.ts` : name, context) });
const { ELEMENTS } = await import("./table");

test("every element has its own place in the table", () => {
  assert.equal(ELEMENTS.length, 118);
  assert.equal(new Set(ELEMENTS.map((e) => e.symbol)).size, 118);
  assert.equal(new Set(ELEMENTS.map((e) => `${e.row} ${e.column}`)).size, 118);
  const spots = { H: [1, 1], He: [1, 18], Be: [2, 2], B: [2, 13], Al: [3, 13], Sc: [4, 3], Fe: [4, 8], Kr: [4, 18], I: [5, 17], Ba: [6, 2], La: [9, 3], Lu: [9, 17], Hf: [6, 4], Au: [6, 11], Ra: [7, 2], U: [10, 6], Rf: [7, 4], Og: [7, 18] };
  for (const [symbol, spot] of Object.entries(spots)) {
    const found = ELEMENTS.find((e) => e.symbol === symbol);
    assert.deepEqual([found?.row, found?.column], spot, symbol);
  }
  const names = { 0: ["Hydrogen", "מימן"], 25: ["Iron", "ברזל"], 78: ["Gold", "זהב"], 91: ["Uranium", "אורניום"], 117: ["Oganesson", "אוגאנסון"] };
  for (const [i, both] of Object.entries(names)) assert.deepEqual([ELEMENTS[Number(i)].name, ELEMENTS[Number(i)].hebrew], both);
});
