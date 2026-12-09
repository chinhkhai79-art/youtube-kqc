const previousPrefix = ["khung", "phim"].join("");

export function readStored(key) {
  const current = localStorage.getItem(key);
  if (current !== null) return current;
  const previous = localStorage.getItem(key.replace(/^khaiyoutube\./, `${previousPrefix}.`));
  if (previous !== null) {
    try { localStorage.setItem(key, previous); } catch {}
  }
  return previous;
}
