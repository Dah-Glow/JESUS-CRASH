import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { useMultiFileAuthState } from "@whiskeysockets/baileys";
import { openSessionAuthState } from "../src/lib/auth-state.js";

test("migrates legacy multi-file credentials and message-secret records into SQLite", async () => {
  const sessionDir = await fs.mkdtemp(path.join(os.tmpdir(), "jesus-crash-legacy-auth-"));
  let sqlite;
  try {
    const legacy = await useMultiFileAuthState(sessionDir);
    legacy.state.creds.registered = true;
    const messageSecret = Buffer.alloc(32, 42);
    await legacy.state.keys.set({
      "message-secret": { "known-message-id": messageSecret },
    });
    await legacy.saveCreds();

    sqlite = await openSessionAuthState({ sessionKey: "test-session" }, sessionDir);
    assert.equal(sqlite.state.creds.registered, true);
    assert.equal(await exists(path.join(sessionDir, "auth.sqlite")), true);
    assert.equal(await exists(path.join(sessionDir, "creds.json")), true);

    const secrets = await sqlite.state.keys.get("message-secret", ["known-message-id"]);
    assert.deepEqual(Buffer.from(secrets["known-message-id"]), messageSecret);
    await sqlite.close();
    sqlite = null;

    const restored = await openSessionAuthState({ sessionKey: "test-session" }, sessionDir);
    assert.equal(restored.state.creds.registered, true);
    const restoredSecrets = await restored.state.keys.get("message-secret", ["known-message-id"]);
    assert.deepEqual(Buffer.from(restoredSecrets["known-message-id"]), messageSecret);
    await restored.close();
  } finally {
    if (sqlite) await sqlite.close();
    await fs.rm(sessionDir, { recursive: true, force: true });
  }
});

test("creates an isolated, initially unregistered SQLite auth store for a new session", async () => {
  const sessionDir = await fs.mkdtemp(path.join(os.tmpdir(), "jesus-crash-new-auth-"));
  try {
    const auth = await openSessionAuthState({ sessionKey: "new-session" }, sessionDir);
    assert.equal(auth.state.creds.registered, false);
    await auth.close();
    assert.equal(await exists(path.join(sessionDir, "auth.sqlite")), true);
  } finally {
    await fs.rm(sessionDir, { recursive: true, force: true });
  }
});

async function exists(file) {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}
