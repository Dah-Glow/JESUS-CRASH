import { secrets } from "base44:runtime";

// Talks to the external persistent Node.js (Baileys) service.
// The service is the only place a WhatsApp socket can live: Base44 server code is
// request-scoped and cannot hold an always-on connection.
const TIMEOUT_MS = 12000;

export function backendConfig() {
  const url = (secrets.get("WHATSAPP_BACKEND_URL") || "").replace(/\/+$/, "");
  const key = secrets.get("WHATSAPP_BACKEND_KEY") || "";
  return { url, key, configured: Boolean(url && key) };
}

export const BACKEND_CONTRACT = {
  auth: "x-api-key: WHATSAPP_BACKEND_KEY",
  endpoints: [
    { method: "GET", path: "/health", description: "Service health and live session count" },
    { method: "POST", path: "/sessions/pair", body: { user_id: "string", phone_number: "E.164 digits", country_code: "string" }, description: "Start a Baileys socket and return a real pairing code" },
    { method: "GET", path: "/sessions/:sessionRef", description: "Live connection state for one user session" },
    { method: "POST", path: "/sessions/:sessionRef/reconnect", description: "Re-establish the socket" },
    { method: "POST", path: "/sessions/:sessionRef/disconnect", description: "Log out and clear the socket" },
    { method: "DELETE", path: "/sessions/:sessionRef", description: "Cancel a pending pairing" },
  ],
};

async function request(path, { method = "GET", body } = {}) {
  const { url, key, configured } = backendConfig();
  if (!configured) {
    return {
      ok: false,
      code: "NOT_CONFIGURED",
      message: "The WhatsApp backend is not connected yet. Add WHATSAPP_BACKEND_URL and WHATSAPP_BACKEND_KEY in Secrets.",
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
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
    return { ok: true, data: payload };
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

export const backend = {
  health: () => request("/health"),
  requestPairing: (payload) => request("/sessions/pair", { method: "POST", body: payload }),
  status: (sessionRef) => request(`/sessions/${encodeURIComponent(sessionRef)}`),
  reconnect: (sessionRef) => request(`/sessions/${encodeURIComponent(sessionRef)}/reconnect`, { method: "POST" }),
  disconnect: (sessionRef) => request(`/sessions/${encodeURIComponent(sessionRef)}/disconnect`, { method: "POST" }),
  cancel: (sessionRef) => request(`/sessions/${encodeURIComponent(sessionRef)}`, { method: "DELETE" }),
};