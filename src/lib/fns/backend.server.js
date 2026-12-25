import { secrets } from "base44:runtime";

// Reads the persistent WhatsApp backend (Render) connection settings from secrets.
export function backendConfig() {
  const rawUrl = secrets.get("WHATSAPP_BACKEND_URL");
  const secret = secrets.get("WHATSAPP_BACKEND_SECRET");
  const url = rawUrl ? String(rawUrl).replace(/\/+$/, "") : null;
  return { url, secret: secret || null, configured: Boolean(url && secret) };
}

// Fast reads (status, health) get a short budget; operations that make the
// backend open a Baileys socket or that hit a Render cold start get more.
const DEFAULT_TIMEOUT_MS = 20000;
export const SLOW_TIMEOUT_MS = 60000;

function isTimeout(error) {
  return error?.name === "TimeoutError" || /aborted due to timeout|timed out/i.test(error?.message || "");
}

// Server-to-server call. The shared secret never reaches the browser.
export async function backendFetch(path, { method = "GET", body, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const { url, secret, configured } = backendConfig();
  if (!configured) {
    return {
      ok: false,
      configured: false,
      status: 0,
      data: { error: "WhatsApp backend is not connected yet. Add the backend URL and shared secret in Settings." },
    };
  }
  const startedAt = Date.now();
  try {
    const res = await fetch(`${url}${path}`, {
      method,
      headers: { "content-type": "application/json", "x-knightflow-secret": secret },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, configured: true, status: res.status, data, latency: Date.now() - startedAt };
  } catch (error) {
    const timedOut = isTimeout(error);
    return {
      ok: false,
      configured: true,
      status: 0,
      timedOut,
      latency: Date.now() - startedAt,
      data: {
        error: timedOut
          ? "The WhatsApp backend took too long to answer. It is probably starting up — wait about 30 seconds and try again."
          : error?.message || "The WhatsApp backend did not respond.",
      },
    };
  }
}

export function maskPhone(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return "";
  const tail = digits.slice(-4);
  return `+${"•".repeat(Math.max(3, digits.length - 4))}${tail}`;
}