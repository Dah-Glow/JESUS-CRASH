import fs from "node:fs";
import path from "node:path";
import { config } from "../config.js";
import { ensureDir } from "../store.js";
import { logger } from "./logger.js";

// The dashboard publishes the menu; this module holds the latest synced copy.
const state = {
  menu: null,
  commands: [],
  syncedAt: null,
};

const cacheFile = () => path.join(ensureDir(config.dataDir), "menu-config.json");

export function loadMenuConfig() {
  try {
    if (fs.existsSync(cacheFile())) {
      const raw = JSON.parse(fs.readFileSync(cacheFile(), "utf8"));
      state.menu = raw.menu || null;
      state.commands = raw.commands || [];
      state.syncedAt = raw.syncedAt || null;
      logger.info("menu config restored from disk", { version: state.menu?.version });
    }
  } catch (error) {
    logger.warn("menu config restore failed", { error: error.message });
  }
}

export function saveMenuConfig({ menu, commands }) {
  state.menu = menu || null;
  state.commands = Array.isArray(commands) ? commands : [];
  state.syncedAt = new Date().toISOString();
  try {
    fs.writeFileSync(cacheFile(), JSON.stringify({ menu: state.menu, commands: state.commands, syncedAt: state.syncedAt }, null, 2));
  } catch (error) {
    logger.warn("menu config persist failed", { error: error.message });
  }
  logger.info("menu config synced", { version: menu?.version, commands: state.commands.length });
  return getMenuConfig();
}

export function getMenuConfig() {
  return {
    menu: state.menu || {
      botName: "JESUS-CRASH-V2 Bot",
      ownerName: "Owner",
      prefix: ".",
      footer: "🔋 Powered by JESUS-CRASH-V2",
      imageUrl: "",
      hiddenCommands: [],
      descriptions: {},
    },
    commands: state.commands,
    syncedAt: state.syncedAt,
  };
}

export function getPrefix() {
  return state.menu?.prefix || ".";
}