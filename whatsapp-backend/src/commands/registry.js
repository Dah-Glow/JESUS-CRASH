// Shared command registry. Every command module registers itself here.
export const registry = new Map();

export function register(def) {
  if (!def?.pattern || typeof def.run !== "function") return;
  const names = [def.pattern, ...(def.alias || [])];
  for (const name of names) {
    registry.set(String(name).toLowerCase(), { ...def, pattern: def.pattern });
  }
}

export function findCommand(name) {
  return registry.get(String(name || "").toLowerCase()) || null;
}

export function listCommands() {
  const seen = new Set();
  const out = [];
  for (const def of registry.values()) {
    if (seen.has(def.pattern)) continue;
    seen.add(def.pattern);
    out.push({
      name: def.pattern,
      alias: def.alias || [],
      description: def.desc || "",
      category: def.category || "general",
      permission: def.permission || "everyone",
    });
  }
  return out.sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
}