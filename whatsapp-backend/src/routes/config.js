import express from "express";
import { getMenuConfig, saveMenuConfig } from "../lib/menu-store.js";
import { listCommands } from "../commands/registry.js";

const router = express.Router();

router.get("/", (_req, res) => {
  const { menu, syncedAt } = getMenuConfig();
  res.json({ menu, syncedAt, commands: listCommands() });
});

// The dashboard publishes a menu; connected sessions immediately use this copy.
router.post("/sync", (req, res) => {
  const { menu, commands } = req.body || {};
  if (!menu || typeof menu !== "object") {
    return res.status(400).json({ error: "A menu configuration object is required." });
  }
  const saved = saveMenuConfig({ menu, commands: Array.isArray(commands) ? commands : [] });
  res.json({ ok: true, syncedAt: saved.syncedAt, version: menu.version || null });
});

export default router;