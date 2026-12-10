import { getChannelUploads, getUploadsPlaylists, getYouTubeVideos, hasYoutubeAccess, withVideoStats } from "./youtube.js";

const stopWords = new Set("cach cua cho cung bang nhung mot cac va tren trong voi khi nay noi dung video clip tap phan full official the and from with this that your you".split(" "));
const recentUploadAge = 7 * 24 * 60 * 60 * 1000;
const allPageSize = 12;

function key(text) {
  return text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d");
}

function topicWords(text) {
  return new Set((key(text).match(/[\p{L}\p{N}]+/gu) || []).filter(word => word.length > 2 && !stopWords.has(word)));
}

export function relatedQuery(video) {
  const title = (video.title || "").trim();
  if (!title || title === `Video YouTube · ${video.videoId}`) return "";
  const parts = title.split(/\s*[|｜]\s*|\s+[–—-]\s+/u);
  const cleanHeading = parts[0]
    .replace(/\[(?:official|vietsub|lyrics|mv|hd|4k|tập\s*\d+)[^\]]*\]/gi, " ")
    .replace(/#[\p{L}\p{N}_]+/gu, " ").trim();
  const heading = topicWords(cleanHeading).size < 2 && parts[1] ?
    [cleanHeading, parts[1]].filter(Boolean).join(" ") : cleanHeading || title;
  const titleWords = topicWords(heading);
  const tag = (video.tags || []).find(value => {
    const words = topicWords(value);
    return words.size >= 2 && words.size <= 5 && value.length <= 45 && [...words].every(word => titleWords.has(word));
  });
  const phrase = heading.split(/\s+/u).slice(0, 10).join(" ");
  return tag && heading.split(/\s+/u).length > 9 ? tag : Array.from(phrase).slice(0, 100).join("");
}

function titleGroup(video) {
  const [heading] = key(video.title || "").replace(/\[[^\]]*\]/gu, " ").split(/[|｜(]|\s+[–—-]\s+/u);
  const words = heading.match(/[a-z0-9]+/g) || [];
  const group = words.slice(0, 4).join(" ");
  return words.length >= 2 && group.length >= 9 ? group : "";
}

function shuffle(items) {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swap]] = [shuffled[swap], shuffled[index]];
  }
  return shuffled;
}

function mixChannels(items, video) {
  const groups = new Map();
  for (const item of items) {
    if (item.id === video.id || !item.channelId) continue;
    if (!groups.has(item.channelId)) groups.set(item.channelId, []);
    groups.get(item.channelId).push(item);
  }
  const owner = groups.get(video.channelId);
  if (owner) {
    groups.delete(video.channelId);
    groups.set(video.channelId, owner);
  }
  const mixed = [];
  while (groups.size) {
    for (const [id, group] of groups) {
      mixed.push(group.shift());
      if (!group.length) groups.delete(id);
    }
  }
  return mixed;
}

function merge(items, currentId) {
  const unique = new Map();
  for (const item of items) if (item.id !== currentId && !unique.has(item.id)) unique.set(item.id, item);
  return [...unique.values()];
}

function personalInterests(library) {
  const watched = Object.values(library.history).sort((a, b) => b.at - a.at).slice(0, 15);
  const saved = Object.values(library.saved).sort((a, b) => b.at - a.at).slice(0, 15);
  const categories = new Map();
  const channels = new Map();
  for (const { video } of [...watched, ...saved]) {
    const reaction = library.reactions[video.id];
    if (reaction === "dislike") continue;
    const weight = reaction === "like" ? 3 : 1;
    if (video.categoryId) categories.set(video.categoryId, (categories.get(video.categoryId) || 0) + weight);
    if (video.channelId) channels.set(video.channelId, (channels.get(video.channelId) || 0) + weight);
  }
  return { categories, channels };
}

function personalVideos(items, library) {
  const { categories, channels } = personalInterests(library);
  const now = Date.now();
  const score = video => (library.followed[video.channelId] ? 4 : 0) +
    (categories.get(video.categoryId) || 0) + (channels.get(video.channelId) || 0);
  return items.filter(video => !library.history[video.id] && library.reactions[video.id] !== "dislike")
    .map(video => {
      const published = Date.parse(video.publishedAt);
      const recent = library.followed[video.channelId] && published <= now && published >= now - recentUploadAge;
      return { video, published: recent ? published : 0, score: score(video) };
    })
    .sort((a, b) => b.published - a.published || b.score - a.score).map(entry => entry.video);
}

function landscapeFirst(items) {
  return items.filter(item => !item.isShort).concat(items.filter(item => item.isShort));
}

function distinctTitles(items, video, excludedTitles = []) {
  const seen = new Set(excludedTitles);
  seen.add(titleGroup(video));
  return items.filter(item => {
    const group = titleGroup(item);
    if (!group) return true;
    if (seen.has(group)) return false;
    seen.add(group);
    return true;
  });
}

async function discoveryPage(feed, signal) {
  const category = { categoryId: feed.categoryId, maxResults: 50 };
  if (feed.mode === "chart") {
    try {
      const result = await getYouTubeVideos("", feed.next, signal, category);
      if (result.items.length || result.next) return result;
    } catch (error) {
      if (error.code !== "unavailable") throw error;
    }
    feed.mode = "recent";
    feed.next = "";
  }
  if (feed.mode === "recent") {
    feed.since ||= new Date(Date.now() - 30 * 86400000).toISOString();
    try {
      const result = await getYouTubeVideos("", feed.next, signal, { ...category, order: "viewCount", publishedAfter: feed.since });
      if (result.items.length || result.next) return result;
    } catch (error) {
      if (!["quota", "unavailable"].includes(error.code)) throw error;
    }
    feed.mode = "popular";
    feed.next = "";
  }
  return getYouTubeVideos("", feed.next, signal, { maxResults: 50 });
}

export function setupWatchNext(makeRow, getLibrary, getCandidateVideos, onTabChange = () => {}) {
  const byId = id => document.getElementById(id);
  const container = byId("watch-next");
  const controls = byId("next-filters");
  const tabs = [...controls.querySelectorAll("[data-next-tab]")];
  const list = byId("next-list");
  const message = byId("next-status");
  const more = byId("next-more");
  const followedUploads = new Map();
  let current;

  function quotaSuggestions(watch) {
    const words = topicWords([watch.video.title, ...(watch.video.tags || [])].join(" "));
    const related = getCandidateVideos().filter(item => item.kind === "youtube" &&
      [...topicWords(item.title)].some(word => words.has(word)));
    const items = merge([...related, ...watch.channel.items], watch.video.id);
    return landscapeFirst(items).slice(0, 30);
  }

  function visibleItems(watch) {
    if (watch.tab === "all") {
      const all = watch.all;
      const items = landscapeFirst(all.items.filter(item => !all.excluded.has(item.id)));
      return distinctTitles(items, watch.video, all.excludedTitles);
    }
    if (watch.queue?.tab === watch.tab) return landscapeFirst(watch.queue.items);
    if (watch.tab === "local") return watch.local;
    if (watch.tab === "personal") {
      const { personal, channel, all, video } = watch;
      const library = getLibrary();
      const now = Date.now();
      const recent = Object.keys(library.followed).filter(id => library.followed[id])
        .flatMap(id => followedUploads.get(id)?.items || []).filter(item => {
          const published = Date.parse(item.publishedAt);
          return published <= now && published >= now - recentUploadAge;
        });
      const candidates = merge([...recent, ...personal.items, ...channel.items, ...all.items, ...getCandidateVideos(true)], video.id);
      return distinctTitles(landscapeFirst(personalVideos(candidates, library)), video).slice(0, 15);
    }
    const suggestions = watch[watch.tab];
    return suggestions.quota && !suggestions.items.length ? quotaSuggestions(watch) : landscapeFirst(suggestions.items);
  }

  function render() {
    if (!current) return;
    const { tab, video, related, channel, all, personal, queue } = current;
    const items = visibleItems(current);
    if (tab === "local") {
      container.hidden = !items.length && !queue;
      message.textContent = "Đã đến cuối danh sách xem tiếp.";
      message.hidden = items.length > 0 || !queue;
      list.replaceChildren(...items.map(makeRow));
      return;
    }
    const carried = tab !== "all" && queue?.tab === tab;
    const visibleData = tab === "channel" ? channel : tab === "all" ? all : tab === "personal" ? personal : related;
    const loading = !carried && (visibleData.loading || (tab === "personal" && current.followedLoading));
    const error = !carried && visibleData.error;
    const showingFallback = !carried && visibleData.quota && items.length && tab === "related";
    const hasKeys = hasYoutubeAccess();
    const empty = carried || (tab === "all" && queue?.tab === tab) ? "Đã đến cuối danh sách xem tiếp." : tab === "channel" ? "Chưa tìm thấy video công khai khác của kênh." :
      tab === "personal" ? "Chưa có thêm video theo lịch sử và danh sách đã lưu." :
      tab === "all" ? "Chưa có video đề xuất." : "Chưa tìm thấy video cùng chủ đề.";
    message.textContent = showingFallback ? "Đã hết lượt tìm kiếm. Đang hiển thị video từ kênh và gợi ý đã tải." :
      !items.length && loading ? "Đang tải video…" :
      (items.length && (tab === "personal" || tab === "all") ? "" : error) ||
      (items.length ? "" : hasKeys || carried ? empty : "Thêm YouTube API key trong Cài đặt để tải video xem tiếp.");
    message.hidden = !message.textContent;
    const author = video.author && video.author !== "YouTube" ? `Của ${video.author}` : "Của chủ kênh";
    const label = byId("next-channel-label");
    label.textContent = author;
    label.parentElement.title = author;
    tabs.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.nextTab === tab)));
    const page = tab === "all" ? items.slice(0, all.limit) : items;
    const rows = page.map(makeRow);
    const portraitStart = page.findIndex(item => item.isShort);
    if (portraitStart > 0) {
      const heading = document.createElement("h3");
      heading.className = "next-format-heading";
      heading.textContent = "Video dọc";
      rows.splice(portraitStart, 0, heading);
    }
    list.replaceChildren(...rows);
    const canLoad = Boolean(visibleData.next || error || (tab === "all" && all.mode && all.mode !== "popular"));
    more.hidden = carried || tab === "personal" || (!(tab === "all" && items.length > all.limit) && !(hasKeys && canLoad));
    more.disabled = loading;
    more.textContent = loading ? "Đang tải…" : error && !(tab === "all" && items.length > all.limit) ? "Thử lại" :
      tab === "channel" ? "Tải thêm video của kênh" : "Xem thêm";
  }

  function loadDiscovery(watch, feed, append = false) {
    if (feed.loading || (feed.loaded && !append)) return feed.loading;
    feed.loading = Promise.resolve().then(() => requestDiscovery(watch, feed, append));
    return feed.loading;
  }

  async function requestDiscovery(watch, feed, append) {
    const retry = Boolean(feed.error);
    feed.error = "";
    render();
    try {
      const details = await watch.source?.details;
      if (current !== watch) return;
      if (!feed.mode) {
        const preferences = feed === watch.personal ? [...personalInterests(getLibrary()).categories] : [];
        preferences.sort((a, b) => b[1] - a[1]);
        feed.categoryId = preferences[0]?.[0] || details?.categoryId || watch.video.categoryId || "";
        feed.mode = feed.categoryId ? "chart" : "popular";
      } else if (append && !retry && !feed.next) {
        feed.mode = feed.mode === "chart" ? "recent" : "popular";
      }
      const result = await discoveryPage(feed, watch.controller.signal);
      if (current !== watch) return;
      const items = mixChannels(shuffle(result.items), watch.video);
      feed.items = merge([...feed.items, ...items], watch.video.id);
      feed.next = result.next;
      feed.loaded = true;
    } catch (error) {
      if (current !== watch) return;
      feed.error = error.message;
      const cached = mixChannels(shuffle(getCandidateVideos(true)), watch.video);
      feed.items = merge([...feed.items, ...cached], watch.video.id);
    } finally {
      feed.loading = false;
      if (current === watch) render();
    }
  }

  async function loadSuggestions(watch, append = false) {
    const suggestions = watch.related;
    if (suggestions.loading || (suggestions.loaded && !append)) return;
    suggestions.loading = true;
    suggestions.error = "";
    render();
    try {
      const details = await watch.source?.details;
      if (current !== watch) return;
      const video = details || watch.video;
      const query = relatedQuery(video);
      if (query) {
        const result = await getYouTubeVideos(query, suggestions.next, watch.controller.signal, { maxResults: 30 });
        suggestions.next = result.next;
        suggestions.items = merge([...suggestions.items, ...result.items], watch.video.id);
      }
      suggestions.loaded = true;
      suggestions.quota = false;
    } catch (error) {
      suggestions.error = error.message;
      if (current === watch && error.code === "quota" && !suggestions.items.length) {
        suggestions.quota = true;
        await loadChannel(watch);
      }
    } finally {
      suggestions.loading = false;
      if (current === watch) render();
    }
  }

  async function loadChannel(watch, append = false) {
    const channel = watch.channel;
    if (channel.loading || (!append && channel.loaded)) return;
    channel.loading = true;
    channel.error = "";
    render();
    try {
      const owner = await watch.source?.channel();
      if (current !== watch) return;
      if (owner) {
        const result = await getChannelUploads(owner, append ? channel.next : "", watch.controller.signal, 10);
        const items = await withVideoStats(result.items, watch.controller.signal);
        channel.items = merge([...channel.items, ...items], watch.video.id);
        channel.next = result.next;
      }
      channel.loaded = true;
    } catch (error) {
      channel.error = error.message;
    } finally {
      channel.loading = false;
      if (current === watch) render();
    }
  }

  async function loadFollowed(watch) {
    if (watch.followedLoading || watch.queue?.tab === "personal" || !hasYoutubeAccess()) return;
    const library = getLibrary();
    const ids = Object.keys(library.followed).filter(id => library.followed[id] &&
      /^UC[\w-]{22}$/.test(id) && !(followedUploads.get(id)?.expires > Date.now()));
    if (!ids.length) return;
    const signal = watch.controller.signal;
    watch.followedLoading = true;
    try {
      for (let start = 0; start < ids.length && !signal.aborted; start += 50) {
        const batch = ids.slice(start, start + 50);
        let channels;
        try {
          channels = await getUploadsPlaylists(batch, signal);
        } catch {
          if (!signal.aborted) batch.forEach(id => cacheUploads(id, null));
          continue;
        }
        if (signal.aborted) break;
        const available = new Set(channels.map(channel => channel.id));
        batch.filter(id => !available.has(id)).forEach(id => cacheUploads(id, []));
        for (let index = 0; index < channels.length && !signal.aborted; index += 6) {
          await Promise.all(channels.slice(index, index + 6).map(async channel => {
            let items = null;
            try {
              const result = await getChannelUploads(channel, "", signal, 15);
              const fresh = result.items.filter(item => Date.now() - Date.parse(item.publishedAt) <= recentUploadAge);
              items = await withVideoStats(fresh, signal);
            } catch {}
            if (!signal.aborted) cacheUploads(channel.id, items);
          }));
        }
        if (current === watch && watch.tab === "personal") render();
      }
    } finally {
      watch.followedLoading = false;
      if (current === watch && watch.tab === "personal") {
        loadFollowed(watch);
        render();
      }
    }
  }

  function cacheUploads(id, items) {
    const previous = followedUploads.get(id);
    followedUploads.set(id, { items: items || previous?.items || [], expires: Date.now() + (items ? 300000 : 30000) });
  }

  function select(tab) {
    if (!current) return;
    current.tab = tab;
    if ((tab === "all" || current.queue?.tab !== tab) && hasYoutubeAccess()) {
      if (tab === "channel") loadChannel(current);
      else if (tab === "all") loadDiscovery(current, current.all);
      else if (tab === "related") loadSuggestions(current);
      else if (tab === "personal") {
        loadDiscovery(current, current.personal);
        loadFollowed(current);
      }
    }
    render();
  }

  tabs.forEach(button => button.addEventListener("click", () => {
    if (!current || current.tab === button.dataset.nextTab) return;
    select(button.dataset.nextTab);
    onTabChange(current.tab);
  }));
  more.addEventListener("click", async () => {
    const watch = current;
    if (!watch) return;
    if (watch.tab === "all") {
      if (visibleItems(watch).length <= watch.all.limit) {
        await loadDiscovery(watch, watch.all, true);
      }
      if (current !== watch) return;
      watch.all.limit += allPageSize;
      render();
    } else if (watch.queue?.tab !== watch.tab) {
      if (watch.tab === "channel") loadChannel(watch, Boolean(watch.channel.next));
      else if (watch.tab === "related") loadSuggestions(watch, true);
    }
  });

  function close() {
    current?.controller?.abort();
    current = null;
  }

  function nextEntry(videoId) {
    if (!current) return null;
    const items = visibleItems(current);
    const index = videoId ? items.findIndex(item => item.id === videoId) : 0;
    if (index < 0 || !items[index]) return null;
    const continuation = { tab: current.tab, items: items.slice(index + 1) };
    if (current.tab === "all") {
      const { mode, categoryId, next, since, excluded, excludedTitles } = current.all;
      const skipped = [current.video, ...items.slice(0, index + 1)];
      continuation.all = {
        mode, categoryId, next, since,
        excluded: [...excluded, ...skipped.map(item => item.id)],
        excludedTitles: [...excludedTitles, ...skipped.map(titleGroup).filter(Boolean)]
      };
    }
    return { video: items[index], continuation };
  }

  async function fetchNext() {
    const watch = current;
    if (watch?.tab !== "all" || !hasYoutubeAccess()) return null;
    const { all } = watch;
    if (all.loading) await all.loading;
    if (current !== watch || watch.tab !== "all") return null;
    const next = nextEntry();
    if (next) return next;
    if (all.next || all.error || all.mode !== "popular") await loadDiscovery(watch, all, true);
    return current === watch && watch.tab === "all" ? nextEntry() : null;
  }

  return {
    close,
    next: nextEntry,
    fetchNext,
    refresh() {
      if (current?.tab !== "personal") return;
      loadFollowed(current);
      render();
    },
    open(video, source, localVideos, continuation, tab = continuation?.tab || "related") {
      close();
      const youtube = video.kind === "youtube";
      controls.hidden = !youtube;
      more.hidden = true;
      message.hidden = true;
      if (!youtube) {
        current = { video, tab: "local", local: merge(localVideos, video.id).slice(0, 6), queue: continuation };
        render();
        return;
      }
      container.hidden = false;
      const previous = continuation?.all;
      current = {
        video, source, controller: new AbortController(), tab: tabs.some(button => button.dataset.nextTab === tab) ? tab : "related", queue: continuation,
        all: {
          items: previous ? continuation.items : [], loading: false, loaded: Boolean(previous),
          error: "", limit: allPageSize, mode: previous?.mode, categoryId: previous?.categoryId,
          since: previous?.since, next: previous?.next || "",
          excluded: new Set(previous?.excluded), excludedTitles: new Set(previous?.excludedTitles)
        },
        personal: { items: [], loading: false, loaded: false, error: "", next: "" },
        related: { items: [], loading: false, loaded: false, error: "", next: "" },
        channel: { items: [], loading: false, loaded: false, error: "", next: "" }
      };
      select(current.tab);
    }
  };
}
