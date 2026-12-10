import { readStored } from "./storage.js";
import { publicSiteUrl } from "./config.js";
import { classifyYouTubeResponse, keyCooldown } from "./youtube-errors.js";

const keyStore = "khaiyoutube.youtube-keys";
const quotaCalendar = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", dateStyle: "short" });
let memory = { keys: [], next: 0, lastUsed: null, history: [], checks: {}, usage: null };
let memoryOnly = false;
const personalCooldowns = new Map();
const keyPattern = /^[A-Za-z0-9_-]{20,128}$/;
const videoIdPattern = /^[A-Za-z0-9_-]{11}$/;
const entities = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">" };

const modeStore = "khaiyoutube.api-mode";
export function apiMode() { try { return localStorage.getItem(modeStore) === "personal" ? "personal" : "server"; } catch { return "server"; } }
let sessionMode;
export function getApiMode() { return sessionMode || apiMode(); }
export function setApiMode(mode) { sessionMode = mode === "personal" ? "personal" : "server"; try { localStorage.setItem(modeStore, sessionMode); } catch {} }
export function hasYoutubeAccess() { return getApiMode() === "server" || listKeys().length > 0; }
const backendOrigin = ["app.khaiyoutube.android", "app.khaiyoutube.ios"].includes(location.hostname) ||
  location.protocol === "file:" ? publicSiteUrl : location.origin;
const serverKeys = { configured: null, preferred: null, lastUsed: null };

function parseServerKey(value) {
  const match = /^(\d{1,6})\/(\d{1,6}) ([A-Za-z0-9_-]{5})\.{4}([A-Za-z0-9_-]{4})$/.exec(value || "");
  if (!match || Number(match[1]) < 1 || Number(match[1]) > Number(match[2])) return null;
  return { number: Number(match[1]), masked: `${match[3]}••••${match[4]}` };
}

export function getServerKeyStatus() {
  return { ...serverKeys };
}

export async function refreshServerKeyStatus(signal) {
  try {
    const response = await fetch(new URL("/api/youtube?endpoint=status", backendOrigin), { cache: "no-store", signal });
    if (!response.ok) return;
    const data = await response.json();
    if (typeof data.configured !== "boolean") return;
    serverKeys.configured = data.configured;
    serverKeys.preferred = parseServerKey(data.preferredKey);
    if (!data.configured) serverKeys.lastUsed = null;
  } catch {}
}
export function listKeys() {
  return state().keys;
}

export const keyStatus = {
  ok: { label: "OK", tone: "ok" },
  quota: { label: "Hết hạn mức", tone: "warning" },
  rate: { label: "Tạm giới hạn tốc độ", tone: "warning" },
  "key-rate": { label: "Key tạm bị giới hạn", tone: "warning" },
  invalid: { label: "Key không hợp lệ", tone: "error" },
  disabled: { label: "Chưa bật YouTube Data API", tone: "error" },
  restricted: { label: "Google từ chối quyền truy cập", tone: "error" },
  network: { label: "Không kết nối được", tone: "warning" },
  unknown: { label: "Chưa xác định", tone: "warning" },
  pending: { label: "Chưa kiểm tra", tone: "neutral" }
};

export function getKeyConfiguration() {
  return state();
}

export function getDailyUsage() {
  const day = quotaCalendar.format();
  const usage = state().usage;
  return usage?.day === day ? usage : { day, search: 0, read: 0 };
}

export function parseYouTubeKeys(value) {
  const lines = value.split(/\r\n?|\n/).map(line => line.trim());
  const invalid = lines.findIndex(key => key !== "" && !keyPattern.test(key));
  if (invalid >= 0) throw new Error(`Key ở dòng ${invalid + 1} có định dạng không hợp lệ.`);
  return [...new Set(lines.filter(Boolean))];
}

export function saveKeys(value) {
  const keys = parseYouTubeKeys(value);
  return lockKeys(() => {
    const previous = state();
    const unchanged = keys.length === previous.keys.length && keys.every((key, index) => key === previous.keys[index]);
    const history = [...new Set([...previous.history, ...keys])];
    for (const key of personalCooldowns.keys()) {
      if (!keys.includes(key)) personalCooldowns.delete(key);
    }
    const persisted = storeState({
      ...previous, keys, next: unchanged ? previous.next : 0, lastUsed: unchanged ? previous.lastUsed : null, history
    });
    return { count: keys.length, persisted };
  });
}

export function forgetKeyHistory(keys) {
  const forgotten = new Set(keys);
  return lockKeys(() => {
    const previous = state();
    const history = previous.history.filter(key => !forgotten.has(key));
    const checks = Object.fromEntries(Object.entries(previous.checks).filter(([key]) => history.includes(key) || previous.keys.includes(key)));
    return storeState({ ...previous, history, checks });
  });
}

function lockKeys(update, signal) {
  if (signal?.aborted) return Promise.reject(signal.reason);
  return navigator.locks ? navigator.locks.request(keyStore, signal ? { signal } : {}, update) :
    Promise.resolve().then(update);
}

function state() {
  if (memoryOnly) return memory;
  try {
    const raw = readStored(keyStore);
    if (raw) {
      const value = JSON.parse(raw);
      if (Array.isArray(value.keys) && value.keys.every(key => typeof key === "string" && keyPattern.test(key))) {
        const next = Number.isSafeInteger(value.next) && value.next >= 0 ? value.next % Math.max(value.keys.length, 1) : 0;
        const history = Array.isArray(value.history) ? value.history.filter(key => typeof key === "string" && keyPattern.test(key)) : value.keys;
        const checks = value.checks && typeof value.checks === "object" ? value.checks : {};
        const lastUsed = Number.isInteger(value.lastUsed) && value.lastUsed >= 0 && value.lastUsed < value.keys.length ? value.lastUsed : null;
        return { keys: value.keys, next, lastUsed, history, checks, usage: value.usage };
      }
    }
  } catch {}
  return memory;
}

function storeState(value) {
  memory = value;
  try {
    localStorage.setItem(keyStore, JSON.stringify(value));
    memoryOnly = false;
  } catch {
    memoryOnly = true;
  }
  if (typeof window !== "undefined") window.dispatchEvent(new Event("khaiyoutube:key-state"));
  return !memoryOnly;
}

function plainText(value) {
  return String(value || "").replace(/&(#x[a-f0-9]+|#\d+|amp|quot|apos|lt|gt);/gi, (whole, code) => {
    const name = code.toLowerCase();
    if (name[0] !== "#") return entities[name] ?? whole;
    const hex = name[1] === "x";
    const point = Number.parseInt(name.slice(hex ? 2 : 1), hex ? 16 : 10);
    return point <= 0x10ffff ? String.fromCodePoint(point) : whole;
  });
}

function durationSeconds(value) {
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(value ?? "");
  if (!match) return 0;
  return Number(match[1] || 0) * 3600 + Number(match[2] || 0) * 60 + Number(match[3] || 0);
}

function normalize(item) {
  const id = typeof item.id === "string" ? item.id : item.id?.videoId;
  if (!videoIdPattern.test(id || "") || !item.snippet?.title) return null;
  const entry = item.snippet;
  const thumbnail = ["maxres", "standard", "high", "medium", "default"].map(size => entry.thumbnails?.[size]?.url)
    .find(url => typeof url === "string" && url.startsWith("https://"));
  const published = new Date(entry.publishedAt);
  return {
    id: `yt-${id}`, kind: "youtube", videoId: id, title: plainText(entry.title), author: plainText(entry.channelTitle),
    description: plainText(entry.description), image: thumbnail,
    date: Number.isFinite(published.getTime()) ? new Intl.DateTimeFormat("vi-VN").format(published) : "",
    publishedAt: entry.publishedAt,
    duration: durationSeconds(item.contentDetails?.duration), source: `https://www.youtube.com/watch?v=${id}`,
    channelId: entry.channelId, categoryId: entry.categoryId, views: item.statistics?.viewCount, likes: item.statistics?.likeCount,
    commentCount: item.statistics?.commentCount, isLive: entry.liveBroadcastContent === "live",
    liveChatId: item.liveStreamingDetails?.activeLiveChatId,
    isShort: /(?:^|[^\p{L}\p{N}])#shorts\b/iu.test(entry.title) ||
      (Array.isArray(entry.tags) && entry.tags.some(tag => /^#?shorts$/i.test(tag))),
    tags: Array.isArray(entry.tags) ? entry.tags.filter(tag => typeof tag === "string").slice(0, 30) : undefined
  };
}

function recordResult(key, endpoint, code) {
  return lockKeys(() => {
    const config = state();
    if (!config.keys.includes(key) && !config.history.includes(key)) return;
    const checks = { ...config.checks, [key]: { ...config.checks[key], [endpoint]: { code, at: Date.now() } } };
    storeState({ ...config, checks });
  });
}

function recordUsage(endpoint, signal) {
  return lockKeys(() => {
    const config = state();
    const usage = getDailyUsage();
    const bucket = endpoint === "search" ? "search" : "read";
    storeState({ ...config, usage: { ...usage, [bucket]: (usage[bucket] || 0) + 1 } });
  }, signal);
}

async function requestYoutube(endpoint, params, key, signal) {
  const url = new URL(`https://www.googleapis.com/youtube/v3/${endpoint}`);
  url.search = new URLSearchParams(params).toString();
  let code;
  let data;
  try {
    await recordUsage(endpoint, signal);
    const deadline = typeof AbortSignal.timeout === "function" && typeof AbortSignal.any === "function" ?
      AbortSignal.any([AbortSignal.timeout(12000), ...(signal ? [signal] : [])]) : signal;
    const response = await fetch(url, { headers: { "X-Goog-Api-Key": key }, cache: "no-store", signal: deadline });
    data = await response.json().catch(() => ({}));
    code = classifyYouTubeResponse(data, response.status, endpoint);
  } catch (error) {
    if (signal?.aborted) throw error;
    code = "network";
  }
  if (signal?.aborted) throw signal.reason;
  const healthCode = ["comments-disabled", "unavailable", "chat-ended", "chat-unavailable"].includes(code) ? "ok" : code;
  await recordResult(key, endpoint === "search" ? "search" : "videos", healthCode);
  return { code, data };
}

export async function checkYoutubeKey(key, signal) {
  await requestYoutube("videos", { part: "id", chart: "mostPopular", maxResults: "1", regionCode: "VN" }, key, signal);
  await requestYoutube("search", { part: "id", type: "video", maxResults: "1", q: "YouTube", regionCode: "VN" }, key, signal);
}

const backendMessages = { quota: "Hạn mức dự án YouTube đã hết. Hãy thử lại sau khi quota được cấp lại.", rate: "Tạm giới hạn tốc độ. Hãy thử lại sau.", "no-key": "Không còn key máy chủ khả dụng. Vui lòng thử lại sau.", unconfigured: "Máy chủ chưa được cấu hình API key. Có thể dùng key cá nhân trong Cài đặt.", network: "Không kết nối được YouTube. Hãy thử lại.", "comments-disabled": "Chủ video đã tắt bình luận.", "chat-ended": "Buổi trò chuyện đã kết thúc.", "chat-unavailable": "Trò chuyện trực tiếp không khả dụng.", unavailable: "Nội dung này hiện không khả dụng." };
async function requestWithNextKey(endpoint, params, signal) {
  if (signal?.aborted) throw signal.reason;
  if (getApiMode() === "server") {
    await recordUsage(endpoint, signal);
    const url = new URL("/api/youtube", backendOrigin);
    url.search = new URLSearchParams({endpoint, ...params});
    const response = await fetch(url, {signal});
    const data = await response.json().catch(() => ({}));
    if (response.ok && Array.isArray(data.items)) {
      const lastUsed = parseServerKey(response.headers.get("X-Khai-YouTube-Key"));
      if (lastUsed && (lastUsed.number !== serverKeys.lastUsed?.number || lastUsed.masked !== serverKeys.lastUsed?.masked)) {
        serverKeys.configured = true;
        serverKeys.lastUsed = lastUsed;
        window.dispatchEvent(new Event("khaiyoutube:key-state"));
      }
      return data;
    }
    const code = data.code || "network";
    throw Object.assign(new Error(backendMessages[code] || "Máy chủ API chưa phản hồi hợp lệ."), {code});
  }
  const config = state();
  if (!config.keys.length) throw new Error("Thêm API key cá nhân trong Cài đặt.");
  for (let offset = 0; offset < config.keys.length; offset++) {
    const index = (config.next + offset) % config.keys.length;
    const key = config.keys[index];
    if ((personalCooldowns.get(key) || 0) > Date.now() || !listKeys().includes(key)) continue;
    const {code,data} = await requestYoutube(endpoint,params,key,signal);
    const delay = keyCooldown(code);
    if (delay) personalCooldowns.set(key, Date.now() + delay);
    if (code === "ok" || delay) {
      await lockKeys(() => {
        const current = state();
        const keyIndex = current.keys.indexOf(key);
        if (keyIndex < 0 || (delay && current.next !== keyIndex)) return;
        const next = code === "ok" ? keyIndex : (keyIndex + 1) % current.keys.length;
        const lastUsed = code === "ok" ? keyIndex : current.lastUsed;
        if (next !== current.next || lastUsed !== current.lastUsed) storeState({ ...current, next, lastUsed });
      }, signal);
    }
    if (code === "ok") {
      return data;
    }
    if (!delay) throw Object.assign(new Error(backendMessages[code] || keyStatus[code]?.label || "Lỗi YouTube API"), {code});
  }
  throw Object.assign(new Error("Không còn key cá nhân khả dụng."), {code:"no-key"});
}

export async function getYouTubeVideos(query, pageToken, signal, options = {}) {
  const searching = Boolean(query || options.short || options.live || options.channelId || options.order);
  const params = searching ? { part: "snippet", type: "video", videoEmbeddable: "true", relevanceLanguage: "vi" } :
    { part: "snippet,contentDetails,statistics", chart: "mostPopular" };
  if (query) params.q = query;
  if (options.short) {
    params.videoDuration = "short";
    if (!query) {
      params.order = "viewCount";
      params.publishedAfter = options.publishedAfter || new Date(Date.now() - 30 * 86400000).toISOString();
    }
  }
  if (options.live || options.eventType) params.eventType = options.eventType || "live";
  if (options.channelId) params.channelId = options.channelId;
  if (options.categoryId) params.videoCategoryId = options.categoryId;
  if (searching && options.order) params.order = options.order;
  if (searching && options.publishedAfter) params.publishedAfter = options.publishedAfter;
  Object.assign(params, { regionCode: "VN", maxResults: String(options.maxResults || 24) });
  if (pageToken) params.pageToken = pageToken;
  const data = await requestWithNextKey(searching ? "search" : "videos", params, signal);
  const items = data.items.map(normalize).filter(Boolean).map(video => {
    if (!video.categoryId && options.categoryId) video.categoryId = options.categoryId;
    return video;
  });
  return { items: searching ? await withVideoStats(items, signal, options.includeCategory) : items, next: data.nextPageToken || "" };
}

export async function withVideoStats(videos, signal, includeCategory = false) {
  if (!videos.length) return videos;
  try {
    const data = await requestWithNextKey("videos", {
      part: includeCategory ? "snippet,statistics,contentDetails" : "statistics,contentDetails",
      id: [...new Set(videos.map(video => video.videoId))].join(",")
    }, signal);
    const byVideoId = new Map(data.items.map(item => [item.id, item]));
    return videos.map(video => {
      const details = byVideoId.get(video.videoId);
      return details ? { ...video, views: details.statistics?.viewCount ?? video.views,
        categoryId: details.snippet?.categoryId ?? video.categoryId,
        duration: durationSeconds(details.contentDetails?.duration) || video.duration } : video;
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    return videos;
  }
}

export async function getYouTubeTopicVideos(query, pageToken, signal, short, topic) {
  if (topic.categoryId) {
    try {
      const result = await getYouTubeVideos("", pageToken, signal, { categoryId: topic.categoryId });
      if (pageToken || result.items.length) return { ...result, topic };
    } catch (error) {
      if (pageToken || error.code !== "unavailable") throw error;
    }
  }
  const result = await getYouTubeVideos(query, pageToken, signal, {
    short, order: "viewCount", publishedAfter: topic.publishedAfter
  });
  return { ...result, topic: { ...topic, categoryId: "" } };
}

export async function getYouTubeVideoDetails(videoId, signal) {
  const data = await requestWithNextKey("videos", { part: "snippet,statistics,contentDetails,liveStreamingDetails", id: videoId }, signal);
  return normalize(data.items[0] || {});
}

export async function searchChannelVideos(channelId, query, pageToken, signal, { order, eventType } = {}) {
  const result = await getYouTubeVideos(query, pageToken, signal, { channelId, maxResults: 24, order, eventType });
  return { ...result, items: result.items.filter(item => item.channelId === channelId) };
}

export function getYouTubeLiveChat(liveChatId, pageToken, signal) {
  const params = { part: "id,snippet,authorDetails", liveChatId, maxResults: "200", profileImageSize: "32", hl: "vi" };
  if (pageToken) params.pageToken = pageToken;
  return requestWithNextKey("liveChat/messages", params, signal);
}

export async function searchYouTubeMatches(query, signal, channelsOnly = false) {
  const data = await requestWithNextKey("search", {
    part: "snippet", type: channelsOnly ? "channel" : "channel,video", q: query,
    relevanceLanguage: "vi", regionCode: "VN", maxResults: channelsOnly ? "6" : "12"
  }, signal);
  return {
    channels: data.items.flatMap(item => {
      const id = item.id?.channelId;
      if (!id || !item.snippet?.title) return [];
      return [{ id, name: plainText(item.snippet.title), description: plainText(item.snippet.description), avatar: channelThumbnail(item.snippet) }];
    }),
    videos: data.items.map(normalize).filter(Boolean)
  };
}

function commentItem(item, replies = 0) {
  const details = item?.snippet;
  if (!details || !item.id) return null;
  return {
    id: item.id, author: details.authorDisplayName || "Người xem", channelId: details.authorChannelId?.value,
    avatar: typeof details.authorProfileImageUrl === "string" && details.authorProfileImageUrl.startsWith("https:") ?
      details.authorProfileImageUrl : null,
    text: details.textDisplay || "", date: details.publishedAt, likes: details.likeCount, replies
  };
}

export async function getYouTubeComments(videoId, order, pageToken, signal) {
  const params = { part: "snippet", videoId, order, maxResults: "20", textFormat: "plainText" };
  if (pageToken) params.pageToken = pageToken;
  const data = await requestWithNextKey("commentThreads", params, signal);
  return {
    items: data.items.map(item => commentItem(item.snippet?.topLevelComment, item.snippet?.totalReplyCount)).filter(Boolean),
    next: data.nextPageToken || ""
  };
}

export async function getYouTubeReplies(parentId, pageToken, signal) {
  const params = { part: "snippet", parentId, maxResults: "20", textFormat: "plainText" };
  if (pageToken) params.pageToken = pageToken;
  const data = await requestWithNextKey("comments", params, signal);
  return { items: data.items.map(item => commentItem(item)).filter(Boolean), next: data.nextPageToken || "" };
}

const avatarCache = new Map();
const pendingAvatars = new Map();

function channelThumbnail(snippet, large = false) {
  const thumbnails = snippet?.thumbnails;
  const sizes = large ? ["high", "medium", "default"] : ["medium", "default", "high"];
  return sizes.map(size => thumbnails?.[size]?.url).find(url => typeof url === "string" && url.startsWith("https://")) || "";
}

function highResolutionBanner(source) {
  if (!source?.startsWith("https://")) return "";
  let url;
  try { url = new URL(source); } catch { return ""; }
  if (!["yt3.googleusercontent.com", "yt3.ggpht.com", "yt3.google.com"].includes(url.hostname)) return source;
  const resize = /=(?:w(\d+)(?:-h(\d+))?|s(\d+))(?=-|$)/;
  if (resize.test(url.pathname)) {
    url.pathname = url.pathname.replace(resize, (size, width, height, square) => {
      if (Number(width || square) >= 2560) return size;
      return `=w2560${height ? `-h${Math.round(Number(height) * 2560 / Number(width))}` : ""}`;
    });
  } else if (!url.pathname.includes("=")) {
    url.pathname += "=w2560";
  }
  return url.href;
}

async function loadAvatars() {
  const pending = [...pendingAvatars];
  pendingAvatars.clear();
  for (let start = 0; start < pending.length; start += 50) {
    const group = pending.slice(start, start + 50);
    try {
      const data = await requestWithNextKey("channels", {
        part: "snippet", id: group.map(([id]) => id).join(","), maxResults: String(group.length)
      });
      const images = new Map(data.items.map(item => [item.id, channelThumbnail(item.snippet)]));
      for (const [id, resolve] of group) resolve(images.get(id) || "");
    } catch {
      for (const [id, resolve] of group) {
        const record = avatarCache.get(id);
        if (record) record.expires = Date.now() + 30000;
        resolve("");
      }
    }
  }
}

export function getChannelAvatar(channelId) {
  const cached = avatarCache.get(channelId);
  if (cached && cached.expires > Date.now()) return cached.result;
  if (!channelId || !hasYoutubeAccess()) return Promise.resolve("");
  const result = new Promise(resolve => pendingAvatars.set(channelId, resolve));
  if (pendingAvatars.size === 1) queueMicrotask(loadAvatars);
  avatarCache.set(channelId, { result, expires: Date.now() + 1800000 });
  if (avatarCache.size > 500) avatarCache.delete(avatarCache.keys().next().value);
  return result;
}

export async function getYouTubeChannel(channelId, signal) {
  const data = await requestWithNextKey("channels", { part: "snippet,contentDetails,statistics,brandingSettings", id: channelId }, signal);
  const item = data.items[0];
  if (!item?.snippet) throw new Error("Kênh này hiện không khả dụng.");
  const snippet = item.snippet;
  const image = item.brandingSettings?.image;
  const banner = image?.bannerTabletExtraHdImageUrl || image?.bannerTabletHdImageUrl ||
    image?.bannerExternalUrl || image?.bannerImageUrl || "";
  avatarCache.set(item.id, { result: Promise.resolve(channelThumbnail(snippet)), expires: Date.now() + 1800000 });
  return {
    id: item.id, name: plainText(snippet.title), description: plainText(snippet.description),
    avatar: channelThumbnail(snippet, true), banner, bannerHigh: highResolutionBanner(banner),
    joined: snippet.publishedAt, country: snippet.country,
    handle: snippet.customUrl, uploads: item.contentDetails?.relatedPlaylists?.uploads,
    subscribers: item.statistics?.hiddenSubscriberCount ? null : item.statistics?.subscriberCount,
    views: item.statistics?.viewCount, videoCount: item.statistics?.videoCount
  };
}

export async function getUploadsPlaylists(channelIds, signal) {
  const data = await requestWithNextKey("channels", {
    part: "snippet,contentDetails", id: channelIds.join(","), maxResults: String(channelIds.length)
  }, signal);
  return data.items.map(item => ({
    id: item.id, name: plainText(item.snippet?.title), uploads: item.contentDetails?.relatedPlaylists?.uploads
  })).filter(channel => channel.uploads);
}

export async function getChannelUploads(channel, pageToken, signal, maxResults = 24) {
  if (!channel.uploads) return { items: [], next: "" };
  const params = { part: "snippet,contentDetails", playlistId: channel.uploads, maxResults: String(maxResults) };
  if (pageToken) params.pageToken = pageToken;
  const data = await requestWithNextKey("playlistItems", params, signal);
  const items = data.items.map(item => {
    if (!item.snippet?.thumbnails) return null;
    return normalize({ ...item, id: item.contentDetails?.videoId, snippet: {
      ...item.snippet, channelTitle: channel.name, channelId: channel.id,
      publishedAt: item.contentDetails?.videoPublishedAt || item.snippet.publishedAt
    } });
  }).filter(Boolean);
  return { items, next: data.nextPageToken || "" };
}
