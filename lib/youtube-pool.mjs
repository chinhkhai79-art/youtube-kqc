export const parseKeys = value => [...new Set(String(value || '').split(/[\r\n,]+/).map(s => s.trim()).filter(s => /^[A-Za-z0-9_-]{20,128}$/.test(s)))];
export function classify(data, status) {
  if (status >= 200 && status < 300 && Array.isArray(data?.items)) return 'ok';
  const err = data?.error || {};
  const details = [...(Array.isArray(err.errors) ? err.errors : []), ...(Array.isArray(err.details) ? err.details : [])];
  const reasons = details.map(d => d.reason || '').join(' ');
  const evidence = `${reasons} ${err.message || ''}`;
  if (/commentsDisabled/i.test(evidence)) return 'comments-disabled';
  if (/liveChatEnded/i.test(evidence)) return 'chat-ended';
  if (/liveChatDisabled|liveChatNotFound/i.test(evidence)) return 'chat-unavailable';
  // Only explicit credential-level quota/rate errors qualify for failover.
  if (/api[_ -]?key[_ -]?(quota|rate)[_ -]?(exceeded|limit)|keyRateLimitExceeded|keyQuotaExceeded/i.test(reasons)) return 'key-rate';
  if (/quota.?exceeded|daily.?limit|exceeded.*quota|quota.*exceeded/i.test(evidence)) return 'quota';
  if (status === 429 || /rate.?limit|resource_exhausted/i.test(evidence)) return 'rate';
  if (status === 401 || /key.?invalid|api key not valid|invalid api key|key expired|api_key_expired/i.test(evidence)) return 'invalid';
  if (/access.?not.?configured|service_disabled|api has not been used|api.*disabled/i.test(evidence)) return 'disabled';
  if (/api_key_.*blocked|ipRefererBlocked|referer.*blocked|referrer.*blocked|API key.*restrict/i.test(evidence)) return 'restricted';
  if (status === 404 || /videoChartNotFound/i.test(evidence)) return 'unavailable';
  if (status >= 500) return 'network';
  return 'unknown';
}
export const switchable = new Set(['invalid', 'disabled', 'restricted', 'key-rate']);
export function createPool(keys, { request, now = Date.now, budgetMs = 22000 } = {}) {
  let active = 0;
  const cooldown = new Map();
  const limits = new Map();
  return { async run(endpoint, params) {
    if (!keys.length) return { code: 'unconfigured' };
    const bucket = endpoint === 'search' ? 'search' : 'read';
    if ((limits.get(bucket) || 0) > now()) return { code: 'quota' };
    const start = active, begin = now();
    let last = 'no-key';
    for (let offset = 0; offset < keys.length; offset++) {
      const i = (start + offset) % keys.length;
      if (now() - begin >= budgetMs) return { code: 'network' };
      if ((cooldown.get(i) || 0) > now()) continue;
      let result;
      try { result = await request(endpoint, params, keys[i], Math.min(5000, budgetMs - (now() - begin))); }
      catch { return { code: 'network' }; }
      const code = classify(result.data, result.status);
      if (code === 'ok') { active = i; cooldown.delete(i); return { code, data: result.data }; }
      if (code === 'quota') { limits.set(bucket, now() + 60000); return { code }; }
      if (!switchable.has(code)) return { code };
      last = code;
      cooldown.set(i, now() + (code === 'key-rate' ? 30000 : 300000));
      active = (i + 1) % keys.length;
    }
    return { code: last === 'no-key' ? 'no-key' : 'no-key' };
  }};
}
