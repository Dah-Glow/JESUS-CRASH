import test from "node:test";
import assert from "node:assert/strict";
import { MAX_AUTO_RECONNECT_ATTEMPTS, reconnectDelayMs, serializeSessionOperation } from "../src/lib/session-lifecycle.js";

test("serializes concurrent socket lifecycle operations for one session", async () => {
  const entry = {};
  const order = [];
  let releaseFirst;
  const firstGate = new Promise((resolve) => { releaseFirst = resolve; });

  const first = serializeSessionOperation(entry, async () => {
    order.push("first-start");
    await firstGate;
    order.push("first-end");
  });
  const second = serializeSessionOperation(entry, async () => {
    order.push("second-start");
    order.push("second-end");
  });

  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(order, ["first-start"]);
  releaseFirst();
  await Promise.all([first, second]);
  assert.deepEqual(order, ["first-start", "first-end", "second-start", "second-end"]);
});

test("a failed lifecycle operation does not block later reconnect work", async () => {
  const entry = {};
  const first = serializeSessionOperation(entry, async () => {
    throw new Error("simulated close failure");
  });
  const second = serializeSessionOperation(entry, async () => "reconnected");

  await assert.rejects(first, /simulated close failure/);
  assert.equal(await second, "reconnected");
});

test("different sessions do not block one another", async () => {
  const firstEntry = {};
  const secondEntry = {};
  let releaseFirst;
  const gate = new Promise((resolve) => { releaseFirst = resolve; });
  const first = serializeSessionOperation(firstEntry, () => gate);
  const second = serializeSessionOperation(secondEntry, async () => "independent");

  assert.equal(await second, "independent");
  releaseFirst("done");
  assert.equal(await first, "done");
});

test("transient reconnect policy is exponential and capped", () => {
  assert.equal(MAX_AUTO_RECONNECT_ATTEMPTS, 8);
  assert.equal(reconnectDelayMs(1, 408), 1_500);
  assert.equal(reconnectDelayMs(2, 408), 3_000);
  assert.equal(reconnectDelayMs(3, 408), 6_000);
  assert.equal(reconnectDelayMs(8, 408), 30_000);
  assert.equal(reconnectDelayMs(1, 515), 400);
  assert.equal(reconnectDelayMs(99, 408), 30_000);
});
