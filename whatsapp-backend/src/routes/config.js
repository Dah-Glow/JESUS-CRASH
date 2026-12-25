import express from "express";
import { getMenuConfig, saveMenuConfig } from "../lib/menu-store.js";
import { publicMega, saveMegaSettings } from "../lib/settings.js";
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

// Mega backup account, editable from the admin dashboard. The password is
// write-only: it is stored on disk and never echoed back.
router.get("/mega", (_req, res) => {
  res.json(publicMega());
});

router.post("/mega", (req, res) => {
  try {
    res.json({ ok: true, mega: saveMegaSettings(req.body || {}) });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

export default router;