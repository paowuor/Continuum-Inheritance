import { Router } from "express";
import { getEngineStatus } from "../lib/continuumEngine";

const router = Router();

// GET /api/engine/status
router.get("/engine/status", (_req, res) => {
  res.json(getEngineStatus());
});

// POST /api/engine/scan — manually trigger an immediate scan
router.post("/engine/scan", async (req, res) => {
  try {
    // Import dynamically to avoid circular dependency issues at module load
    const { runScanNow } = await import("../lib/continuumEngine");
    const result = await runScanNow();
    res.json(result);
  } catch (err) {
    req.log.error({ err }, "Manual engine scan failed");
    res.status(500).json({ error: "Scan failed" });
  }
});

export default router;
