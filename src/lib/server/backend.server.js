import { secrets } from "base44:runtime";

// Talks to the external persistent Node.js (Baileys) service.
// The service is the only place a WhatsApp socket can live: Base44 server code is
// request-scoped and cannot hold an always-on connection.
//
// Every call here is short on purpose: the backend accepts a connection job and
// answers immediately, so a slow WhatsApp handshake can never make Base44 time out.
const DEFAULT_TIMEOUT_MS = 12000;

export function backendConfig() {
  const url = (secrets.get("WHATSAPP_BACKEND_URL") || "").replace(/\/+$/, "");
  const key = secrets.get("WHATSAPP_BACKEND_KEY") || "";
  return { url, key, configured: Boolean(url && key) };
}

export const BACKEND_CONTRACT = {
  auth: "x-api-key: WHATSAPP_BACKEND_KEY",
  endpoints: [
    { method: "GET", path: "/health", description: "Service health and live session count" },
    {
      method: "POST",
      path: "/sessions/connect",
      body: { user_id: "string", method: "qr | pair", phone_number: "E.164 digits (pair only)", country_code: "string" },
      description: "Accepts a connection job and answers 202 immediately",
    },
    { method: "GET", path: "/sessions/:ref?user_id=", description: "Live job state, QR image and pairing code" },
    { method: "GET", path: "/sessions/:ref/qr?user_id=", description: "Current scannable QR code" },
    { method: "POST", path: "/sessions/:ref/qr/refresh", description: "New socket and a fresh QR code" },
    { method: "POST", path: "/sessions/:ref/reconnect", description: "Re-establish the socket" },
    { method: "POST", path: "/sessions/:ref/disconnect", description: "Log out and clear the socket" },
    { method: "POST", path: "/sessions/:ref/cancel", description: "Cancel an unfinished attempt" },
  ],
};

async function request(path, { method = "GET", body, timeout = DEFAULT_TIMEOUT_MS } = {}) {
  const { url, key, configured } = backendConfig();
  if (!configured) {
    return {
      ok: false,
      code: "NOT_CONFIGURED",
      message: "The WhatsApp backend is not connected yet. Add WHATSAPP_BACKEND_URL and WHATSAPP_BACKEND_KEY in Secrets.",
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(`${url}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        "x-api-key": key,
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      return {
        ok: false,
        code: payload?.error || `HTTP_${response.status}`,
        message: payload?.message || `WhatsApp backend responded with ${response.status}.`,
        status: response.status,
      };
    }
    return { ok: true, status: response.status, data: payload };
  } catch (error) {
    const aborted = error?.name === "AbortError";
    return {
      ok: false,
      code: aborted ? "TIMEOUT" : "UNREACHABLE",
      message: aborted ? "The WhatsApp backend did not answer in time." : "Could not reach the WhatsApp backend.",
    };
  } finally {
    clearTimeout(timer);
  }
}

const q = (value) => encodeURIComponent(String(value || ""));

export const backend = {
  health: () => request("/health", { timeout: 8000 }),
  connect: (payload) => request("/sessions/connect", { method: "POST", body: payload, timeout: 10000 }),
  status: (sessionRef, userId) => request(`/sessions/${q(sessionRef)}?user_id=${q(userId)}`, { timeout: 8000 }),
  qr: (sessionRef, userId) => request(`/sessions/${q(sessionRef)}/qr?user_id=${q(userId)}`, { timeout: 8000 }),
  refreshQr: (sessionRef, userId) =>
    request(`/sessions/${q(sessionRef)}/qr/refresh`, { method: "POST", body: { user_id: userId }, timeout: 10000 }),
  reconnect: (sessionRef, userId) =>
    request(`/sessions/${q(sessionRef)}/reconnect`, { method: "POST", body: { user_id: userId }, timeout: 10000 }),
  disconnect: (sessionRef, userId) =>
    request(`/sessions/${q(sessionRef)}/disconnect`, { method: "POST", body: { user_id: userId }, timeout: 10000 }),
  cancel: (sessionRef, userId) =>
    request(`/sessions/${q(sessionRef)}/cancel`, { method: "POST", body: { user_id: userId }, timeout: 8000 }),
};