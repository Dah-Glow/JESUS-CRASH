// A tiny per-worker cache for the admin and catalogue loaders. Every page
// navigation used to re-read the same entities, which is what pushed the
// entity API into its per-caller rate limit. Reads are cached for a few
// seconds and every write clears the cache, so the UI is never stale after an
// action the user just took.
const store = new Map();
const DEFAULT_TTL_MS = 20_000;

export async function cached(key, loader, ttlMs = DEFAULT_TTL_MS) {
  const hit = store.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value;

  const value = await loader();
  store.set(key, { at: Date.now(), value });
  return value;
}

export function clearCache() {
  store.clear();
}