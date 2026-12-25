import { logger } from "./logger.js";

// Defaults to the published dashboard so session status reaches the database
// even when nobody has the dashboard open. Override with DASHBOARD_URL.
const DASHBOARD_URL = (process.env.DASHBOARD_URL || "https://knight-link-core.base44.app").replace(/\/+$/, "");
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
      logger.warn("dashboard report rejected", {
        status: response.status,
        type: payload.type,
        sessionKey: payload.sessionKey,
        sessionStatus: payload.status,
      });
      return;
    }
    logger.info("session status reported to dashboard", {
      sessionKey: payload.sessionKey,
      type: payload.type,
      sessionStatus: payload.status,
    });
  } catch (error) {
    logger.warn("dashboard report failed", { error: error.message, sessionKey: payload.sessionKey });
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

export function reportConnection({ entry, status, message, lastError, phoneMasked }) {
  if (!entry?.userId) {
    logger.warn("connection report skipped: session has no user", { sessionKey: entry?.sessionKey });
    return Promise.resolve();
  }
  return report({
    type: "connection",
    sessionKey: entry.sessionKey,
    userId: entry.userId,
    sessionName: entry.name,
    status,
    message,
    lastError: lastError || null,
    phoneMasked: phoneMasked || null,
  });
}