import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createReadStream, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
const { gently } = await import("./gently.ts" as string);

test("files arrive whole, at a steady pace, and the rest doesn't wait for them", { timeout: 10_000 }, async () => {
  const file = join(tmpdir(), `recess-gently-${process.pid}`);
  const bytes = randomBytes(1_500_000);
  writeFileSync(file, bytes);
  const server = createServer((request, response) => {
    gently(request, response);
    if (request.url === "/other") response.end("hi");
    else createReadStream(file).pipe(response);
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const start = performance.now();
  const gone = new AbortController();
  void fetch(`${at}/models/c.glb`, { signal: gone.signal }).then((r) => r.arrayBuffer()).catch(() => {});
  const files = Promise.all(["/models/a.glb", "/textures/b.webp"].map(async (url) => Buffer.from(await (await fetch(at + url)).arrayBuffer())));
  setTimeout(() => gone.abort(), 60); // somebody closes the page: the others go on
  assert.equal(await (await fetch(`${at}/other`)).text(), "hi");
  const other = performance.now() - start;
  for (const got of await files) assert.ok(got.equals(bytes));
  const took = performance.now() - start;
  assert.ok(took > 600 && other < took / 2, `${other} of ${took} ms`);
  server.closeAllConnections();
  server.close();
  rmSync(file);
});
