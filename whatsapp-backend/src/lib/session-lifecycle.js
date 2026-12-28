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
