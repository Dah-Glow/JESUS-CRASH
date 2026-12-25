import "dotenv/config";

export const config = {
  port: Number(process.env.PORT || 8080),
  secret: process.env.KNIGHTFLOW_SECRET || process.env.WHATSAPP_BACKEND_SECRET || "",
  dataDir: process.env.SESSION_DIR || "/var/data/sessions",
  backupDir: process.env.BACKUP_DIR || "/var/data/backups",
  backupKey: process.env.BACKUP_KEY || "",
  version: "1.0.0",
  mega: {
    email: process.env.MEGA_EMAIL || "",
    password: process.env.MEGA_PASSWORD || "",
    folder: process.env.MEGA_FOLDER || "/knightflow-backups",
  },
  limits: {
    maxSessionsPerUser: Number(process.env.MAX_SESSIONS_PER_USER || 10),
    qrTtlMs: 60_000,
    pairingTtlMs: 180_000,
  },
};

if (!config.secret) {
  console.warn("[config] KNIGHTFLOW_SECRET is empty — every authenticated request will be rejected.");
}