// Configuration + the client this service uses to talk back to the Base44 app.
// Copy .env.example to .env and fill these in.
function required(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`[config] Missing required environment variable: ${name}`);
    process.exit(1);
  }
  return value;
}

export const config = {
  port: Number(process.env.PORT || 8080),
  host: "0.0.0.0",
  // The published Base44 app URL, e.g. https://your-app.base44.app
  base44Url: required("BASE44_APP_URL").replace(/\/+$/, ""),
  // Must match WHATSAPP_BACKEND_KEY in the Base44 app's Secrets.
  apiKey: required("WHATSAPP_BACKEND_KEY"),
  sessionsDir: process.env.SESSIONS_DIR || "./sessions",
  pairingTtlMinutes: Number(process.env.PAIRING_TTL_MINUTES || 20),
  // WhatsApp rotates its QR payload every ~20s; the dashboard counts down to
  // this and offers a refresh.
  qrTtlSeconds: Number(process.env.QR_TTL_SECONDS || 45),
};

// The app owns the database; this service never touches it directly.
// Both directions use the same shared backend key.
async function call(payload) {
  const response = await fetch(`${config.base44Url}/api/public-routes/whatsapp/sync`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": config.apiKey },
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Base44 responded ${response.status}`);
  return data;
}

const cache = new Map();
const CACHE_MS = 30_000;

export const base44 = {
  async config(userId) {
    const hit = cache.get(userId);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
    const value = await call({ action: "config", user_id: userId });
    cache.set(userId, { at: Date.now(), value });
    return value;
  },

  invalidate(userId) {
    cache.delete(userId);
  },

  async execution(payload) {
    return call({ action: "execution", ...payload }).catch((error) => {
      console.error("[base44] execution log failed:", error.message);
      return null;
    });
  },

  async event(payload) {
    return call({ action: "event", ...payload }).catch((error) => {
      console.error("[base44] event log failed:", error.message);
      return null;
    });
  },
};