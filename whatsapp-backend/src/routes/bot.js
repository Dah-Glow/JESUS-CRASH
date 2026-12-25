import express from "express";
import { sessions } from "../store.js";
import { applyDashboardPatch, publicState } from "../lib/bot-state.js";
import { listCommands } from "../commands/registry.js";

// Automation, moderation and access settings for one session. The dashboard
// reads and writes exactly the state the command engine uses.
const router = express.Router();

router.get("/:key", (req, res) => {
  const entry = sessions.get(req.params.key);
  if (!entry) return res.status(404).json({ error: "Session not found" });
  res.json({ sessionKey: entry.sessionKey, state: publicState(entry.sessionKey) });
});

router.post("/:key", (req, res) => {
  const entry = sessions.get(req.params.key);
  if (!entry) return res.status(404).json({ error: "Session not found" });
  res.json({ ok: true, state: applyDashboardPatch(entry.sessionKey, req.body || {}) });
});

// Every command the backend really implements — the dashboard lists this, not a
// hand-written copy that drifts.
router.get("/", (_req, res) => {
  res.json({ commands: listCommands() });
});

export default router;