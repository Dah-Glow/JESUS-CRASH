import test from "node:test";
import assert from "node:assert/strict";
import { EXTRA_COMMANDS } from "../src/commands/extras.js";

test("the expanded command batch contains exactly 32 real handlers", () => {
  assert.equal(EXTRA_COMMANDS.length, 32);
  for (const command of EXTRA_COMMANDS) assert.equal(typeof command.run, "function", command.pattern);
});

test("all extra command names are unique and include requested automations", () => {
  const names = EXTRA_COMMANDS.map((command) => command.pattern);
  assert.equal(new Set(names).size, names.length);
  assert.ok(names.includes("autoreact"));
  assert.ok(names.includes("anticall"));
  assert.ok(names.includes("react"));
  assert.ok(names.includes("unreact"));
});

test("privileged automation controls are restricted to staff", () => {
  const byName = new Map(EXTRA_COMMANDS.map((command) => [command.pattern, command]));
  assert.equal(byName.get("autoreact").permission, "staff");
  assert.equal(byName.get("anticall").permission, "staff");
});
