import assert from "node:assert/strict";
// @ts-expect-error newer than its types here
import { registerHooks } from "node:module";
import { test } from "node:test";

// The app leaves out the ".ts" that Node needs, and says "@" for its folder
type Next = (name: string, context: unknown) => unknown;
registerHooks({ resolve: (name: string, context: { parentURL?: string }, next: Next) => next(name.startsWith("@/") ? new URL(`../../../${name.slice(2)}.ts`, import.meta.url).href : /^\.\/[\w/-]+$/.test(name) && !context.parentURL?.includes("node_modules") ? `${name}.ts` : name, context) });
const { readFile } = await import("./teacher");

/** A zip with nothing packed in it. */
function zip(files: Record<string, string>) {
  const [body, list]: Buffer[][] = [[], []];
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const [n, data] = [Buffer.from(name), Buffer.from(text)];
    const [first, entry] = [Buffer.alloc(30), Buffer.alloc(46)];
    first.write("PK\x03\x04", "latin1");
    first.writeUInt16LE(n.length, 26);
    entry.write("PK\x01\x02", "latin1");
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt16LE(n.length, 28);
    entry.writeUInt32LE(at, 42);
    body.push(first, n, data);
    list.push(entry, n);
    at += 30 + n.length + data.length;
  }
  const end = Buffer.alloc(22);
  end.write("PK\x05\x06", "latin1");
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...body, ...list, end]);
}
const said = (text: string) => `<a:p><a:r><a:t>${text}</a:t></a:r></a:p>`;
const read = async (files: Record<string, string>) => ((await readFile(new Blob([zip(files)]))) as { text?: string } | undefined)?.text;

test("a presentation is read with what the speaker says, in order, without the names of animations", async () => {
  assert.equal(await read({
    "ppt/slides/slide10.xml": said("Last"),
    "ppt/slides/slide2.xml": `${said("Whales &amp; ships")}<p:attrName>style.visibility</p:attrName>`,
    "ppt/slides/_rels/slide2.xml.rels": `<Relationship Target="../notesSlides/notesSlide1.xml"/>`,
    "ppt/notesSlides/notesSlide1.xml": said("They come up to breathe."),
    "ppt/notesSlides/notesSlide9.xml": said("Of no slide"),
  }), "Slide 2: Whales & ships\nSaid with slide 2: They come up to breathe.\n\nSlide 10: Last");
  assert.equal(await read({ "ppt/slides/slide1.xml": "<p:pic/>" }), undefined); // only pictures
  assert.equal(await read({
    "xl/sharedStrings.xml": '<si><t>dog</t></si><si><r><t xml:space="preserve">כל</t></r><r><t>ב &amp; co</t></r></si>',
    "xl/worksheets/sheet1.xml": '<row r="1"><c r="A1" t="s"><v>1</v></c><c r="B1" s="2"/><c r="C1" t="s"><v>0</v></c></row><row r="2"><c r="A2"><v>1948</v></c></row>',
  }), "כלב & co | dog\n1948");
  assert.deepEqual(await readFile(new Blob([Buffer.from("\ufeffשלום", "utf16le")])), { type: "text", text: "שלום" });
  const picture = await readFile(new File(["\x89PNG"].map((s) => Buffer.from(s, "latin1")), "Dana's homework.gif"));
  assert.deepEqual(picture?.type === "image" && [picture.file.name, picture.file.type], ["material.png", "image/png"]);
});

test("a sheet with thousands of empty rows, or one that was made to be slow, is read at once", async () => {
  const rows = '<row r="3" spans="1:4" ht="15.75" x14ac:dyDescent="0.25"/>'.repeat(20_000);
  const start = performance.now();
  assert.equal(await read({ "xl/sharedStrings.xml": "<si/><si><t>dog</t></si>", "xl/worksheets/sheet1.xml": `<sheetData>${rows}<row r="1"><c r="A1" t="s"><v>1</v></c></row>${rows}</sheetData>` }), "dog");
  for (const [name, part] of [["xl/worksheets/sheet1", "<row"], ["xl/worksheets/sheet1", "<row><c "], ["xl/sharedStrings", "<si>"], ["word/document", "<t "]]) await read({ [`${name}.xml`]: part.repeat(100_000) });
  assert.ok(performance.now() - start < 1500, `${performance.now() - start} ms`); // it was minutes
  assert.equal(await read({ "word/document.xml": `<w:t>${"a".repeat(21e6)}</w:t>` }), undefined); // also when nothing is packed
  // The same piece again and again: with 65,535 of them everybody would wait for minutes
  const once = zip({ "word/document.xml": `<w:t>${"a".repeat(2000)}</w:t>` });
  const at = once.length - 22;
  const [body, entry, end] = [once.subarray(0, once.readUInt32LE(at + 16)), once.subarray(once.readUInt32LE(at + 16), at), Buffer.from(once.subarray(at))];
  end.writeUInt16LE(2, 10);
  assert.equal(await readFile(new Blob([body, entry, entry, end])), undefined);
});

test("a Word document is read without its codes", async () => {
  assert.equal(await read({ "word/document.xml": `<w:p><w:r><w:instrText>HYPERLINK x</w:instrText><w:t xml:space="preserve">Na </w:t><w:t>+ Cl</w:t></w:r></w:p><w:p><w:t>Salt</w:t></w:p>` }), "Na + Cl\nSalt");
});
