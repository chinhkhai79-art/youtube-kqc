import { readStored } from "./storage.js";
import { searchYouTubeMatches, hasYoutubeAccess } from "./youtube.js";

const recentKey = "khaiyoutube.recent-searches";
const emptyMatches = { channels: [], videos: [] };

function foldName(text) {
  return (text || "").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function channelMatchScore(channel, term) {
  const matches = [channel.name, channel.handle].map(foldName);
  if (matches.includes(term)) return 0;
  if (term.length >= 4 && matches.some(name => name.replace(/ /g, "") === term.replace(/ /g, ""))) return 1;
  if (matches.some(name => name.startsWith(term))) return 2;
  return matches.some(name => name.includes(term)) ? 3 : Infinity;
}

export function rankChannelMatches(channels, query) {
  const term = foldName(query);
  if (term.length < 2) return [];
  const unique = new Map();
  for (const channel of channels) {
    if (channel.id && channel.name && !unique.has(channel.id)) unique.set(channel.id, channel);
  }
  return Array.from(unique.values(), channel => ({ channel, score: channelMatchScore(channel, term) }))
    .filter(match => Number.isFinite(match.score)).sort((a, b) => a.score - b.score).map(match => match.channel);
}

function cacheKey(value) {
  return value.trim().replace(/\s+/g, " ").toLowerCase().normalize("NFC");
}

function recentSearches() {
  try {
    const value = JSON.parse(readStored(recentKey));
    if (Array.isArray(value)) return value.filter(item => typeof item === "string");
  } catch {}
  return [];
}

export function rememberSearch(query) {
  if (!query || query.length > 160) return;
  const next = [query, ...recentSearches().filter(item => item !== query)].slice(0, 12);
  try { localStorage.setItem(recentKey, JSON.stringify(next)); } catch {}
}

export function setupSearchSuggestions(input, form, list, { getVideos, normalize, openChannel, channelAvatar }) {
  const popup = list.parentElement;
  const actions = popup.querySelector(".suggestion-actions");
  const cache = new Map();
  const removed = new Set();
  let options = [];
  let current = -1;
  let timer;
  let pending;
  let retryAfter = 0;

  function hide() {
    popup.hidden = true;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
    current = -1;
  }

  function cancel() {
    clearTimeout(timer);
    pending?.abort();
    pending = undefined;
  }

  function close() {
    cancel();
    hide();
    removed.clear();
  }

  function choose(option) {
    close();
    if (option.channel) {
      openChannel(option.channel);
      return;
    }
    input.value = option.text;
    form.requestSubmit();
  }

  function render(value, found = emptyMatches) {
    const query = normalize(value);
    const selected = options[current]?.key;
    const videos = value ? [...found.videos, ...getVideos()] : [];
    const localChannels = videos.map(video => ({ id: video.channelId, name: video.author }));
    const channels = rankChannelMatches([...found.channels, ...localChannels], value).slice(0, 3);
    const channelOptions = channels.map(channel => ({ key: channel.id, text: channel.name, channel }));
    const recent = new Set(recentSearches().filter(text => !removed.has(normalize(text).trim())));
    const available = [...recent, ...videos.map(video => video.title)];
    const seen = new Set(channels.map(channel => normalize(channel.name)));
    const matching = [];
    const other = [];
    for (const text of available) {
      if (!text || text.length > 160) continue;
      const term = normalize(text).trim();
      if (term === query || seen.has(term) || removed.has(term)) continue;
      if (term.startsWith(query)) matching.push(text);
      else if (term.includes(query)) other.push(text);
      else continue;
      seen.add(term);
    }
    const terms = [...matching, ...other];
    if (!terms.length) terms.push(...new Set(found.videos.map(video => video.title).filter(text => !removed.has(normalize(text).trim()))));
    options = [...channelOptions, ...terms.map(text => ({ key: text, text, recent: recent.has(text) }))].slice(0, 7);
    hide();
    current = options.findIndex(option => option.key === selected);
    actions.replaceChildren();
    list.replaceChildren(...options.map((entry, index) => {
      const option = document.createElement("div");
      option.id = `search-option-${index}`;
      option.setAttribute("role", "option");
      option.setAttribute("aria-selected", String(index === current));
      if (entry.channel) {
        const title = document.createElement("span");
        title.className = "suggestion-channel-name";
        title.textContent = entry.text;
        const kind = document.createElement("span");
        kind.className = "suggestion-channel-kind";
        kind.textContent = "Kênh";
        option.classList.add("suggestion-channel");
        option.append(channelAvatar(entry.channel), title, kind);
      } else {
        option.textContent = entry.text;
      }
      if (entry.recent) {
        option.classList.add("suggestion-recent");
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "suggestion-remove";
        remove.style.gridRow = String(index + 1);
        remove.textContent = "×";
        remove.title = "Xóa khỏi lịch sử tìm kiếm";
        remove.setAttribute("aria-label", `Xóa tìm kiếm “${entry.text}”`);
        remove.addEventListener("pointerdown", event => { if (event.pointerType === "mouse") event.preventDefault(); });
        remove.addEventListener("click", () => {
          const term = normalize(entry.text).trim();
          const history = recentSearches().filter(text => normalize(text).trim() !== term);
          try { localStorage.setItem(recentKey, JSON.stringify(history)); } catch {}
          removed.add(term);
          if (document.activeElement === input) render(value, found);
          else input.focus();
        });
        actions.append(remove);
      }
      option.addEventListener("pointerdown", event => { if (event.pointerType === "mouse") event.preventDefault(); });
      option.addEventListener("click", () => choose(entry));
      return option;
    }));
    popup.hidden = !options.length;
    input.setAttribute("aria-expanded", String(Boolean(options.length)));
    if (current >= 0) input.setAttribute("aria-activedescendant", list.children[current].id);
  }

  function update(event) {
    cancel();
    const value = input.value.trim().replace(/\s+/g, " ");
    if (/^https?:\/\//i.test(value) || value.length > 160) { hide(); return; }
    const key = cacheKey(value);
    const cached = cache.get(key);
    const fresh = cached && cached.expires > Date.now();
    render(value, fresh ? cached.matches : emptyMatches);
    if (fresh || value.length < 2 || event?.isComposing || !hasYoutubeAccess() || Date.now() < retryAfter) return;

    timer = setTimeout(async () => {
      if (document.activeElement !== input) return;
      const controller = new AbortController();
      pending = controller;
      try {
        const matches = await searchYouTubeMatches(value, controller.signal);
        if (pending !== controller) return;
        cache.delete(key);
        cache.set(key, { matches, expires: Date.now() + 300000 });
        if (cache.size > 40) cache.delete(cache.keys().next().value);
        if (document.activeElement === input) render(value, matches);
      } catch {
        if (!controller.signal.aborted) retryAfter = Date.now() + 30000;
      } finally {
        if (pending === controller) pending = undefined;
      }
    }, 500);
  }

  input.addEventListener("focus", update);
  input.addEventListener("input", update);
  input.addEventListener("compositionend", update);
  form.addEventListener("focusout", event => {
    if (event.relatedTarget && !form.contains(event.relatedTarget)) close();
  });
  actions.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    input.focus();
    close();
  });
  input.addEventListener("keydown", event => {
    if (event.isComposing) return;
    if (event.key === "Escape") {
      if (!popup.hidden) event.preventDefault();
      close();
      return;
    }
    if (event.key === "Enter" && current >= 0 && !popup.hidden) {
      event.preventDefault();
      choose(options[current]);
    }
    if (!["ArrowDown", "ArrowUp"].includes(event.key)) return;
    if (popup.hidden) update();
    if (popup.hidden) return;
    event.preventDefault();
    current = current < 0 ? event.key === "ArrowDown" ? 0 : options.length - 1 :
      (current + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
    Array.from(list.children).forEach((row, index) => row.setAttribute("aria-selected", String(index === current)));
    input.setAttribute("aria-activedescendant", list.children[current].id);
  });
  document.addEventListener("pointerdown", event => { if (!form.contains(event.target)) close(); });
  window.addEventListener("blur", close);
  form.addEventListener("submit", close);
  return {
    close,
    exactChannel(query) {
      const cached = cache.get(cacheKey(query));
      if (!cached || cached.expires <= Date.now()) return undefined;
      const term = foldName(query);
      return cached.matches.channels.find(channel => channelMatchScore(channel, term) <= 1);
    }
  };
}
