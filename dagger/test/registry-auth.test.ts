import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const moduleSource = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");

test("publish functions attach explicit registry auth", () => {
  assert.match(moduleSource, /registryUsername: string/);
  assert.match(moduleSource, /registryPassword: Secret/);
  assert.match(moduleSource, /\.withRegistryAuth\(registry, registryUsername, registryPassword\)/);
});
