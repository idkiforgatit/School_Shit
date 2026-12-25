// Every text that goes through `t`, `tx` or `later` has Hebrew, with the same gaps; and no Hebrew is left over.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
// @ts-expect-error newer than its types here
import { registerHooks } from "node:module";
import ts from "typescript";
// The app leaves out the ".ts" that Node needs
registerHooks({ resolve: (name: string, context: unknown, next: (name: string, context: unknown) => unknown) => next(/^\.\/[\w/-]+$/.test(name) ? `${name}.ts` : name, context) });
const { HE: he, speak, t, tx } = await import("./say");

const used = new Map<string, string>();
const here = import.meta.dirname;
for (const file of ["../../app/error.tsx", "../../app/page.tsx", ...(readdirSync(here, { recursive: true }) as string[])].filter((f) => /\.tsx?$/.test(f) && !/\.test\.|^he[\\/]/.test(f))) {
  const source = ts.createSourceFile(file, readFileSync(`${here}/${file}`, "utf8"), ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const add = (node: ts.Node) => {
    if (ts.isStringLiteralLike(node)) used.set(node.text, file);
    else if (ts.isTemplateExpression(node)) used.set(node.head.text + node.templateSpans.map((s, i) => `{${i}}${s.literal.text}`).join(""), file);
    else if (ts.isConditionalExpression(node)) [node.whenTrue, node.whenFalse].forEach(add);
    else if (ts.isParenthesizedExpression(node)) add(node.expression);
  };
  const look = (node: ts.Node) => {
    if (ts.isCallExpression(node) && /^(t|tx|later)$/.test(node.expression.getText()) && node.arguments[0]) add(node.arguments[0]);
    if (ts.isTaggedTemplateExpression(node) && node.tag.getText() === "t") add(node.template);
    ts.forEachChild(node, look);
  };
  look(source);
}

const gaps = (text: string) => [...text.matchAll(/\{\d\}/g)].map(String).sort().join();
const missing = [...used].filter(([key]) => !(key in he)).map(([key, file]) => `${file}: ${key}`);
if (process.env.LIST) console.log(missing.join("\n"));
assert.deepEqual(missing, [], `${missing.length} without Hebrew`);
assert.deepEqual(Object.keys(he).filter((key) => !used.has(key)), [], "Hebrew that nothing uses");
assert.deepEqual(Object.entries(he).filter(([key, text]) => gaps(key) !== gaps(text)).map(([key]) => key), [], "other gaps than the English");

assert.equal(t`${"Dana"} wants to race`, "Dana wants to race");
speak("he");
assert.notEqual(t("Come in"), "Come in");
assert.match(t`${"Dana"} left`, /^\u200fDana [א-ת]/); // a line that starts with a name still goes from right to left
assert.match(t`Waiting for ${"Dana"}`, /[א-ת]־Dana$/);
assert.deepEqual(tx("no such text {0}!", 7), ["no such text ", 7, "!"]);
assert.equal(t`${"{0}"} no such text`, "{0} no such text"); // a name can't fill a gap
console.log(`ok, ${used.size} texts`);
