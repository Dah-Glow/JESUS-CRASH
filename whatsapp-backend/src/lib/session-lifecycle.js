// Serialize connect/close work for one in-memory session entry. Baileys auth
// state is file-backed, so racing socket creations against the same directory
// can cause two clients to mutate the same Signal credentials concurrently.
const sessionQueues = new WeakMap();

export function serializeSessionOperation(entry, operation) {
  if (!entry || (typeof entry !== "object" && typeof entry !== "function")) {
    throw new TypeError("A session entry is required.");
  }
  if (typeof operation !== "function") {
    throw new TypeError("A session operation callback is required.");
  }

  const previous = sessionQueues.get(entry) || Promise.resolve();
  const current = previous.catch(() => {}).then(operation);
  const tail = current.catch(() => {});
  sessionQueues.set(entry, tail);

  return current.finally(() => {
    if (sessionQueues.get(entry) === tail) sessionQueues.delete(entry);
  });
}

export const MAX_AUTO_RECONNECT_ATTEMPTS = 8;

export function reconnectDelayMs(attempt, statusCode) {
  if (statusCode === 515) return 400;
  const safeAttempt = Math.max(1, Math.min(Number(attempt) || 1, MAX_AUTO_RECONNECT_ATTEMPTS));
  return Math.min(30_000, 1_500 * 2 ** (safeAttempt - 1));
}
