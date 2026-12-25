const MAX_LINES = 200;
const lines = [];

export function log(level, message, meta) {
  const entry = { time: new Date().toISOString(), level, message, ...(meta ? { meta } : {}) };
  lines.push(entry);
  if (lines.length > MAX_LINES) lines.shift();
  const suffix = meta ? ` ${JSON.stringify(meta)}` : "";
  const stream = level === "error" ? console.error : level === "warn" ? console.warn : console.log;
  stream(`[${level}] ${message}${suffix}`);
}

export const logger = {
  info: (message, meta) => log("info", message, meta),
  warn: (message, meta) => log("warn", message, meta),
  error: (message, meta) => log("error", message, meta),
  recent: (limit = 200) => lines.slice(-limit),
};