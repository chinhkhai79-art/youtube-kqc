import { classifyYouTubeResponse, keyCooldown } from '../dist/youtube-errors.js';

export const parseKeys = value => [...new Set(String(value || '').split(/[\r\n,]+/).map(s => s.trim()).filter(s => /^[A-Za-z0-9_-]{20,128}$/.test(s)))];
export function createPool(keys, { request, now = Date.now, budgetMs = 22000 } = {}) {
  let active = 0;
  const cooldown = new Map();
  const limits = new Map();
  function preferredIndex() {
    for (let offset = 0; offset < keys.length; offset++) {
      const index = (active + offset) % keys.length;
      if ((cooldown.get(index) || 0) <= now()) return index;
    }
    return -1;
  }
  return { preferredIndex, async run(endpoint, params) {
    if (!keys.length) return { code: 'unconfigured' };
    const bucket = endpoint === 'search' ? 'search' : 'read';
    if ((limits.get(bucket) || 0) > now()) return { code: 'quota' };
    const start = active, begin = now();
    for (let offset = 0; offset < keys.length; offset++) {
      const i = (start + offset) % keys.length;
      if (now() - begin >= budgetMs) return { code: 'network' };
      if ((cooldown.get(i) || 0) > now()) continue;
      let result;
      try { result = await request(endpoint, params, keys[i], Math.min(5000, budgetMs - (now() - begin))); }
      catch { return { code: 'network' }; }
      const code = classifyYouTubeResponse(result.data, result.status, endpoint);
      if (code === 'ok') { active = i; cooldown.delete(i); return { code, data: result.data, keyIndex: i }; }
      if (code === 'quota') { limits.set(bucket, now() + 60000); return { code }; }
      const delay = keyCooldown(code);
      if (!delay) return { code };
      cooldown.set(i, now() + delay);
      if (active === i) active = (i + 1) % keys.length;
    }
    return { code: 'no-key' };
  }};
}
