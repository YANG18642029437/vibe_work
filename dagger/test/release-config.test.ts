import assert from "node:assert/strict";
import test from "node:test";

import {
  imageRef,
  parseServices,
  repositoryForService,
  shouldRelease,
  shortShaTag,
  type ReleaseService,
} from "../src/release-config.ts";

test("parseServices defaults to all release services", () => {
  assert.deepEqual(parseServices(undefined), [
    "control-plane",
    "web",
    "agent-dialog",
  ] satisfies ReleaseService[]);
});

test("parseServices accepts one service", () => {
  assert.deepEqual(parseServices("agent-dialog"), ["agent-dialog"]);
});

test("parseServices accepts comma-separated services and removes duplicates", () => {
  assert.deepEqual(parseServices("web,agent-dialog,web"), [
    "web",
    "agent-dialog",
  ]);
});

test("parseServices rejects unknown services", () => {
  assert.throws(
    () => parseServices("worker"),
    /Unknown service "worker". Allowed values: control-plane, web, agent-dialog, all/,
  );
});

test("shortShaTag uses the local-k8s prefix", () => {
  assert.equal(shortShaTag("54dd74e9b13a"), "local-k8s-54dd74e");
});

test("imageRef joins registry namespace repository and tag", () => {
  assert.equal(
    imageRef("registry.example.com", "team", "agent-dialog", "local-k8s-54dd74e"),
    "registry.example.com/team/agent-dialog:local-k8s-54dd74e",
  );
});

test("repositoryForService maps release service names", () => {
  assert.equal(repositoryForService("control-plane"), "control-plane");
  assert.equal(repositoryForService("web"), "web");
  assert.equal(repositoryForService("agent-dialog"), "agent-dialog");
});

test("shouldRelease matches selected services", () => {
  assert.equal(shouldRelease("agent-dialog", ["agent-dialog"]), true);
  assert.equal(shouldRelease("web", ["agent-dialog"]), false);
  assert.equal(shouldRelease("control-plane", ["control-plane", "web"]), true);
});
