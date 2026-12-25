import express from "express";
import {
  checkForUpdates,
  getOverview,
  installUpdate,
  rejectUpdate,
  rollbackUpdate,
  saveSettings,
} from "../lib/update-manager.js";

// GitHub command update manager. Every route is behind the shared secret that
// guards /api, and nothing here executes downloaded code without approval.
const router = express.Router();

router.get("/", (_req, res) => {
  res.json(getOverview());
});

router.post("/check", async (_req, res) => {
  const result = await checkForUpdates({ trigger: "dashboard" });
  if (!result.ok) return res.status(502).json(result);
  res.json({ ...result, overview: getOverview() });
});

router.post("/settings", (req, res) => {
  try {
    res.json({ ok: true, settings: saveSettings(req.body || {}), overview: getOverview() });
  } catch (error) {
    res.status(400).json({ ok: false, error: error.message });
  }
});

router.post("/install/:file", async (req, res) => {
  if (req.body?.approve !== true) {
    return res.status(400).json({ ok: false, error: "Explicit approval is required to install a command." });
  }
  const result = await installUpdate(req.params.file);
  if (!result.ok) return res.status(400).json(result);
  res.json({ ...result, overview: getOverview() });
});

router.post("/reject/:file", (req, res) => {
  const result = rejectUpdate(req.params.file);
  if (!result.ok) return res.status(400).json(result);
  res.json({ ...result, overview: getOverview() });
});

router.post("/rollback/:file", (req, res) => {
  const result = rollbackUpdate(req.params.file);
  if (!result.ok) return res.status(400).json(result);
  res.json({ ...result, overview: getOverview() });
});

export default router;