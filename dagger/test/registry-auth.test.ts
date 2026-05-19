import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const moduleSource = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");

test("publish functions attach explicit registry auth", () => {
  assert.match(moduleSource, /registryUsername: string/);
  assert.match(moduleSource, /registryPassword: Secret/);
  assert.match(moduleSource, /\.withRegistryAuth\(registry, registryUsername, registryPassword\)/);
});

test("toolchain publish can run without re-publishing the mirrored base", () => {
  assert.match(moduleSource, /async publishAgentDialogToolchainImage\(/);
});

test("toolchain build bypasses code-interpreter startup entrypoint", () => {
  assert.match(moduleSource, /\.withEntrypoint\(\[\]\)\n\s+\.withExec\(\[\n\s+"npm",/);
});
