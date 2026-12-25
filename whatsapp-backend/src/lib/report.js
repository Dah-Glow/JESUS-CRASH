import { logger } from "./logger.js";

const DASHBOARD_URL = (process.env.DASHBOARD_URL || "").replace(/\/+$/, "");
const SECRET = process.env.KNIGHTFLOW_SECRET || process.env.WHATSAPP_BACKEND_SECRET || "";

// Reports a command execution or connection event to the dashboard so the user's
// history is real. Fire-and-forget: a reporting failure never breaks a command.
export async function report(payload) {
  if (!DASHBOARD_URL || !SECRET) return;
  try {
    const response = await fetch(`${DASHBOARD_URL}/api/public-routes/backend-report`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-knightflow-secret": SECRET },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      logger.warn("dashboard report rejected", { status: response.status, type: payload.type });
    }
  } catch (error) {
    logger.warn("dashboard report failed", { error: error.message });
  }
}

export function reportExecution({ entry, command, status, latencyMs, output, chatType }) {
  return report({
    type: "execution",
    sessionKey: entry.sessionKey,
    userId: entry.userId,
    sessionName: entry.name,
    command,
    status,
    latencyMs,
    output: String(output || "").slice(0, 400),
    chatType,
  });
}

export function reportConnection({ entry, status, message }) {
  return report({
    type: "connection",
    sessionKey: entry.sessionKey,
    userId: entry.userId,
    sessionName: entry.name,
    status,
    message,
  });
}