import test from "node:test";
import assert from "node:assert/strict";

await import("../src/commands/index.js");
const { findCommand, listCommands } = await import("../src/commands/registry.js");

test("legacy migration names are registered and visible in the menu catalogue", () => {
  for (const name of [
    "openai", "deepseek", "metaai", "play", "song", "repo", "technologia",
    "tourl", "fancy", "gjid", "tagadmins", "mute", "open", "block", "unblock",
    "broadcast", "setbotname", "setownername", "setprefix", "antidelete",
  ]) {
    assert.ok(findCommand(name), `missing migrated command: ${name}`);
  }

  const names = new Set(listCommands().map((command) => command.name));
  assert.ok(names.has("play"));
  assert.ok(names.has("song"));
  assert.ok(names.has("repo"));
});

test("legacy aliases resolve to canonical migrated commands", () => {
  assert.equal(findCommand("chatgpt")?.pattern, "openai");
  assert.equal(findCommand("ginfo")?.pattern, "groupinfo");
  assert.equal(findCommand("vv3full")?.pattern, "vv2");
  assert.equal(findCommand("opengpt")?.pattern, "openai");
  assert.equal(findCommand("mp3")?.pattern, "play");
  assert.equal(findCommand("video")?.pattern, "song");
});

test("migrated privileged commands use owner or sudo permissions", () => {
  assert.equal(findCommand("block")?.permission, "owner");
  assert.equal(findCommand("broadcast")?.permission, "owner");
  assert.equal(findCommand("mute")?.permission, "sudo");
  assert.equal(findCommand("antidelete")?.permission, "sudo");
});
