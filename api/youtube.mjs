import { parseKeys, createPool } from '../lib/youtube-pool.mjs';
const keys = parseKeys(process.env.YOUTUBE_API_KEYS);
const pool = createPool(keys, { request: async (endpoint, params, key, timeout) => {
  const url = new URL(`https://www.googleapis.com/youtube/v3/${endpoint}`);
  url.search = params.toString();
  const r = await fetch(url, { headers: { 'X-Goog-Api-Key': key }, signal: AbortSignal.timeout(Math.max(1, timeout)), redirect: 'error' });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}});
const allow = {
  search: 'part type videoEmbeddable relevanceLanguage q videoDuration order publishedAfter eventType videoCategoryId regionCode maxResults pageToken channelId',
  videos: 'part chart regionCode maxResults pageToken videoCategoryId id',
  channels: 'part id maxResults',
  commentThreads: 'part videoId order maxResults textFormat pageToken',
  comments: 'part parentId maxResults textFormat pageToken',
  playlistItems: 'part playlistId maxResults pageToken',
  'liveChat/messages': 'part liveChatId maxResults profileImageSize hl pageToken'
};
const nativeOrigins = new Set(['https://app.khaiyoutube.android', 'https://app.khaiyoutube.ios']);
const keyHeader = 'X-Khai-YouTube-Key';
function keyLabel(index) {
  const key = keys[index];
  return key ? `${index + 1}/${keys.length} ${key.slice(0, 5)}....${key.slice(-4)}` : null;
}
const statusFor = { quota:429, rate:429, 'key-rate':429, 'no-key':503, unconfigured:503, network:502, unavailable:404, 'comments-disabled':403, 'chat-ended':403, 'chat-unavailable':403, unknown:400 };
const hits = new Map();
function limited(ip) {
  const now = Date.now(), period = Math.floor(now / 60000);
  if (hits.size > 5000) { for (const [k,v] of hits) if (v.period !== period) hits.delete(k); }
  if (hits.size > 10000 && !hits.has(ip)) return true;
  const record = hits.get(ip); const n = record?.period === period ? record.n + 1 : 1;
  hits.set(ip,{period,n}); return n > 60;
}
export default async function handler(req,res) {
  const origin = req.headers.origin;
  res.setHeader('Vary','Origin');
  if (nativeOrigins.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin',origin);
    res.setHeader('Access-Control-Expose-Headers',keyHeader);
  }
  res.setHeader('Cache-Control','no-store');
  if (req.method === 'OPTIONS') { res.setHeader('Access-Control-Allow-Methods','GET, OPTIONS'); return res.status(204).end(); }
  if (req.method !== 'GET') return res.status(405).json({code:'method'});
  const incoming = new URL(req.url,'https://localhost');
  const endpoint = incoming.searchParams.get('endpoint');
  if (endpoint === 'status') return res.status(200).json({configured:keys.length > 0, preferredKey:keyLabel(pool.preferredIndex())});
  if (!Object.hasOwn(allow,endpoint) || req.url.length > 4096) return res.status(400).json({code:'bad-request'});
  const params = new URLSearchParams(); const allowed = new Set(allow[endpoint].split(' '));
  for (const [k,v] of incoming.searchParams) {
    if (k === 'endpoint') continue;
    if (!allowed.has(k) || params.has(k) || v.length > 2048) return res.status(400).json({code:'bad-request'});
    params.set(k,v);
  }
  if (!params.has('part')) return res.status(400).json({code:'bad-request'});
  if (params.has('maxResults')) {
    const max = endpoint === 'liveChat/messages' ? 200 : 50;
    const n = Number(params.get('maxResults'));
    if (!Number.isInteger(n) || n < 1 || n > max) return res.status(400).json({code:'bad-request'});
  }
  const ip = String(req.headers['x-vercel-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
  if (limited(ip)) return res.status(429).json({code:'rate'});
  const result = await pool.run(endpoint,params);
  if (result.code === 'ok') {
    res.setHeader(keyHeader, keyLabel(result.keyIndex));
    if (endpoint !== 'liveChat/messages') res.setHeader('Cache-Control','public, max-age=15, s-maxage=60');
    return res.status(200).json(result.data);
  }
  // Never return Google's raw error payload (may contain credentials or project metadata).
  if (['quota','rate','key-rate','no-key'].includes(result.code)) res.setHeader('Retry-After','60');
  return res.status(statusFor[result.code] || 503).json({code:result.code});
}
