// Safe, namespaced localStorage. Falls back to memory when storage is blocked.
const PREFIX = "sidequest:";
const memory = new Map();

export function read(key, fallback = null) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw === null ? (memory.get(key) ?? fallback) : JSON.parse(raw);
  } catch {
    return memory.get(key) ?? fallback;
  }
}

export function write(key, value) {
  memory.set(key, value);
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch { /* private mode or full: memory copy still works for this visit */ }
}

export function remove(key) {
  memory.delete(key);
  try {
    localStorage.removeItem(PREFIX + key);
  } catch { /* nothing to remove */ }
}

// Each game gets its own stats and prefs records, so games never collide.
export const getStats = (gameId) => read(`stats:${gameId}`, {}) ?? {};

export function updateStats(gameId, change) {
  const stats = { ...getStats(gameId) };
  change(stats);
  write(`stats:${gameId}`, stats);
  return stats;
}

export const getPref = (gameId, name, fallback) => (read(`prefs:${gameId}`, {}) ?? {})[name] ?? fallback;

export function setPref(gameId, name, value) {
  write(`prefs:${gameId}`, { ...read(`prefs:${gameId}`, {}), [name]: value });
}
