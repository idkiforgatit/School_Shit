import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { parseEnv } from "node:util";
import { localKeys } from "./voice.mjs";

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "campus-voice-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, ".env");
}

test("fresh installs generate distinct local credentials", (t) => {
  const a = localKeys(fixture(t));
  const b = localKeys(fixture(t));
  assert.ok(a.key !== b.key && a.secret !== b.secret && a.secret.length === 64);
});

test("preserves other variables and reuses keys without appending duplicates", (t) => {
  const path = fixture(t);
  writeFileSync(path, "EXISTING=keep");
  const first = localKeys(path);
  const source = readFileSync(path, "utf8");
  const env = parseEnv(source);
  assert.equal(env.EXISTING, "keep");
  assert.equal(env.LIVEKIT_URL, "ws://127.0.0.1:7880");
  assert.ok(first.key === env.LIVEKIT_API_KEY && first.secret === env.LIVEKIT_API_SECRET);
  assert.ok(localKeys(path).secret === first.secret);
  assert.ok(readFileSync(path, "utf8") === source);
});

test("never overwrites partial or remote settings", (t) => {
  const path = fixture(t);
  for (const source of ["LIVEKIT_URL=wss://example.org", "LIVEKIT_API_SECRET="]) {
    writeFileSync(path, source);
    assert.throws(() => localKeys(path), /Existing LiveKit settings/);
    assert.ok(readFileSync(path, "utf8") === source);
  }
});
