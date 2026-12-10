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

function crossChannelQuery(video) {
  const query = relatedQuery(video);
  if (!query) return "";
  const author = key(video.author || "").replace(/\s+(?:official|chinh thuc)$/u, "").trim();
  const title = (video.title || query).split(/\s*[|｜]\s*|\s+[–—-]\s+/u)
    .map(part => part.trim()).find(part => part && key(part) !== author) || query;
  const titleWords = topicWords(title);
  const authorWords = topicWords(author);
  const topic = (video.tags || []).find(tag => {
    const words = topicWords(tag);
    return words.size >= 2 && words.size <= 4 && tag.length <= 48 &&
      [...words].every(word => titleWords.has(word)) && [...words].some(word => !authorWords.has(word));
  });
  const terms = title.replace(/#[\p{L}\p{N}_]+/gu, " ").trim().split(/\s+/u);
  return topic || terms.slice(0, 6).join(" ").slice(0, 100) || query;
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

function personalVideos(items, library) {
  const watched = Object.values(library.history).sort((a, b) => b.at - a.at).slice(0, 15);
  const saved = Object.values(library.saved).sort((a, b) => b.at - a.at).slice(0, 15);
  const liked = [...watched, ...saved].filter(entry => library.reactions[entry.video.id] === "like");
  const favorites = topicWords(liked.map(entry => entry.video.title).join(" "));
  const interests = topicWords([...saved, ...watched].map(entry => entry.video.title).join(" "));
  const now = Date.now();
  const score = video => (library.followed[video.channelId] ? 4 : 0) +
    [...topicWords(video.title)].reduce((total, word) => total + (favorites.has(word) ? 3 : interests.has(word) ? 1 : 0), 0);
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
    return watch.tab === "all" ? mixChannels(items, watch.video) : landscapeFirst(items).slice(0, 30);
  }

  function visibleItems(watch) {
    if (watch.tab === "all") {
      const all = watch.all;
      const items = all.quota ? merge([...all.items, ...quotaSuggestions(watch)], watch.video.id) : all.items;
      return landscapeFirst(items.filter(item => !all.excluded.has(item.id)));
    }
    if (watch.queue?.tab === watch.tab) return landscapeFirst(watch.queue.items);
    if (watch.tab === "local") return watch.local;
    if (watch.tab === "personal") {
      const { related, channel, all, video } = watch;
      const library = getLibrary();
      const now = Date.now();
      const recent = Object.keys(library.followed).filter(id => library.followed[id])
        .flatMap(id => followedUploads.get(id)?.items || []).filter(item => {
          const published = Date.parse(item.publishedAt);
          return published <= now && published >= now - recentUploadAge;
        });
      const candidates = merge([...recent, ...related.items, ...channel.items, ...all.items, ...getCandidateVideos()], video.id);
      return landscapeFirst(personalVideos(candidates, library)).slice(0, 15);
    }
    const suggestions = watch[watch.tab];
    return suggestions.quota && !suggestions.items.length ? quotaSuggestions(watch) : landscapeFirst(suggestions.items);
  }

  function render() {
    if (!current) return;
    const { tab, video, related, channel, all, queue } = current;
    const items = visibleItems(current);
    if (tab === "local") {
      container.hidden = !items.length && !queue;
      message.textContent = "Đã đến cuối danh sách xem tiếp.";
      message.hidden = items.length > 0 || !queue;
      list.replaceChildren(...items.map(makeRow));
      return;
    }
    const carried = tab !== "all" && queue?.tab === tab;
    const visibleData = tab === "channel" ? channel : tab === "all" ? all : related;
    const loading = !carried && (visibleData.loading || (tab === "personal" && current.followedLoading) ||
      (tab === "all" && all.quota && channel.loading));
    const error = !carried && visibleData.error;
    const showingFallback = !carried && visibleData.quota && items.length && tab !== "personal";
    const hasKeys = hasYoutubeAccess();
    const empty = carried || (tab === "all" && queue?.tab === tab) ? "Đã đến cuối danh sách xem tiếp." : tab === "channel" ? "Chưa tìm thấy video công khai khác của kênh." :
      tab === "personal" ? "Chưa có thêm video theo lịch sử và danh sách đã lưu." :
      "Chưa tìm thấy video cùng chủ đề.";
    message.textContent = showingFallback ? "Đã hết lượt tìm kiếm. Đang hiển thị video từ kênh và gợi ý đã tải." :
      !items.length && loading ? "Đang tải video…" :
      (items.length && tab === "personal" ? "" : error) ||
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
    const canLoad = tab === "all" && all.quota ? !channel.loaded || Boolean(channel.next || channel.error) :
      Boolean(visibleData.next || error);
    more.hidden = carried || tab === "personal" || (!(tab === "all" && items.length > all.limit) && !(hasKeys && canLoad));
    more.disabled = loading;
    more.textContent = loading ? "Đang tải…" : error && !(tab === "all" && all.quota) ? "Thử lại" :
      tab === "channel" ? "Tải thêm video của kênh" : "Xem thêm";
  }

  async function loadSuggestions(watch, mixed = false, append = false) {
    const suggestions = mixed ? watch.all : watch.related;
    if (suggestions.loading || (suggestions.loaded && !append)) return;
    suggestions.loading = true;
    suggestions.error = "";
    render();
    try {
      const details = await watch.source?.details;
      if (current !== watch) return;
      const video = details || watch.video;
      const query = suggestions.query || (mixed ? crossChannelQuery(video) : relatedQuery(video));
      if (query) {
        suggestions.query = query;
        const result = await getYouTubeVideos(query, suggestions.next, watch.controller.signal, { maxResults: 30 });
        let items = result.items;
        suggestions.next = result.next;
        const broadQuery = query.split(/\s+/u).slice(0, 3).join(" ");
        const channels = new Set(items.filter(item => item.id !== video.id && item.channelId).map(item => item.channelId));
        if (mixed && !append && channels.size < 2 && broadQuery !== query) {
          try {
            const broader = await getYouTubeVideos(broadQuery, "", watch.controller.signal, { maxResults: 30 });
            if (channels.size) items = merge([...items, ...broader.items], video.id);
            else if (broader.items.some(item => item.id !== video.id)) {
              items = broader.items;
              suggestions.query = broadQuery;
              suggestions.next = broader.next;
            }
          } catch {}
        }
        if (mixed) {
          const previous = new Set(suggestions.items.map(item => item.id));
          items = mixChannels(shuffle(items.filter(item => !previous.has(item.id))), video);
        }
        suggestions.items = merge([...suggestions.items, ...items], watch.video.id);
      }
      suggestions.loaded = true;
      suggestions.quota = false;
    } catch (error) {
      suggestions.error = error.message;
      if (current === watch && error.code === "quota" && (mixed || !suggestions.items.length)) {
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
      else if (tab === "all" || tab === "related") loadSuggestions(current, tab === "all");
      else if (tab === "personal") {
        loadSuggestions(current);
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
        if (watch.all.quota) await loadChannel(watch, Boolean(watch.channel.next || watch.channel.error));
        else await loadSuggestions(watch, true, true);
      }
      if (current !== watch) return;
      watch.all.limit += allPageSize;
      render();
    } else if (watch.queue?.tab !== watch.tab) {
      if (watch.tab === "channel") loadChannel(watch, Boolean(watch.channel.next));
      else if (watch.tab === "related") loadSuggestions(watch, false, true);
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
      const { query, next, quota, excluded } = current.all;
      continuation.all = { query, next, quota, excluded: [...excluded, current.video.id, ...items.slice(0, index + 1).map(item => item.id)] };
    }
    return { video: items[index], continuation };
  }

  return {
    close,
    next: nextEntry,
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
          error: "", limit: allPageSize, query: previous?.query || "", next: previous?.next || "",
          quota: Boolean(previous?.quota), excluded: new Set(previous?.excluded)
        },
        related: { items: [], loading: false, loaded: false, error: "", next: "" },
        channel: { items: [], loading: false, loaded: false, error: "", next: "" }
      };
      select(current.tab);
    }
  };
}
