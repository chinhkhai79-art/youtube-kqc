import { getYouTubeVideos } from "./youtube.js";

const dayLength = 86400000;
const vietnamOffset = 7 * 3600000;
const feeds = new Map();
const homeOffsets = new Map();

export function feedDay() {
  return Math.floor((Date.now() + vietnamOffset) / dayLength);
}

export function rotateHomeRecommendations(items, day, section) {
  if (items.length < 2) return items;
  const active = homeOffsets.get(section);
  if (active?.day === day) return [...items.slice(active.offset), ...items.slice(0, active.offset)];
  const storageKey = `khaiyoutube.home-offset.${section}`;
  let offset = 0;
  try {
    const previous = JSON.parse(sessionStorage.getItem(storageKey));
    if (previous?.day === day && Number.isInteger(previous.offset)) {
      const step = Math.min(11, Math.max(1, Math.floor(items.length / 2)));
      offset = (previous.offset + step) % items.length;
    }
    sessionStorage.setItem(storageKey, JSON.stringify({ day, offset }));
  } catch {
    offset = Math.floor(Math.random() * items.length);
  }
  homeOffsets.set(section, { day, offset });
  return [...items.slice(offset), ...items.slice(0, offset)];
}

export function loadDailyFeed(mode, day, pageToken = "", signal) {
  const options = { maxResults: 50 };
  if (mode === "shorts") {
    options.short = true;
    options.publishedAfter = new Date((day - 2) * dayLength - vietnamOffset).toISOString();
  }
  if (pageToken) return getYouTubeVideos("", pageToken, signal, options);

  const inMemory = feeds.get(mode);
  if (inMemory?.day === day) return inMemory.promise;
  const storageKey = `khaiyoutube.daily-feed.v2.${mode}`;
  try {
    const cached = JSON.parse(localStorage.getItem(storageKey));
    if (cached?.day === day && Array.isArray(cached.items) && typeof cached.next === "string") {
      const promise = Promise.resolve(cached);
      feeds.set(mode, { day, promise });
      return promise;
    }
  } catch {}

  const promise = getYouTubeVideos("", "", undefined, options).then(({ items, next }) => {
    const step = Math.min(19, Math.max(1, Math.floor(items.length / 2) - 1));
    const offset = items.length ? (day * step) % items.length : 0;
    const feed = { day, items: [...items.slice(offset), ...items.slice(0, offset)], next };
    if (day === feedDay()) {
      try { localStorage.setItem(storageKey, JSON.stringify(feed)); } catch {}
    }
    return feed;
  }).catch(error => {
    if (feeds.get(mode)?.promise === promise) feeds.delete(mode);
    throw error;
  });
  feeds.set(mode, { day, promise });
  return promise;
}
