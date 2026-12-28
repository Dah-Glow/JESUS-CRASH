import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { rename, rm } from "node:fs/promises";
import path from "node:path";
import {
  migrateAuthState,
  useMultiFileAuthState,
  useSqliteAuthState,
} from "@whiskeysockets/baileys";
import { logger } from "./logger.js";

export async function closeAuthStore(entry) {
  await entry.authSavePromise?.catch(() => {});
  const close = entry.authStoreClose;
  entry.authStoreClose = null;
  if (typeof close !== "function") return;
  try {
    await close();
  } catch (error) {
    logger.error("SQLite authentication store close failed", {
      sessionKey: entry.sessionKey,
      error: String(error?.message || error).slice(0, 200),
    });
    throw error;
  }
}

export async function openSessionAuthState(entry, sessionDirPath) {
  const dbPath = path.join(sessionDirPath, "auth.sqlite");
  const legacyCredsPath = path.join(sessionDirPath, "creds.json");
  const hasSqlite = existsSync(dbPath);
  const hasLegacyCredentials = existsSync(legacyCredsPath);

  if (hasSqlite) {
    const current = await useSqliteAuthState({ dbPath });
    if (current.state.creds?.registered || !hasLegacyCredentials) {
      logger.info("SQLite WhatsApp auth state opened", {
        sessionKey: entry.sessionKey,
        store: "sqlite",
        migrated: false,
        registered: Boolean(current.state.creds?.registered),
      });
      return current;
    }
    // A previous interrupted migration may have left an empty database. Never
    // merge it blindly with a live legacy account; migrate into a fresh temp DB.
    await current.close();
  }

  if (hasLegacyCredentials) {
    const legacy = await useMultiFileAuthState(sessionDirPath);
    if (legacy.state.creds?.registered) {
      const temporaryDbPath = path.join(sessionDirPath, `auth.migrating-${randomUUID()}.sqlite`);
      let temporary;
      try {
        temporary = await useSqliteAuthState({ dbPath: temporaryDbPath });
        const migrated = await migrateAuthState({
          from: legacy.state,
          to: temporary.state,
          skipExisting: false,
        });
        if (!migrated.verified) {
          throw new Error(`Legacy auth migration verification failed: ${migrated.warnings?.length || 0} warning(s).`);
        }
        await temporary.saveCreds();
        const registered = Boolean(temporary.state.creds?.registered);
        if (!registered) {
          throw new Error("Migrated auth store did not retain the registered WhatsApp identity.");
        }
        await temporary.close();
        temporary = null;

        if (hasSqlite) {
          const backupPath = path.join(sessionDirPath, `auth.pre-migration-${Date.now()}.sqlite`);
          await rename(dbPath, backupPath);
        }
        await rename(temporaryDbPath, dbPath);
        logger.info("legacy WhatsApp auth state migrated and verified", {
          sessionKey: entry.sessionKey,
          store: "sqlite",
          registered: true,
          counts: migrated.counts || null,
          legacyFilesPreserved: true,
        });
        return await useSqliteAuthState({ dbPath });
      } catch (error) {
        if (temporary) {
          try {
            await temporary.close();
          } catch {
            // Keep the original migration error; source credentials are untouched.
          }
        }
        await rm(temporaryDbPath, { force: true }).catch(() => {});
        await rm(`${temporaryDbPath}-wal`, { force: true }).catch(() => {});
        await rm(`${temporaryDbPath}-shm`, { force: true }).catch(() => {});
        logger.error("legacy WhatsApp auth migration failed; source session preserved", {
          sessionKey: entry.sessionKey,
          error: String(error?.message || error).slice(0, 240),
          legacyFilesPreserved: true,
        });
        throw error;
      }
    }
  }

  const fresh = await useSqliteAuthState({ dbPath });
  logger.info("new SQLite WhatsApp auth state opened", {
    sessionKey: entry.sessionKey,
    store: "sqlite",
    registered: Boolean(fresh.state.creds?.registered),
  });
  return fresh;
}

// Opens (or reopens) the Baileys socket for an entry. Credentials are reused —
// the session directory is never wiped here.

