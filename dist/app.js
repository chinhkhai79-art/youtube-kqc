import { films } from "./catalog.js";
import { publicSiteUrl } from "./config.js";
import { setupIdentity } from "./identity.js";
import { getChannelAvatar, getChannelUploads, getYouTubeChannel, getYouTubeTopicVideos, getYouTubeVideos, hasYoutubeAccess, searchYouTubeMatches, withVideoStats } from "./youtube.js";
import { setupYoutubeSettings } from "./youtube-settings.js";
import { setupPlayback } from "./playback.js";
import { rankChannelMatches, rememberSearch, setupSearchSuggestions } from "./search-suggestions.js";
import { setupChannelPage, setupWatchData } from "./youtube-views.js";
import { setupWatchNext } from "./watch-next.js";
import { readStored } from "./storage.js";
import { feedDay, loadDailyFeed, rotateHomeRecommendations } from "./daily-feeds.js";

const icons = {
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  moon: '<path d="M20.7 14.4A8.8 8.8 0 0 1 9.6 3.3a9 9 0 1 0 11.1 11.1Z"/>',
  user: '<circle cx="12" cy="8" r="3.4"/><path d="M5 20a7 7 0 0 1 14 0"/>',
  home: '<path d="m3 10 9-7 9 7v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM9 20v-6h6v6"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  back: '<path d="m10 5-7 7 7 7m-7-7h18"/>',
  up: '<path d="M12 20V4m-6 6 6-6 6 6"/>',
  bookmark: '<path d="M6 5.5A1.5 1.5 0 0 1 7.5 4h9A1.5 1.5 0 0 1 18 5.5V21l-6-4-6 4z"/>',
  history: '<path d="M3 12a9 9 0 1 1 2.6 6.4M3 7v5h5m4-5v5l3 2"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
  film: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4m-4 6h4m10-6h4m-4 6h4"/>',
  play: '<path d="m9 5 11 7-11 7z" fill="currentColor" stroke="none"/>',
  pause: '<path d="M9 5v14m6-14v14" stroke-width="3"/>',
  rewind10: '<path d="M4 5v5h5M5 10a8 8 0 1 1 1 9"/><text x="12" y="15" text-anchor="middle" font-family="system-ui" font-size="7.5" fill="currentColor" stroke="none">10</text>',
  forward10: '<path d="M20 5v5h-5m4 0a8 8 0 1 0-1 9"/><text x="12" y="15" text-anchor="middle" font-family="system-ui" font-size="7.5" fill="currentColor" stroke="none">10</text>',
  next: '<path d="m5 5 10 7L5 19zM19 5v14"/>',
  popup: '<rect x="3" y="4.5" width="18" height="15" rx="2"/><rect x="11" y="11" width="7" height="5" rx="1"/>',
  volume: '<path d="M3 9h4l5-4v14l-5-4H3zm13 0a4 4 0 0 1 0 6m2-9a8 8 0 0 1 0 12"/>',
  muted: '<path d="M3 9h4l5-4v14l-5-4H3zm13 1 4 4m0-4-4 4"/>',
  gear: '<path d="M10 3h4l.7 2.4 2 .9 2.3-.8 2 3.5-1.8 1.6v2.8l1.8 1.6-2 3.5-2.3-.8-2 .9L14 21h-4l-.7-2.4-2-.9-2.3.8-2-3.5 1.8-1.6v-2.8L3 9l2-3.5 2.3.8 2-.9z"/><circle cx="12" cy="12" r="3"/>',
  speed: '<path d="M4 18a9 9 0 1 1 16 0M12 13l4-4M7 13h.01M12 7h.01M17 13h.01"/><circle cx="12" cy="15" r="2"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  video: '<rect x="3" y="5.5" width="18" height="13" rx="3"/><path d="m10 9 5 3-5 3z" fill="currentColor" stroke="none"/>',
  fullscreen: '<path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/>',
  exitFullscreen: '<path d="M4 10h6V4m4 0v6h6m0 4h-6v6m-4 0v-6H4"/>',
  share: '<path d="m9 10 6-4m-6 8 6 4"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="4" r="3"/><circle cx="18" cy="20" r="3"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  server: '<rect x="4" y="4.5" width="16" height="6" rx="2"/><rect x="4" y="13.5" width="16" height="6" rx="2"/><path d="M8 7.5h.01M8 16.5h.01M12 7.5h4m-4 9h4"/>',
  key: '<circle cx="8" cy="8" r="4.5"/><path d="m11 11 8 8m-1.5-1.5 2.5-2.5M15 15l2-2"/>',
  external: '<path d="M13 5h6v6m0-6-9 9m7-1v5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h5"/>',
  like: '<path d="M7 10v10H4a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1zm0 0 5-7a2 2 0 0 1 2 2v4h5a2 2 0 0 1 2 2l-1.5 7a2 2 0 0 1-2 2H7"/>',
  dislike: '<g transform="rotate(180 12 12)"><path d="M7 10v10H4a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1zm0 0 5-7a2 2 0 0 1 2 2v4h5a2 2 0 0 1 2 2l-1.5 7a2 2 0 0 1-2 2H7"/></g>',
  settings: '<path d="M4 7h16M4 12h16M4 17h16m-12-2v4m7-9v4m-5-9v4"/>'
};

const byId = id => document.getElementById(id);
const icon = name => `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
document.querySelectorAll("[data-icon]").forEach(element => { element.innerHTML = icon(element.dataset.icon); });

function element(tag, className, content) {
  const result = document.createElement(tag);
  if (className) result.className = className;
  if (content) result.textContent = content;
  return result;
}

function readLibrary(profile) {
  const empty = { saved: {}, history: {}, progress: {}, reactions: {}, followed: {} };
  try {
    const value = JSON.parse(readStored(`khaiyoutube.library.${profile}`));
    if (value && typeof value === "object") return { ...empty, ...value };
  } catch {}
  return empty;
}

let profile = "guest";
let library = readLibrary(profile);
let view = "home";
let channelBack = null;
let displayedChannel = null;
let activeVideo = null;
let watchMinimized = false;
let returnFocus = null;
let returnScroll = 0;
let watchRoute = null;
let settingsTab = "api-tab-history";
let afterWatch = null;
let closingWatch = false;
let youtube = { query: "", items: [], remaining: [], next: "", message: "", request: null, attempted: false, mode: "home", live: false, day: null };
let shortShelf = { day: null, items: [] };
const number = new Intl.NumberFormat("vi-VN");
const publishTime = new Intl.DateTimeFormat("vi-VN", {
  hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Ho_Chi_Minh"
});
const publishDate = new Intl.DateTimeFormat("vi-VN", {
  weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Ho_Chi_Minh"
});

function writeLibrary() {
  try {
    localStorage.setItem(`khaiyoutube.library.${profile}`, JSON.stringify(library));
  } catch {
    byId("query-status").textContent = "Trình duyệt không ghi được dữ liệu. Các thay đổi chỉ có trong phiên này.";
    byId("query-status").hidden = false;
  }
}

const search = byId("search");
const scrollTopButton = byId("scroll-to-top");
let scrollTopTimer;
window.addEventListener("scroll", () => {
  clearTimeout(scrollTopTimer);
  scrollTopButton.hidden = window.scrollY <= 120;
  if (!scrollTopButton.hidden) {
    scrollTopTimer = setTimeout(() => { scrollTopButton.hidden = true; }, 10000);
  }
}, { passive: true });
scrollTopButton.addEventListener("click", () => {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, behavior: reduceMotion ? "instant" : "smooth" });
});

function timestamp(seconds) {
  if (seconds >= 3600) return `${Math.floor(seconds / 3600)}:${String(Math.floor(seconds / 60) % 60).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

function setSaveButton(button, isSaved, title) {
  button.setAttribute("aria-pressed", String(isSaved));
  button.setAttribute("aria-label", `${isSaved ? "Bỏ lưu" : "Lưu"} ${title}`);
  const label = button.querySelector("span:last-child:not([data-icon])");
  if (label) label.textContent = isSaved ? "Đã lưu" : "Lưu video";
}

function toggleSave(video) {
  if (video.kind === "local") return;
  if (library.saved[video.id]) delete library.saved[video.id];
  else library.saved[video.id] = { video, at: Date.now() };
  writeLibrary();
  render();
}

function sortedItems(collection) {
  return Object.values(collection).sort((first, second) => second.at - first.at).map(entry => entry.video);
}

function searchable(value) {
  return value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d");
}

function cover(video) {
  const img = element("img");
  img.alt = "";
  img.loading = "lazy";
  img.decoding = "async";
  let image = video.image;
  if (video.kind === "youtube" && /^[\w-]{11}$/.test(video.videoId)) {
    const source = `https://i.ytimg.com/vi/${video.videoId}/`;
    if (video.image.startsWith(source) && /^(?:default|mqdefault|hqdefault|sddefault)\.jpg(?:\?|$)/.test(video.image.slice(source.length))) {
      image = source + "maxresdefault.jpg";
      const fallback = () => { if (img.src === image) img.src = video.image; };
      img.addEventListener("error", fallback, { once: true });
      img.addEventListener("load", () => { if (img.naturalWidth < 600) fallback(); }, { once: true });
    }
  }
  img.src = image;
  return img;
}

function makeThumbnail(video, showProgress = false) {
  const thumbnail = element("span", video.isShort ? "thumbnail short-thumbnail" : "thumbnail");
  if (video.image) thumbnail.append(cover(video));
  else {
    const placeholder = element("span", "thumb-icon");
    placeholder.innerHTML = icon(video.kind === "youtube" ? "play" : "film");
    thumbnail.append(placeholder);
  }
  if (video.isLive) thumbnail.append(element("span", "duration live-tag", "TRỰC TIẾP"));
  else if (video.duration) thumbnail.append(element("span", "duration", timestamp(video.duration)));
  const progress = library.progress[video.id];
  if (showProgress && progress?.total && progress.time > 0) {
    const bar = element("span", "progress");
    bar.style.setProperty("--progress", `${Math.min(100, progress.time / progress.total * 100)}%`);
    thumbnail.append(bar);
  }
  return thumbnail;
}

function authorAvatar(video, source) {
  const initials = (video.author || "Khai-Youtube").trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join("");
  const avatar = element("span", "avatar", initials.toUpperCase());
  avatar.setAttribute("aria-hidden", "true");
  const renderImage = url => {
    if (!url) return;
    const image = element("img");
    image.src = url;
    image.alt = "";
    image.loading = "lazy";
    image.addEventListener("error", () => { avatar.textContent = initials.toUpperCase(); }, { once: true });
    avatar.replaceChildren(image);
  };
  if (source === undefined && video.channelId) {
    getChannelAvatar(video.channelId).then(url => { if (avatar.isConnected) renderImage(url); });
  } else {
    renderImage(source);
  }
  return avatar;
}

function channelButton(video, content, className) {
  const button = element("button", `channel-link ${className}`);
  button.type = "button";
  button.setAttribute("aria-label", `Xem kênh ${video.author || "YouTube"}`);
  button.append(content);
  button.addEventListener("click", () => openChannel(video));
  return button;
}

function makeCard(video) {
  const card = element("article", "card");
  const button = element("button", "card-play");
  button.type = "button";
  button.setAttribute("aria-label", `Phát ${video.title}`);
  button.dataset.video = video.id;
  const info = element("span", "card-info");
  const copy = element("span", "card-copy");
  const title = element("button", "card-title", video.title);
  title.type = "button";
  title.addEventListener("click", () => openVideo(video));
  const author = video.author || video.genre;
  const picture = authorAvatar(video);
  copy.append(title, video.channelId ? channelButton(video, author || "YouTube", "card-meta") : element("span", "card-meta", author));
  const metadata = videoMetadata(video, "span", "card-meta secondary-meta");
  if (metadata) copy.append(metadata);
  info.append(video.channelId ? channelButton(video, picture, "avatar-link") : picture, copy);
  button.append(makeThumbnail(video, true));
  button.addEventListener("click", () => openVideo(video));
  const save = element("button", "icon-button card-save");
  save.innerHTML = icon("bookmark");
  setSaveButton(save, Boolean(library.saved[video.id]), video.title);
  save.addEventListener("click", () => {
    toggleSave(video);
    const savedButton = [...document.querySelectorAll(".card-save")].find(item => item.dataset.video === video.id && item.getClientRects().length);
    savedButton?.focus({ preventScroll: true });
  });
  save.dataset.video = video.id;
  const actions = element("div", "card-actions");
  actions.append(save);
  card.append(button, info, actions);
  return card;
}

function videoMetadata(video, tag, className) {
  const text = [video.views != null ? `${number.format(video.views)} lượt xem` : "", video.date].filter(Boolean).join(" · ");
  if (!text) return null;
  const metadata = element(tag, className, text);
  metadata.title = text;
  return metadata;
}

function renderSearchChannel(feature) {
  const region = byId("search-channel");
  region.hidden = !feature;
  if (!feature) return [];
  const { channel, latest } = feature;
  const author = { channelId: channel.id, author: channel.name };
  const avatar = authorAvatar(author, channel.avatar || undefined);
  const link = channelButton(author, avatar, "search-channel-link");
  const content = element("span", "search-channel-intro");
  content.append(element("strong", "search-channel-name", channel.name));
  const meta = [channel.handle, channel.subscribers == null ? "" : `${number.format(channel.subscribers)} người đăng ký`,
    channel.videoCount == null ? "" : `${number.format(channel.videoCount)} video`].filter(Boolean).join(" · ");
  if (meta) content.append(element("span", "card-meta", meta));
  if (channel.description) content.append(element("span", "search-channel-description", channel.description));
  link.append(content, element("span", "search-channel-action", "Xem kênh"));
  byId("search-channel-summary").replaceChildren(link);
  byId("search-channel-uploads").hidden = !latest.length;
  byId("search-channel-latest").textContent = `Mới nhất từ ${channel.name}`;
  byId("search-channel-cards").replaceChildren(...latest.map(makeCard));
  return latest;
}

function render() {
  const youtubeView = view === "home" || view === "shorts";
  const fullWatch = Boolean(activeVideo) && !watchMinimized;
  byId("feed-view").hidden = fullWatch || view === "settings" || view === "channel";
  byId("watch-view").hidden = !activeVideo;
  byId("watch-view").classList.toggle("watch-minimized", watchMinimized);
  byId("mini-player-bar").hidden = !watchMinimized;
  if (activeVideo) byId("mini-player-title").textContent = activeVideo.title;
  const file = byId("player-frame").querySelector("video");
  if (file) file.controls = watchMinimized;
  updateNavigationButton();
  byId("settings-view").hidden = fullWatch || view !== "settings";
  byId("channel-view").hidden = fullWatch || view !== "channel";
  document.querySelectorAll(".nav-item[data-view]").forEach(button => {
    if (button.dataset.view === view) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  if (activeVideo) {
    setSaveButton(byId("player-save"), Boolean(library.saved[activeVideo.id]), activeVideo.title);
    renderWatchActions(activeVideo);
    watchNext.refresh();
    if (fullWatch) return;
  }
  if (view === "settings" || view === "channel") return;
  const query = search.value.trim();
  const normalized = searchable(query);
  const heading = youtubeView ? youtube.topic ? `${youtube.query} thịnh hành` : youtube.query ? `Kết quả cho “${youtube.query}”` :
    view === "shorts" ? "Video ngắn" : youtube.live ? "Đang phát trực tiếp" : "Phổ biến tại Việt Nam" :
    view === "saved" ? "Video đã lưu" : "Lịch sử xem";
  byId("youtube-tools").hidden = !youtubeView;
  byId("section-title").textContent = heading;
  byId("section-detail").textContent = youtubeView && youtube.topic && !youtube.topic.categoryId ?
    "Video mới trong 7 ngày, xếp theo lượt xem." : "";
  byId("section-title").classList.toggle("sr-only", view === "home" && !youtube.query && !youtube.live);
  const base = youtubeView ? youtube.mode === view ? youtube.items : [] : sortedItems(library[view]);
  const displayed = youtubeView ? base : base.filter(video => !normalized || searchable(`${video.title} ${video.author || ""}`).includes(normalized));
  const feature = view === "home" && youtube.mode === view ? youtube.feature : null;
  const latest = renderSearchChannel(feature);
  const latestIds = new Set(latest.map(video => video.id));
  const short = view === "home" && youtube.day !== null && shortShelf.day === youtube.day && displayed.length ? shortShelf.items.slice(0, 6) : [];
  const shelfIds = new Set(short.map(video => video.id));
  const regular = displayed.filter(video => !shelfIds.has(video.id) && !latestIds.has(video.id));
  byId("results-count").textContent = view === "home" && !youtube.query ? "" : `${regular.length + latest.length} video`;
  const cards = byId("cards");
  cards.classList.toggle("cards-portrait", view === "shorts");
  cards.replaceChildren(...(short.length ? regular.slice(0, 3) : regular).map(makeCard));
  byId("short-shelf").hidden = !short.length;
  byId("short-cards").replaceChildren(...short.map(makeCard));
  byId("remaining-cards").hidden = !short.length;
  byId("remaining-cards").replaceChildren(...(short.length ? regular.slice(3).map(makeCard) : []));
  document.querySelectorAll("[data-topic]").forEach(button => {
    button.hidden = view === "shorts" && "live" in button.dataset;
    button.setAttribute("aria-pressed", String(button.dataset.topic === youtube.query &&
      (!youtube.query || Boolean(youtube.topic)) && ("live" in button.dataset) === youtube.live));
  });
  const youtubeStatus = byId("youtube-status");
  youtubeStatus.textContent = youtube.request ? "Đang tải video YouTube…" : youtube.message;
  youtubeStatus.hidden = !youtubeStatus.textContent;
  const more = byId("youtube-more");
  more.hidden = !youtubeView || (!youtube.next && !youtube.remaining.length);
  more.disabled = Boolean(youtube.request);
  const keysMissing = youtubeView && !hasYoutubeAccess();
  byId("empty").hidden = Boolean(feature || displayed.length) || (youtubeView && Boolean(youtube.request));
  byId("open-api-settings").hidden = !keysMissing;
  if (!displayed.length && youtubeView) {
    byId("empty-title").textContent = youtube.attempted && !youtube.message ? "Không tìm thấy video" : "Tìm trên YouTube";
    byId("empty-message").textContent = keysMissing ?
      "Thêm API key trong Cài đặt để tìm video và xem danh sách phổ biến." : "Nhập tên video hoặc chọn một chủ đề để tìm.";
  } else if (!displayed.length) {
    byId("empty-title").textContent = query ? "Không tìm thấy video" : view === "saved" ? "Chưa lưu video nào" : "Chưa có video đã xem";
    const message = byId("empty-message");
    message.textContent = query ? "Thử từ khóa khác." : view === "saved" ? "Nhấn biểu tượng lưu để thêm video vào đây." : "Video bạn phát sẽ xuất hiện ở đây.";
  }
}

function setView(next) {
  browseFromWatch(() => {
    if (view === "channel" && next !== "channel") {
      channelPage.close();
      displayedChannel = null;
      channelBack = null;
    }
    view = next;
    search.value = youtube.mode === next ? youtube.query : "";
    closeSuggestions();
    if (next === "settings") enterKeySettings();
    render();
    saveNavigation();
    window.scrollTo({ top: 0 });
    byId(next === "settings" ? "settings-title" : "section-title").focus({ preventScroll: true });
    ensureFeed();
  });
}

function saveNavigation() {
  const url = new URL(location.href);
  for (const param of ["v", "channel", "short", "t"]) url.searchParams.delete(param);
  const route = {
    view,
    query: youtube.mode === view ? youtube.query : "",
    topic: youtube.mode === view && Boolean(youtube.topic),
    live: youtube.mode === view && youtube.live,
    channel: displayedChannel,
    settingsTab,
  };
  if (activeVideo?.kind === "youtube") {
    url.searchParams.set("v", activeVideo.videoId);
    if (activeVideo.isShort) url.searchParams.set("short", "1");
    if (activeVideo.start > 0) url.searchParams.set("t", String(activeVideo.start));
    route.watch = { ...watchRoute, kind: "youtube", minimized: watchMinimized };
  } else if (activeVideo?.kind === "film" || activeVideo?.kind === "direct") {
    route.watch = { ...watchRoute, id: activeVideo.id, kind: activeVideo.kind, minimized: watchMinimized };
  } else if (displayedChannel) {
    url.searchParams.set("channel", displayedChannel.channelId);
  }
  history.replaceState({ khaiRoute: route }, "", url);
}

function restoreNavigation(route = {}) {
  const params = new URL(location.href).searchParams;
  const videoId = params.get("v");
  const channelId = params.get("channel");
  let video;
  if (/^[\w-]{11}$/.test(videoId || "")) {
    video = parseLink(`https://www.youtube.com/watch?v=${videoId}&t=${encodeURIComponent(params.get("t") || "")}`);
    video.isShort ||= params.get("short") === "1";
  } else if (route.watch?.kind === "film") {
    video = films.find(film => film.id === route.watch.id);
  } else if (route.watch?.kind === "direct") {
    video = parseLink(route.watch.id.slice(4));
  }
  const depth = route.watch?.depth ?? Number(Boolean(route.watch?.stacked));
  if (video && activeVideo) saveProgress();
  const channel = route.channel || (/^UC[\w-]{22}$/.test(channelId || "") ? { channelId } : null);
  if (view === "channel" && displayedChannel?.channelId !== channel?.channelId) channelPage.close();
  displayedChannel = channel;
  view = channel ? "channel" : ["home", "shorts", "saved", "history", "settings"].includes(route.view) ? route.view : "home";
  search.value = route.query || "";
  settingsTab = route.settingsTab || "api-tab-history";
  if (view === "channel") channelPage.open(channel.channelId, channel.author, channel.selection);
  if (view === "settings") enterKeySettings(settingsTab);
  if ((view === "home" || view === "shorts") && (youtube.mode !== view || youtube.query !== search.value ||
      youtube.live !== Boolean(route.live) || Boolean(youtube.topic) !== Boolean(route.topic))) {
    const topic = route.topic && [...document.querySelectorAll("[data-topic]")].find(button => button.dataset.topic === route.query);
    if (topic) selectTopic(topic);
    else if (route.live || route.query) searchYouTube(route.query || "", false, Boolean(route.live), Boolean(route.query));
    else ensureFeed();
  }
  ensureFeed();
  if (video) {
    watchMinimized = Boolean(route.watch?.minimized);
    watchRoute = { depth, previousVideo: route.watch?.previousVideo };
    showVideo(video, null, route.watch?.tab);
  } else {
    render();
    saveNavigation();
  }
}

function selectTopic(button) {
  const query = button.dataset.topic;
  search.value = query;
  const topic = query ? {
    categoryId: view === "home" ? button.dataset.category || "" : "",
    publishedAfter: new Date(Date.now() - 7 * 86400000).toISOString()
  } : null;
  searchYouTube(query, false, "live" in button.dataset, false, topic);
}

function ensureFeed() {
  if (!["home", "shorts"].includes(view) || !hasYoutubeAccess()) return;
  if (youtube.mode !== view || !youtube.attempted || (youtube.day !== null && youtube.day !== feedDay())) searchYouTube("");
}

function refreshDailyFeed() {
  if (!document.hidden && (!activeVideo || watchMinimized) && youtube.mode === view && youtube.day !== null && youtube.day !== feedDay()) ensureFeed();
}

async function populateShortShelf(day, homeVideos) {
  if (shortShelf.day === day) return;
  const shelf = { day, items: [] };
  shortShelf = shelf;
  const fallback = homeVideos.filter(video => video.duration > 0 && video.duration <= 180);
  try {
    const { items } = await loadDailyFeed("shorts", day);
    shelf.items = items.length ? items : fallback;
  } catch {
    shelf.items = fallback;
    if (!fallback.length && shortShelf === shelf) shortShelf.day = null;
  }
  shelf.items = rotateHomeRecommendations(shelf.items, day, "shorts").map(video => ({ ...video, isShort: true }));
  if (shortShelf === shelf && view === "home" && youtube.day === day) render();
}

async function populateSearchChannel(query, request) {
  try {
    const known = exactSuggestedChannel(query);
    const candidate = known || rankChannelMatches((await searchYouTubeMatches(query, request.signal, true)).channels, query)[0];
    if (!candidate || youtube.request !== request) return;
    youtube.feature = { channel: candidate, latest: [] };
    render();
    const channel = await getYouTubeChannel(candidate.id, request.signal);
    if (youtube.request !== request) return;
    youtube.feature.channel = channel;
    render();
    const result = await getChannelUploads(channel, "", request.signal, 3);
    if (youtube.request !== request) return;
    const latest = await withVideoStats(result.items, request.signal);
    if (youtube.request !== request) return;
    youtube.feature.latest = latest;
    render();
  } catch {
    // Video search can still succeed when the channel lookup is unavailable.
  }
}

async function searchYouTube(query, more = false, live = false, showChannel = false, topic = null) {
  if (more && youtube.request) return;
  if (more && youtube.day !== null && youtube.day !== feedDay()) {
    ensureFeed();
    return;
  }
  if (more && youtube.remaining.length) {
    youtube.items.push(...youtube.remaining);
    youtube.remaining = [];
    render();
    return;
  }
  if (more && !youtube.next) return;
  youtube.request?.abort();
  const request = new AbortController();
  const mode = view === "shorts" ? "shorts" : "home";
  const next = more ? youtube.next : "";
  const day = more ? youtube.day : !query && !live ? feedDay() : null;
  if (!more) youtube = { query, items: [], remaining: [], next: "", message: "", request, attempted: true, mode, live, day, topic };
  else { youtube.request = request; youtube.message = ""; }
  if (!more) saveNavigation();
  if (!hasYoutubeAccess()) {
    youtube.request = null;
    youtube.attempted = false;
    youtube.message = "Cần YouTube Data API key. Thêm danh sách trong Cài đặt.";
    render();
    return;
  }
  render();
  const channelRequest = showChannel && mode === "home" && query.length >= 2 && query.length <= 160 ?
    populateSearchChannel(query, request) : null;
  try {
    const result = youtube.topic ? await getYouTubeTopicVideos(query, next, request.signal, mode === "shorts", youtube.topic) :
      day === null ? await getYouTubeVideos(query, next, request.signal, { short: mode === "shorts", live }) :
      await loadDailyFeed(mode, day, next, request.signal);
    if (youtube.request !== request) return;
    if (result.topic) youtube.topic = result.topic;
    const videos = new Map(youtube.items.map(video => [video.id, video]));
    const items = !more && mode === "home" && day !== null ? rotateHomeRecommendations(result.items, day, "popular") : result.items;
    for (const video of items) videos.set(video.id, mode === "shorts" ? { ...video, isShort: true } : video);
    const updated = [...videos.values()];
    const limit = day === null ? updated.length : youtube.items.length + 24;
    youtube.items = updated.slice(0, limit);
    youtube.remaining = updated.slice(limit);
    youtube.next = result.next;
    if (mode === "home" && day !== null && youtube.items.length) populateShortShelf(day, updated);
    if (channelRequest) render();
  } catch (error) {
    if (youtube.request === request) {
      youtube.message = error instanceof TypeError ? "Không kết nối được YouTube. Kiểm tra mạng rồi thử lại." : error.message;
    }
  } finally {
    if (channelRequest) await channelRequest;
    if (youtube.request === request) {
      youtube.request = null;
      render();
    }
  }
}

function parseLink(value) {
  if (value.length > 4096) return null;
  let url;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  const host = url.hostname;
  const segments = url.pathname.split("/").filter(Boolean);
  const youtubeHost = ["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"].includes(host);
  if (youtubeHost) {
    if (url.port) return null;
    const videoId = host === "youtu.be" ? segments[0] : url.pathname === "/watch" ?
      url.searchParams.get("v") : ["shorts", "embed", "live"].includes(segments[0]) ? segments[1] : "";
    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId || "")) return null;
    const start = url.searchParams.get("t") || url.searchParams.get("start") || "";
    const parts = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(start);
    const offset = /^\d+$/.test(start) ? Number(start) : parts ? Number(parts[1] || 0) * 3600 + Number(parts[2] || 0) * 60 + Number(parts[3] || 0) : 0;
    const seconds = Number.isSafeInteger(offset) && offset <= 86400 ? offset : 0;
    const id = `yt-${videoId}`;
    const remembered = library.saved[id]?.video || library.history[id]?.video;
    return {
      id, kind: "youtube", videoId, start: seconds,
      isShort: segments[0] === "shorts" || Boolean(remembered?.isShort),
      title: remembered?.title || `Video YouTube · ${videoId}`,
      author: remembered?.author || "YouTube", image: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      categoryId: remembered?.categoryId,
      source: `https://www.youtube.com/watch?v=${videoId}${seconds > 0 ? `&t=${seconds}s` : ""}`
    };
  }
  if (!/\.(mp4|webm|ogv|ogg|m4v|mov)$/i.test(url.pathname)) return null;
  const id = `url-${url.href}`;
  return { id, kind: "direct", title: library.saved[id]?.video.title || segments.at(-1), author: host, media: url.href, source: url.href };
}

function recordView(video) {
  if (video.kind === "local") return;
  library.history[video.id] = { video, at: Date.now() };
  writeLibrary();
  if (view === "history") render();
}

function playDirect(video) {
  const media = element("video");
  media.playsInline = true;
  media.autoplay = true;
  media.preload = "metadata";
  if (video.image) media.poster = video.image;
  media.src = video.media;
  const previous = library.progress[video.id]?.time;
  media.addEventListener("loadedmetadata", () => {
    if (previous > 0 && previous < media.duration - 3) media.currentTime = previous;
    if (activeVideo === video) byId("player-popup").hidden = !supportsPopup(media);
  }, { once: true });
  media.addEventListener("playing", () => {
    if (backgroundSource === video && backgroundPlaying) stopBackground(false);
  });
  media.addEventListener("playing", () => {
    if (activeVideo === video) recordView(video);
  }, { once: true });
  media.addEventListener("error", () => {
    if (activeVideo !== video) return;
    const status = byId("player-status");
    status.textContent = "Không phát được video này. Hãy thử lại hoặc kiểm tra nguồn video và định dạng tệp.";
    status.hidden = false;
  });
  return media;
}

function playYouTube(video, autoplay) {
  const frame = element("iframe");
  const embed = new URL(`https://www.youtube.com/embed/${video.videoId}`);
  embed.searchParams.set("autoplay", autoplay && !document.hidden ? "1" : "0");
  embed.searchParams.set("playsinline", "1");
  embed.searchParams.set("enablejsapi", "1");
  embed.searchParams.set("origin", location.origin);
  if (video.start > 0) embed.searchParams.set("start", String(video.start));
  frame.src = embed.href;
  frame.referrerPolicy = "strict-origin-when-cross-origin";
  frame.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen";
  frame.allowFullscreen = true;
  frame.title = `Trình phát YouTube — ${video.title}`;
  recordView(video);
  return frame;
}

function openVideo(video, continuation = null, automatic = false) {
  if (!activeVideo) {
    returnFocus = document.activeElement;
    returnScroll = window.scrollY;
  } else {
    saveProgress();
  }
  if (!automatic) watchMinimized = false;
  watchRoute = { depth: (watchRoute?.depth || 0) + 1, previousVideo: Boolean(activeVideo) };
  history.pushState(null, "");
  showVideo(video, continuation, "related", automatic);
}

function showVideo(video, continuation = null, tab = "related", automatic = false) {
  if (backgroundSource) stopBackground(false);
  const reuseYouTube = Boolean(continuation) && video.kind === "youtube" && playback.canLoadYouTube();
  if (reuseYouTube) {
    cancelAutoNext();
    watchNext.close();
    watchData.close();
  } else clearPlayer();
  activeVideo = video;
  byId("watch-back").setAttribute("aria-label", watchRoute.previousVideo ? "Quay lại video trước" : "Quay lại danh sách");
  setDescriptionExpanded(false);
  updateWatchVideo(video);
  const source = byId("player-source");
  source.hidden = video.kind === "youtube";
  source.textContent = video.kind === "film" ? "Phim mở" :
    video.kind === "local" ? "Tệp trên thiết bị" : video.kind === "direct" ? "Video trực tiếp" : "";
  byId("watch-link").hidden = video.kind !== "youtube";
  byId("watch-copy-status").hidden = true;
  byId("player-notice").hidden = video.kind !== "youtube";
  const credit = byId("player-credit");
  credit.replaceChildren();
  if (video.license) {
    const license = element("a", "", video.license.label);
    license.href = video.license.url;
    credit.append(`© ${video.credit} · `, license, " · Ảnh trích từ phim");
  }
  credit.hidden = !video.license;
  byId("player-details").hidden = !video.description && !video.license && video.kind !== "youtube";
  byId("watch-discussion").hidden = video.kind !== "youtube";
  byId("player-status").hidden = true;
  byId("player-save").hidden = video.kind === "local";
  byId("player-share").hidden = video.kind !== "youtube";
  const external = byId("player-open-youtube");
  external.hidden = video.kind !== "youtube";
  if (video.kind === "youtube") external.href = `https://www.youtube.com/watch?v=${video.videoId}`;
  byId("player-background").hidden = !window.KhaiMedia || !["film", "direct"].includes(video.kind) || !video.media?.startsWith("https://");
  byId("player-stop-background").hidden = !window.KhaiMedia || !backgroundPlaying;
  setSaveButton(byId("player-save"), Boolean(library.saved[video.id]), video.title);
  function mountPlayer(autoplay = true) {
    if (reuseYouTube) {
      byId("player-frame").querySelector("iframe").title = `Trình phát YouTube — ${video.title}`;
      playback.loadYouTube(video.videoId, video.start || 0, autoplay && !document.hidden);
      recordView(video);
      return;
    }
    const media = video.kind === "youtube" ? playYouTube(video, autoplay) : playDirect(video);
    byId("player-popup").hidden = !supportsPopup(media);
    byId("player-frame").append(media);
    if (media instanceof HTMLVideoElement) media.controls = watchMinimized;
    playback.attach(media, automatic || Boolean(continuation));
  }
  watchRoute.tab = continuation?.tab || tab;
  watchNext.open(video, watchData.open(video), films, continuation, watchRoute.tab);
  render();
  saveNavigation();
  if (!watchMinimized) {
    window.scrollTo({ top: 0 });
    if (!document.hidden) byId("player-title").focus({ preventScroll: true });
  }
  if (automatic && video.kind === "youtube") {
    byId("player-popup").hidden = true;
    byId("player-toggle").disabled = false;
    pendingAutoNext = mountPlayer;
    if (document.hidden) showPlayerStatus("Video kế tiếp sẽ phát khi bạn quay lại tab.");
    waitForVisiblePlayer();
  } else mountPlayer();
}

function updateWatchAuthor(video, channel) {
  const author = video.author || (video.kind === "local" ? "Trên thiết bị" : "Khai-Youtube");
  const button = byId("player-author");
  const picture = authorAvatar(video, channel?.avatar || "");
  const info = element("span", "watch-author-info");
  info.append(element("strong", "", author));
  if (channel?.subscribers != null) info.append(element("small", "", `${number.format(channel.subscribers)} người đăng ký`));
  button.replaceChildren(picture, info);
  button.disabled = !video.channelId;
}

function updateWatchVideo(video) {
  const link = byId("watch-video-link");
  if (video.kind === "youtube") {
    link.href = `https://www.youtube.com/watch?v=${video.videoId}`;
    byId("watch-video-link-full").textContent = link.href;
    byId("watch-video-link-short").textContent = `youtu.be/${video.videoId}`;
  }
  byId("player-shell").classList.toggle("player-portrait", Boolean(video.isShort));
  byId("player-title").textContent = video.title;
  const description = byId("player-description");
  description.replaceChildren();
  for (const part of (video.description || "").split(/(\b(?:\d{1,2}:)?\d{1,2}:[0-5]\d\b)/g)) {
    if (/^\d{1,2}:(?:\d{1,2}:)?[0-5]\d$/.test(part)) {
      const jump = element("button", "chapter-link", part);
      jump.type = "button";
      jump.addEventListener("click", () => playback.seek(part.split(":").reduce((total, value) => total * 60 + Number(value), 0)));
      description.append(jump);
    } else {
      description.append(part);
    }
  }
  description.hidden = !video.description;
  const long = (video.description?.length || 0) > 170 || (video.description?.match(/\n/g)?.length || 0) > 2;
  const toggle = byId("description-toggle");
  toggle.hidden = !long;
  description.classList.toggle("description-collapsed", long && toggle.getAttribute("aria-expanded") !== "true");
  const detailsTitle = byId("player-details-title");
  const views = video.views == null ? "" : `${number.format(video.views)} lượt xem`;
  const published = Date.parse(video.publishedAt);
  detailsTitle.textContent = views;
  if (Number.isFinite(published)) {
    const time = element("time", "", `${publishTime.format(published)} – ${publishDate.format(published)}`);
    time.dateTime = new Date(published).toISOString();
    detailsTitle.append(views ? " · " : "", time);
  } else if (video.date) detailsTitle.append(views ? " · " : "", video.date);
  if (!detailsTitle.textContent) detailsTitle.textContent = "Mô tả video";
  const likes = byId("player-likes");
  likes.hidden = video.likes == null;
  likes.textContent = video.likes == null ? "" : `${number.format(video.likes)} lượt thích`;
  updateWatchAuthor(video);
  renderWatchActions(video);
}

function setDescriptionExpanded(expanded) {
  const toggle = byId("description-toggle");
  byId("description-toggle-label").textContent = expanded ? "Ẩn bớt" : "Xem thêm";
  toggle.setAttribute("aria-expanded", String(expanded));
  byId("player-description").classList.toggle("description-collapsed", !expanded && !toggle.hidden);
}

function renderWatchActions(video) {
  const reaction = library.reactions[video.id];
  byId("watch-reactions").hidden = video.kind !== "youtube";
  byId("player-like").setAttribute("aria-pressed", String(reaction === "like"));
  byId("player-dislike").setAttribute("aria-pressed", String(reaction === "dislike"));
  const follow = byId("player-follow");
  follow.hidden = video.kind !== "youtube" || !video.channelId;
  const followed = Boolean(video.channelId && library.followed[video.channelId]);
  follow.setAttribute("aria-pressed", String(followed));
  follow.textContent = followed ? "Đang theo dõi" : "Theo dõi";
}

function openChannel(video) {
  if (!video?.channelId) return;
  if (view === "channel" && displayedChannel?.channelId === video.channelId) {
    browseFromWatch(() => { render(); saveNavigation(); });
    return;
  }
  channelBack = {
    view, video: watchMinimized ? null : activeVideo, scroll: window.scrollY, query: search.value,
    channel: view === "channel" ? displayedChannel : null, previous: view === "channel" ? channelBack : null
  };
  browseFromWatch(() => {
    view = "channel";
    displayedChannel = { channelId: video.channelId, author: video.author };
    closeSuggestions();
    render();
    channelPage.open(video.channelId, video.author);
    saveNavigation();
    window.scrollTo({ top: 0 });
    byId("channel-title").focus({ preventScroll: true });
  });
}

function backFromChannel() {
  if (!channelBack) { setView("home"); return; }
  const previous = channelBack;
  channelBack = previous.previous;
  displayedChannel = previous.channel;
  channelPage.close();
  view = previous.view;
  search.value = previous.query;
  render();
  if (displayedChannel) channelPage.open(displayedChannel.channelId, displayedChannel.author, displayedChannel.selection);
  saveNavigation();
  if (previous.video) {
    if (previous.video.id === activeVideo?.id) expandWatch();
    else openVideo(previous.video);
    return;
  }
  window.scrollTo({ top: previous.scroll });
  byId(view === "channel" ? "channel-title" : "section-title").focus({ preventScroll: true });
  ensureFeed();
}

function makeNextRow(video) {
  const row = element("article", video.isShort ? "next-row next-portrait" : "next-row");
  function choose() {
    const continuation = watchNext.next(video.id)?.continuation;
    openVideo(video, autoNext || continuation?.tab === "all" ? continuation : null);
  }
  const button = element("button", "next-play");
  button.type = "button";
  button.setAttribute("aria-label", `Phát ${video.title}`);
  button.append(makeThumbnail(video));
  button.addEventListener("click", choose);
  const details = element("span");
  const title = element("button", "next-title", video.title);
  title.type = "button";
  title.addEventListener("click", choose);
  details.append(title);
  if (video.channelId) {
    const link = channelButton(video, authorAvatar(video), "next-channel");
    link.append(element("span", "", video.author || "YouTube"));
    details.append(link);
  } else {
    details.append(element("small", "", video.author));
  }
  const metadata = videoMetadata(video, "small", "next-meta");
  if (metadata) details.append(metadata);
  row.append(button, details);
  return row;
}

function saveProgress() {
  const player = byId("player-frame").querySelector("video");
  if (activeVideo && activeVideo.kind !== "local" && player && Number.isFinite(player.duration) && player.currentTime > 0) {
    library.progress[activeVideo.id] = { time: player.currentTime, total: player.duration };
    writeLibrary();
  }
}

function clearPlayer() {
  cancelAutoNext();
  const frame = byId("player-frame");
  playback.detach();
  watchNext.close();
  watchData.close();
  frame.replaceChildren();
}

function hideWatch(restorePosition) {
  if (!activeVideo) return;
  saveProgress();
  clearPlayer();
  activeVideo = null;
  watchMinimized = false;
  watchRoute = null;
  byId("shell").classList.remove("watch-rail-open");
  render();
  if (!restorePosition) return;
  window.scrollTo({ top: returnScroll });
  const restored = returnFocus?.isConnected ? returnFocus :
    Array.from(byId("cards").querySelectorAll(".card-play")).find(button => button.dataset.video === returnFocus?.dataset.video);
  (restored || byId(view === "settings" ? "settings-title" : view === "channel" ? "channel-title" : "section-title")).focus({ preventScroll: true });
}

function leaveWatch(then = null) {
  if (!activeVideo) {
    then?.();
    return;
  }
  if (watchRoute?.depth > 0) {
    afterWatch = then;
    if (!closingWatch) {
      closingWatch = true;
      history.go(then ? -watchRoute.depth : -1);
    }
    return;
  }
  hideWatch(!then);
  saveNavigation();
  then?.();
}

const miniPlayerKey = "khaiyoutube.mini-player";
const miniToggle = byId("mini-player-toggle");
let miniEnabled = readStored(miniPlayerKey) !== "false";
miniToggle.setAttribute("aria-checked", String(miniEnabled));
miniToggle.addEventListener("click", () => {
  miniEnabled = !miniEnabled;
  miniToggle.setAttribute("aria-checked", String(miniEnabled));
  try { localStorage.setItem(miniPlayerKey, String(miniEnabled)); } catch {}
});

function browseFromWatch(navigate) {
  if (!miniEnabled) {
    leaveWatch(navigate);
    return;
  }
  if (activeVideo && !watchMinimized) {
    playback.exitExpanded();
    watchMinimized = true;
  }
  navigate();
}

function expandWatch() {
  watchMinimized = false;
  render();
  saveNavigation();
  window.scrollTo({ top: 0 });
  byId("player-title").focus({ preventScroll: true });
}

byId("mini-player-expand").addEventListener("click", expandWatch);
byId("mini-player-close").addEventListener("click", () => {
  hideWatch(false);
  saveNavigation();
  byId(view === "settings" ? "settings-title" : view === "channel" ? "channel-title" : "section-title").focus({ preventScroll: true });
});

window.addEventListener("popstate", event => {
  closingWatch = false;
  const callback = afterWatch;
  afterWatch = null;
  if (!callback && event.state?.khaiRoute?.watch) {
    restoreNavigation(event.state.khaiRoute);
    return;
  }
  hideWatch(!callback);
  callback?.();
});
window.addEventListener("pagehide", saveProgress);
byId("player-save").addEventListener("click", () => { if (activeVideo) toggleSave(activeVideo); });
byId("watch-back").addEventListener("click", () => leaveWatch());
byId("description-toggle").addEventListener("click", event => {
  setDescriptionExpanded(event.currentTarget.getAttribute("aria-expanded") !== "true");
});
byId("jump-to-comments").addEventListener("click", () => {
  const heading = byId("comments-title");
  heading.scrollIntoView({ block: "start" });
  heading.focus({ preventScroll: true });
});
for (const reaction of ["like", "dislike"]) {
  byId(`player-${reaction}`).addEventListener("click", () => {
    if (!activeVideo) return;
    if (library.reactions[activeVideo.id] === reaction) delete library.reactions[activeVideo.id];
    else library.reactions[activeVideo.id] = reaction;
    writeLibrary();
    render();
  });
}
byId("player-follow").addEventListener("click", () => {
  if (!activeVideo?.channelId) return;
  const id = activeVideo.channelId;
  if (library.followed[id]) delete library.followed[id];
  else library.followed[id] = true;
  writeLibrary();
  render();
});
byId("player-author").addEventListener("click", () => openChannel(activeVideo));
byId("watch-copy-link").addEventListener("click", async () => {
  const video = activeVideo;
  if (!video?.videoId) return;
  const link = byId("watch-video-link").href;
  let message = "Đã sao chép liên kết.";
  try {
    await navigator.clipboard.writeText(link);
  } catch {
    message = "Chọn liên kết để sao chép thủ công.";
  }
  if (activeVideo !== video) return;
  const status = byId("watch-copy-status");
  status.textContent = message;
  status.hidden = false;
});
byId("player-share").addEventListener("click", async () => {
  if (!activeVideo?.videoId) return;
  const shared = new URL(window.KhaiIdentity ? publicSiteUrl : location.href);
  shared.searchParams.delete("channel");
  shared.searchParams.set("v", activeVideo.videoId);
  if (activeVideo.isShort) shared.searchParams.set("short", "1");
  else shared.searchParams.delete("short");
  try {
    await navigator.clipboard.writeText(shared.href);
    showPlayerStatus("Đã sao chép liên kết xem trong Khai-Youtube.");
  } catch {
    showPlayerStatus(shared.href);
  }
});

document.querySelectorAll("[data-view]").forEach(button => button.addEventListener("click", () => setView(button.dataset.view)));
document.querySelectorAll("[data-close]").forEach(button => button.addEventListener("click", () => button.closest("dialog").close()));
byId("open-api-settings").addEventListener("click", () => setView("settings"));
byId("settings-account").addEventListener("click", () => byId("account-button").click());
function updateNavigationButton() {
  const shell = byId("shell");
  const expanded = activeVideo && !watchMinimized ? shell.classList.contains("watch-rail-open") : !shell.classList.contains("compact");
  const button = byId("menu-button");
  button.setAttribute("aria-expanded", String(expanded));
  button.setAttribute("aria-label", expanded ? "Thu gọn thanh điều hướng" : "Mở rộng thanh điều hướng");
}

byId("menu-button").addEventListener("click", () => {
  byId("shell").classList.toggle(activeVideo && !watchMinimized ? "watch-rail-open" : "compact");
  updateNavigationButton();
});
document.querySelectorAll("[data-topic]").forEach(button => button.addEventListener("click", () => selectTopic(button)));
byId("youtube-more").addEventListener("click", () => searchYouTube(youtube.query, true, youtube.live));
document.querySelectorAll("[data-help]").forEach(button => {
  button.addEventListener("click", () => byId("help-dialog").showModal());
});

fetch(new URL("./version.json", import.meta.url)).then(response => {
  if (response.ok) return response.json();
}).then(release => {
  if (!release?.version) return;
  for (const label of document.querySelectorAll("[data-about-label]")) {
    label.textContent = `Thông tin v${release.version}`;
  }
}).catch(() => {});
search.addEventListener("input", () => { if (view === "saved" || view === "history") render(); });
byId("search-form").addEventListener("submit", event => {
  event.preventDefault();
  const query = search.value.trim();
  const video = parseLink(query);
  if (video) {
    search.value = youtube.mode === view ? youtube.query : "";
    render();
    openVideo(video);
    return;
  }
  browseFromWatch(() => {
    if (view !== "shorts") {
      if (view === "channel") {
        channelPage.close();
        displayedChannel = null;
        channelBack = null;
      }
      view = "home";
    }
    search.value = query;
    rememberSearch(query);
    searchYouTube(query, false, false, true);
  });
});
document.addEventListener("keydown", event => {
  if (event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey &&
      !document.querySelector("dialog[open]") && !event.target.closest("input,textarea,[contenteditable]")) {
    event.preventDefault();
    search.focus();
  }
});

window.khaiBack = () => {
  const dialog = document.querySelector("dialog[open]");
  if (dialog) { dialog.close(); return true; }
  if (playback.exitExpanded()) return true;
  if (activeVideo && !watchMinimized) { leaveWatch(); return true; }
  if (view === "channel") { backFromChannel(); return true; }
  if (view !== "home" || search.value) { setView("home"); return true; }
  if (watchMinimized) { byId("mini-player-close").click(); return true; }
  return false;
};

function showPlayerStatus(message) {
  const status = byId("player-status");
  status.textContent = message;
  status.hidden = !message;
}

const autoNextKey = "khaiyoutube.autoplay-next";
let autoNext = false;
try { autoNext = localStorage.getItem(autoNextKey) === "true"; } catch {}
const autoNextControls = document.querySelectorAll("[data-autoplay-next]");
let pendingAutoNext = null;
const autoplayObserver = new IntersectionObserver(([entry]) => {
  if (!pendingAutoNext || document.hidden || entry.intersectionRatio <= 0.5) return;
  mountPendingPlayer(true);
}, { threshold: 0.500001 });

function cancelAutoNext() {
  pendingAutoNext = null;
  autoplayObserver.disconnect();
}

function mountPendingPlayer(autoplay) {
  const mount = pendingAutoNext;
  cancelAutoNext();
  if (!mount) return;
  showPlayerStatus("");
  mount(autoplay);
}

function waitForVisiblePlayer() {
  autoplayObserver.disconnect();
  if (pendingAutoNext && !document.hidden) autoplayObserver.observe(byId("player-frame"));
}

document.addEventListener("visibilitychange", waitForVisiblePlayer);
byId("player-toggle").addEventListener("click", event => {
  if (!pendingAutoNext) return;
  event.stopImmediatePropagation();
  mountPendingPlayer(true);
}, { capture: true });

function updateAutoNext() {
  autoNextControls.forEach(button => button.setAttribute("aria-checked", String(autoNext)));
}
autoNextControls.forEach(button => button.addEventListener("click", () => {
  autoNext = !autoNext;
  if (!autoNext) mountPendingPlayer(false);
  try { localStorage.setItem(autoNextKey, String(autoNext)); } catch {}
  updateAutoNext();
}));
updateAutoNext();

let advancingVideo = null;
async function playNextVideo(automatic = false) {
  if (!activeVideo || closingWatch) return;
  const video = activeVideo;
  if (advancingVideo === video) return;
  let next = watchNext.next();
  if (!next) {
    advancingVideo = video;
    showPlayerStatus("Đang tìm video kế tiếp…");
    try {
      next = await watchNext.fetchNext();
    } finally {
      if (advancingVideo === video) advancingVideo = null;
    }
    if (activeVideo !== video || closingWatch || (automatic && !autoNext)) return;
  }
  if (next) openVideo(next.video, next.continuation, automatic);
  else showPlayerStatus("Đã đến cuối danh sách xem tiếp.");
}

byId("player-next-video").addEventListener("click", () => playNextVideo());
const playback = setupPlayback(showPlayerStatus, () => {
  if (!autoNext || !activeVideo || closingWatch) return;
  if (activeVideo.kind === "youtube" || !document.hidden || document.documentElement.classList.contains("native-pip")) {
    playNextVideo(true);
  }
});

function supportsPopup(media) {
  return media instanceof HTMLVideoElement && Boolean(window.KhaiMedia ||
    (document.pictureInPictureEnabled && media.requestPictureInPicture) ||
    media.webkitSupportsPresentationMode?.("picture-in-picture"));
}

byId("player-popup").addEventListener("click", async () => {
  const media = byId("player-frame").querySelector("video");
  if (!supportsPopup(media)) return;
  try {
    if (window.KhaiMedia) {
      if (backgroundSource) {
        stopBackground(false);
        media.play().catch(() => {});
      }
      window.KhaiMedia.postMessage(JSON.stringify({ action: "pip", width: media.videoWidth, height: media.videoHeight }));
    } else if (document.pictureInPictureElement === media) {
      await document.exitPictureInPicture();
    } else if (document.pictureInPictureEnabled && media.requestPictureInPicture) {
      await media.requestPictureInPicture();
    } else {
      media.webkitSetPresentationMode(media.webkitPresentationMode === "picture-in-picture" ? "inline" : "picture-in-picture");
    }
  } catch {
    showPlayerStatus("Cửa sổ nổi chưa mở được. Hãy phát video rồi thử lại.");
  }
});

let backgroundPlaying = false;
let backgroundSource = null;
let backgroundSession = 0;
function stopBackground(showMessage) {
  if (!window.KhaiMedia) return;
  backgroundSource = null;
  backgroundPlaying = false;
  byId("player-background").disabled = false;
  byId("player-stop-background").hidden = true;
  const session = ++backgroundSession;
  window.KhaiMedia.postMessage(JSON.stringify({ action: "stop", session: showMessage ? session : 0 }));
}

if (window.KhaiMedia) {
  window.KhaiMedia.onmessage = event => {
    const result = JSON.parse(event.data);
    if (result.type === "pip") {
      if (!result.open && activeVideo) showPlayerStatus("Thiết bị chưa mở được cửa sổ nổi cho Khai-Youtube.");
      return;
    }
    if (result.session !== backgroundSession) return;
    backgroundPlaying = Boolean(result.started);
    if (!backgroundPlaying) backgroundSource = null;
    byId("player-background").disabled = backgroundPlaying;
    byId("player-stop-background").hidden = !backgroundPlaying;
    if (backgroundPlaying && activeVideo === backgroundSource) byId("player-frame").querySelector("video")?.pause();
    if (activeVideo) showPlayerStatus(result.message);
  };
  byId("player-background").addEventListener("click", () => {
    const video = byId("player-frame").querySelector("video");
    if (!video || !activeVideo) return;
    backgroundSource = activeVideo;
    byId("player-background").disabled = true;
    byId("player-stop-background").hidden = false;
    showPlayerStatus("Đang chuyển sang phát nền…");
    window.KhaiMedia.postMessage(JSON.stringify({
      action: "start", session: ++backgroundSession, url: activeVideo.media, title: activeVideo.title, time: video.currentTime
    }));
  });
  byId("player-stop-background").addEventListener("click", () => stopBackground(true));
}
const enterKeySettings = setupYoutubeSettings(() => {
  youtube.message = "";
  if (!youtube.items.length) youtube.attempted = false;
  render();
}, tab => {
  settingsTab = tab;
  saveNavigation();
});
const watchData = setupWatchData((video, details) => {
  if (video !== activeVideo) return;
  Object.assign(video, details, { start: video.start, isShort: video.isShort || details.isShort });
  if (library.history[video.id]?.video === video) writeLibrary();
  updateWatchVideo(video);
}, (video, channel) => { if (video === activeVideo) updateWatchAuthor(video, channel); }, openChannel);
const watchNext = setupWatchNext(makeNextRow, () => library, discovery => [
  ...(!discovery || (youtube.mode === "home" && !youtube.query && !youtube.live) ? youtube.items : []),
  ...shortShelf.items
], tab => {
  watchRoute.tab = tab;
  saveNavigation();
});
const channelPage = setupChannelPage(makeCard, backFromChannel,
  id => Boolean(library.followed[id]),
  id => {
    if (library.followed[id]) delete library.followed[id];
    else library.followed[id] = true;
    writeLibrary();
    return Boolean(library.followed[id]);
  }, selection => {
    displayedChannel.selection = selection;
    saveNavigation();
  });
const { close: closeSuggestions, exactChannel: exactSuggestedChannel } =
  setupSearchSuggestions(search, byId("search-form"), byId("search-suggestions"), {
    getVideos: () => [...youtube.items, ...shortShelf.items],
    normalize: searchable,
    openChannel: channel => openChannel({ channelId: channel.id, author: channel.name }),
    channelAvatar: channel => authorAvatar({ channelId: channel.id, author: channel.name }, channel.avatar || undefined)
  });

setupIdentity(user => {
  profile = user ? `google.${user.sub}` : "guest";
  library = readLibrary(profile);
  render();
});
restoreNavigation(history.state?.khaiRoute);
document.addEventListener("visibilitychange", refreshDailyFeed);
window.addEventListener("pageshow", refreshDailyFeed);
window.setInterval(refreshDailyFeed, 60000);
