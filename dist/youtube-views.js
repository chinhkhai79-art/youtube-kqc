import { publicSiteUrl } from "./config.js";
import { getChannelUploads, getYouTubeChannel, getYouTubeComments, getYouTubeLiveChat, getYouTubeReplies, getYouTubeVideoDetails, hasYoutubeAccess, searchChannelVideos, withVideoStats } from "./youtube.js";

const byId = id => document.getElementById(id);
const number = new Intl.NumberFormat("vi-VN");
const date = new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" });
const clock = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit" });

function node(tag, value, className) {
  const element = document.createElement(tag);
  if (value) element.textContent = value;
  if (className) element.className = className;
  return element;
}

function status(id, message = "") {
  const line = byId(id);
  line.textContent = message;
  line.hidden = !message;
}

function formatDate(value) {
  const time = Date.parse(value);
  return Number.isFinite(time) ? date.format(time) : "";
}

function avatar(source, name, className = "comment-avatar") {
  const wrapper = node("span", "", className);
  if (typeof source === "string" && source.startsWith("https://")) {
    const image = node("img");
    image.src = source;
    image.alt = "";
    image.loading = "lazy";
    wrapper.append(image);
  } else {
    wrapper.textContent = Array.from(name || "K")[0].toUpperCase();
  }
  return wrapper;
}

export function setupWatchData(updateVideo, updateChannel, openChannel) {
  let session;
  let commentRequest;
  const list = byId("comment-list");
  const order = byId("comment-order");
  const more = byId("comment-more");
  const sheet = byId("watch-comments");
  const chat = byId("live-chat");
  const chatTitle = byId("live-chat-title");
  const chatBody = byId("live-chat-body");
  const chatToggle = byId("live-chat-toggle");
  const chatMessages = byId("live-chat-messages");
  let chatTimer;

  function updateDiscussion(video) {
    const live = Boolean(video.isLive);
    sheet.hidden = live;
    chat.hidden = !live;
    byId("watch-discussion-title").textContent = live ? "Trò chuyện trực tiếp" : "Thảo luận";
    byId("watch-discussion-description").textContent = live ? "Đọc tin nhắn công khai trong buổi phát." :
      "Xem bình luận và phản hồi công khai của video này.";
    byId("jump-to-comments").hidden = live;
    byId("jump-to-live-chat").hidden = !live;
    if (live) byId("live-chat-source").href = `https://www.youtube.com/watch?v=${video.videoId}`;
  }

  function appendLiveMessages(items, messages) {
    const atBottom = chatMessages.scrollHeight - chatMessages.scrollTop - chatMessages.clientHeight < 40;
    for (const item of items) {
      const details = item.snippet;
      if (details?.type === "tombstone") {
        messages.get(item.id)?.remove();
        messages.delete(item.id);
        continue;
      }
      if (!item.id || !details?.hasDisplayContent || !details.displayMessage || messages.has(item.id)) continue;
      const article = node("article", "", "comment-item");
      const body = node("div", "", "comment-body");
      const header = node("div", "", "comment-head");
      const name = item.authorDetails?.displayName || "YouTube";
      const published = Date.parse(details.publishedAt);
      header.append(node("strong", name));
      if (Number.isFinite(published)) header.append(node("time", clock.format(published)));
      body.append(header, node("p", details.displayMessage));
      article.append(avatar(item.authorDetails?.profileImageUrl, name), body);
      chatMessages.append(article);
      messages.set(item.id, article);
    }
    while (messages.size > 200) {
      const [id, article] = messages.entries().next().value;
      article.remove();
      messages.delete(id);
    }
    chatMessages.hidden = !messages.size;
    if (atBottom) chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  function scheduleChat() {
    clearTimeout(chatTimer);
    const current = session;
    const live = current?.live;
    if (!live || live.pending || live.stopped || chatBody.hidden || document.hidden) return;
    chatTimer = setTimeout(() => pollChat(current, live), Math.max(0, live.nextAt - Date.now()));
  }

  async function pollChat(current, live) {
    if (current !== session || chatBody.hidden || document.hidden) return;
    live.pending = true;
    try {
      const result = await getYouTubeLiveChat(live.id, live.next, current.signal);
      if (current !== session) return;
      appendLiveMessages(result.items || [], live.messages);
      live.next = result.nextPageToken;
      live.stopped = Boolean(result.offlineAt || !live.next);
      live.nextAt = Date.now() + Math.max(5000, Number(result.pollingIntervalMillis) || 0);
      status("live-chat-status", live.stopped ? "Buổi trò chuyện đã kết thúc." :
        live.messages.size ? "" : "Đang chờ tin nhắn mới…");
    } catch (error) {
      if (current !== session) return;
      live.stopped = true;
      status("live-chat-status", error.message);
    } finally {
      live.pending = false;
      if (current === session) scheduleChat();
    }
  }

  function setChatExpanded(expanded) {
    chatBody.hidden = !expanded;
    chatToggle.textContent = expanded ? "Thu gọn" : "Mở";
    chatToggle.setAttribute("aria-expanded", String(expanded));
    scheduleChat();
  }

  chatToggle.addEventListener("click", () => setChatExpanded(chatBody.hidden));
  byId("jump-to-live-chat").addEventListener("click", () => {
    setChatExpanded(true);
    chatTitle.focus({ preventScroll: true });
    chatTitle.scrollIntoView({ block: "start" });
  });
  document.addEventListener("visibilitychange", scheduleChat);

  function renderComment(item, sessionSignal) {
    const article = node("article", "", "comment-item");
    const body = node("div", "", "comment-body");
    const header = node("div", "", "comment-head");
    const picture = avatar(item.avatar, item.author);
    let portrait = picture;
    let author = node("strong", item.author);
    if (item.channelId) {
      author = node("button", item.author, "channel-link comment-author");
      portrait = node("button", "", "channel-link avatar-link");
      portrait.append(picture);
      for (const button of [author, portrait]) {
        button.type = "button";
        button.setAttribute("aria-label", `Xem kênh ${item.author}`);
        button.addEventListener("click", () => openChannel(item));
      }
    }
    header.append(author, node("time", formatDate(item.date)));
    body.append(header, node("p", item.text));
    if (item.likes > 0) body.append(node("small", `${number.format(item.likes)} lượt thích`));
    if (item.replies > 0) {
      const replies = node("div", "", "comment-replies");
      const show = node("button", `${number.format(item.replies)} phản hồi`, "button subtle");
      show.type = "button";
      let next = "";
      show.addEventListener("click", async () => {
        show.disabled = true;
        show.textContent = "Đang tải phản hồi…";
        try {
          const result = await getYouTubeReplies(item.id, next, sessionSignal);
          if (sessionSignal.aborted) return;
          replies.append(...result.items.map(reply => renderComment(reply, sessionSignal)));
          next = result.next;
          show.hidden = !next;
          show.textContent = "Tải thêm phản hồi";
        } catch (error) {
          if (sessionSignal.aborted) return;
          show.textContent = "Thử tải lại phản hồi";
          show.title = error.message;
        } finally {
          show.disabled = false;
        }
      });
      body.append(replies, show);
    }
    article.append(portrait, body);
    return article;
  }

  async function loadComments(append = false) {
    const current = session;
    if (!current || !hasYoutubeAccess()) return;
    commentRequest?.abort();
    const request = new AbortController();
    commentRequest = request;
    const token = append ? current.commentNext : "";
    if (!append) {
      list.replaceChildren();
      current.commentNext = "";
    }
    more.hidden = true;
    status("comments-status", "Đang tải bình luận…");
    try {
      const result = await getYouTubeComments(current.videoId, order.value, token, request.signal);
      if (commentRequest !== request || session !== current) return;
      list.append(...result.items.map(item => renderComment(item, current.signal)));
      current.commentNext = result.next;
      more.hidden = !result.next;
      status("comments-status", list.childElementCount ? "" : "Video này chưa có bình luận công khai.");
    } catch (error) {
      if (commentRequest !== request || session !== current || request.signal.aborted) return;
      status("comments-status", error.message);
      more.hidden = !current.commentNext;
    }
  }

  order.addEventListener("change", () => loadComments());
  more.addEventListener("click", () => loadComments(true));

  function close() {
    session?.controller.abort();
    commentRequest?.abort();
    session = null;
    commentRequest = null;
    clearTimeout(chatTimer);
    sheet.hidden = true;
    chat.hidden = true;
    chatMessages.replaceChildren();
    chatMessages.hidden = true;
    status("live-chat-status");
    status("watch-details-status");
  }

  return {
    close,
    open(video) {
      close();
      if (video.kind !== "youtube") return;
      list.replaceChildren();
      more.hidden = true;
      order.value = "relevance";
      updateDiscussion(video);
      setChatExpanded(true);
      byId("comments-title").textContent = "Bình luận";
      if (!hasYoutubeAccess()) {
        order.disabled = true;
        status("comments-status", "Thêm YouTube Data API key trong Cài đặt để tải bình luận công khai.");
        status("live-chat-status", "Thêm YouTube Data API key trong Cài đặt để xem tin nhắn tại đây.");
        return;
      }
      order.disabled = false;
      const controller = new AbortController();
      const current = { controller, signal: controller.signal, videoId: video.videoId, commentNext: "" };
      session = current;
      if (video.isLive) status("live-chat-status", "Đang tải trò chuyện…");
      const details = getYouTubeVideoDetails(video.videoId, current.signal).then(info => {
        if (!info || session !== current) return null;
        updateVideo(video, info);
        if (info.commentCount !== undefined) byId("comments-title").textContent = `${number.format(info.commentCount)} bình luận`;
        return info;
      }).catch(error => {
        if (session === current) status("watch-details-status", error.message);
        return null;
      });
      details.then(info => {
        if (session !== current) return;
        updateDiscussion(info || video);
        if (!(info || video).isLive) {
          loadComments();
          return;
        }
        if (!info?.liveChatId) {
          status("live-chat-status", "Tin nhắn trực tiếp hiện không có sẵn qua YouTube Data API.");
          return;
        }
        current.live = { id: info.liveChatId, next: "", nextAt: 0, messages: new Map() };
        status("live-chat-status", "Đang tải trò chuyện…");
        scheduleChat();
      });
      let channelRequest;
      function channel() {
        channelRequest ||= details.then(async info => {
          const channelId = info?.channelId || video.channelId;
          if (!channelId || session !== current) return null;
          const data = await getYouTubeChannel(channelId, current.signal);
          if (session !== current) return null;
          updateChannel(video, data);
          return data;
        }).catch(error => {
          channelRequest = null;
          throw error;
        });
        return channelRequest;
      }
      channel().catch(() => {});
      return { details, channel };
    }
  };
}

export function setupChannelPage(makeCard, goBack, isFollowed, toggleFollow, onSelectionChange = () => {}) {
  let active;
  const cards = byId("channel-cards");
  const more = byId("channel-more");
  const about = byId("channel-about");
  const follow = byId("channel-follow");
  const actions = byId("channel-actions");
  const browser = byId("channel-browser");
  const tabs = [...browser.querySelectorAll("[data-channel-tab]")];
  const orders = [...browser.querySelectorAll("[data-channel-order]")];
  const events = [...browser.querySelectorAll("[data-channel-event]")];
  const search = byId("channel-search");
  const searchInput = byId("channel-search-input");
  const batchSize = 24;

  function renderFollow(followed) {
    follow.textContent = followed ? "Đang theo dõi" : "Theo dõi";
    follow.setAttribute("aria-pressed", String(followed));
  }

  function regionName(code) {
    if (!code) return "";
    try { return new Intl.DisplayNames("vi", { type: "region" }).of(code) || code; }
    catch { return code; }
  }

  async function oldestUploads(channel, offset, signal) {
    if (!channel.oldest) {
      let token = "";
      const pages = new Set();
      const uploads = new Map();
      do {
        pages.add(token);
        const page = await getChannelUploads(channel.data, token, signal, 50);
        if (signal.aborted) throw signal.reason;
        page.items.forEach(video => uploads.set(video.id, video));
        token = page.next;
        if (token) status("channel-status", `Đang sắp xếp video theo ngày đăng · ${number.format(uploads.size)} video đã tải…`);
      } while (token && !pages.has(token));
      const published = video => Date.parse(video.publishedAt) || Infinity;
      channel.oldest = [...uploads.values()].sort((a, b) => published(a) - published(b));
    }
    const start = Number(offset) || 0;
    return {
      items: await withVideoStats(channel.oldest.slice(start, start + batchSize), signal),
      next: start + batchSize < channel.oldest.length ? String(start + batchSize) : ""
    };
  }

  async function loadPage(channel, token, signal) {
    const id = channel.data.id;
    if (channel.tab === "search") return searchChannelVideos(id, channel.query, token, signal);
    if (channel.tab === "live") return searchChannelVideos(id, "", token, signal, { order: "date", eventType: channel.event });
    if (channel.order === "popular") return searchChannelVideos(id, "", token, signal, { order: "viewCount" });
    if (channel.order === "oldest") return oldestUploads(channel, token, signal);
    const result = await getChannelUploads(channel.data, token, signal, batchSize);
    return { ...result, items: await withVideoStats(result.items, signal) };
  }

  async function load(channel, append = false) {
    channel.request?.abort();
    const request = new AbortController();
    channel.request = request;
    const current = () => active === channel && channel.request === request;
    more.disabled = true;
    more.textContent = "Đang tải…";
    status("channel-status", "Đang tải video của kênh…");
    try {
      const result = await loadPage(channel, append ? channel.next : "", request.signal);
      if (!current()) return;
      for (const video of result.items) {
        if (channel.seen.has(video.id)) continue;
        channel.seen.add(video.id);
        cards.append(makeCard(video));
      }
      channel.next = result.next;
      channel.retry = null;
      more.hidden = !result.next;
      const empty = channel.tab === "search" ? `Không tìm thấy video khớp “${channel.query}” trong kênh.` :
        channel.tab === "live" ? channel.event === "live" ? "Kênh hiện chưa phát trực tiếp." : "Chưa tìm thấy buổi phát đã kết thúc." :
        "Kênh chưa có video công khai.";
      status("channel-status", cards.childElementCount ? "" : empty);
    } catch (error) {
      if (!current()) return;
      channel.retry = { append };
      more.hidden = false;
      status("channel-status", error.message);
    } finally {
      if (current()) {
        channel.request = null;
        more.disabled = false;
        more.textContent = channel.retry ? "Thử lại" : "Tải thêm video";
      }
    }
  }

  function select(channel) {
    channel.request?.abort();
    channel.request = null;
    channel.next = "";
    channel.retry = null;
    channel.seen = new Set();
    cards.replaceChildren();
    more.hidden = true;
    tabs.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.channelTab === channel.tab)));
    orders.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.channelOrder === channel.order)));
    events.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.channelEvent === channel.event)));
    byId("channel-sort").hidden = channel.tab !== "videos";
    byId("channel-live-filters").hidden = channel.tab !== "live";
    search.hidden = channel.tab !== "search";
    if (channel.tab === "search" && !channel.query) status("channel-status");
    else load(channel);
  }

  function changeSelection() {
    const { tab, order, event, query } = active;
    select(active);
    onSelectionChange({ tab, order, event, query });
  }

  tabs.forEach(button => button.addEventListener("click", () => {
    if (!active?.data) return;
    const tab = button.dataset.channelTab;
    if (tab !== active.tab) {
      active.tab = tab;
      changeSelection();
    }
    if (tab === "search") searchInput.focus();
  }));
  orders.forEach(button => button.addEventListener("click", () => {
    if (!active?.data || active.order === button.dataset.channelOrder) return;
    active.order = button.dataset.channelOrder;
    changeSelection();
  }));
  events.forEach(button => button.addEventListener("click", () => {
    if (!active?.data || active.event === button.dataset.channelEvent) return;
    active.event = button.dataset.channelEvent;
    changeSelection();
  }));
  search.addEventListener("submit", event => {
    event.preventDefault();
    if (!active?.data || active.tab !== "search") return;
    active.query = searchInput.value.trim();
    changeSelection();
  });

  byId("channel-about-tab").addEventListener("click", () => {
    if (!active?.data) return;
    status("channel-share-status");
    about.showModal();
  });
  follow.addEventListener("click", () => {
    if (active?.data) renderFollow(toggleFollow(active.data.id));
  });
  byId("channel-share").addEventListener("click", async () => {
    if (!active?.data) return;
    const portable = new URL(window.KhaiIdentity ? publicSiteUrl : location.href);
    portable.search = "";
    portable.hash = "";
    portable.searchParams.set("channel", active.data.id);
    try {
      await navigator.clipboard.writeText(portable.href);
      status("channel-share-status", "Đã sao chép liên kết kênh.");
    } catch {
      status("channel-share-status", portable.href);
    }
  });
  byId("channel-back").addEventListener("click", goBack);
  more.addEventListener("click", () => {
    if (active?.data && !active.request && (active.retry || active.next)) load(active, active.retry?.append ?? true);
  });

  function close() {
    active?.controller.abort();
    active?.request?.abort();
    active = null;
    if (about.open) about.close();
  }

  return {
    close,
    async open(channelId, fallback, selection = {}) {
      close();
      const controller = new AbortController();
      const channel = {
        controller, signal: controller.signal,
        tab: ["live", "search"].includes(selection.tab) ? selection.tab : "videos",
        order: ["popular", "oldest"].includes(selection.order) ? selection.order : "latest",
        event: selection.event === "completed" ? "completed" : "live",
        query: selection.query || ""
      };
      active = channel;
      const title = byId("channel-title");
      title.textContent = fallback || "Kênh YouTube";
      byId("channel-avatar").replaceChildren(avatar("", fallback, "channel-picture"));
      byId("channel-summary").textContent = "";
      const preview = byId("channel-preview");
      preview.textContent = "";
      preview.hidden = true;
      actions.hidden = true;
      browser.hidden = true;
      searchInput.value = channel.query;
      byId("channel-description").textContent = "";
      byId("channel-facts").replaceChildren();
      byId("channel-source").textContent = "";
      const banner = byId("channel-banner");
      banner.hidden = true;
      banner.replaceChildren();
      cards.replaceChildren();
      more.hidden = true;
      const settings = byId("channel-settings");
      settings.hidden = Boolean(hasYoutubeAccess());
      if (!settings.hidden) {
        status("channel-status", "Thêm YouTube Data API key để tải thông tin kênh.");
        return;
      }
      status("channel-status", "Đang tải thông tin kênh…");
      try {
        const data = await getYouTubeChannel(channelId, channel.signal);
        if (active !== channel) return;
        channel.data = data;
        title.textContent = data.name;
        byId("channel-about-title").textContent = data.name;
        byId("channel-avatar").replaceChildren(avatar(data.avatar, data.name, "channel-picture"));
        byId("channel-summary").textContent = [
          data.handle,
          data.subscribers != null ? `${number.format(data.subscribers)} người đăng ký` : "",
          data.videoCount != null ? `${number.format(data.videoCount)} video` : ""
        ].filter(Boolean).join(" · ");
        preview.textContent = data.description.split(/\r?\n/).find(line => line.trim()) || "";
        preview.hidden = !preview.textContent;
        renderFollow(isFollowed(data.id));
        actions.hidden = false;
        if (data.bannerHigh) {
          const image = node("img");
          image.alt = "";
          image.decoding = "async";
          image.addEventListener("error", () => {
            if (active !== channel) return;
            if (image.getAttribute("src") !== data.banner) image.src = data.banner;
            else banner.hidden = true;
          });
          image.src = data.bannerHigh;
          banner.append(image);
          banner.hidden = false;
        }
        byId("channel-description").textContent = data.description || "Kênh chưa có mô tả công khai.";
        byId("channel-source").textContent = data.handle?.startsWith("@") ?
          `youtube.com/${data.handle}` : `youtube.com/channel/${data.id}`;
        const facts = byId("channel-facts");
        for (const [label, value] of [
          ["Quốc gia", regionName(data.country)], ["Đã tham gia", formatDate(data.joined)],
          ["Người đăng ký", data.subscribers == null ? "" : number.format(data.subscribers)],
          ["Video công khai", data.videoCount == null ? "" : number.format(data.videoCount)],
          ["Tổng lượt xem", data.views == null ? "" : number.format(data.views)]
        ]) {
          if (!value) continue;
          const row = node("div", "", "channel-fact");
          row.append(node("dt", label), node("dd", value));
          facts.append(row);
        }
        facts.hidden = !facts.childElementCount;
        browser.hidden = false;
        select(channel);
      } catch (error) {
        if (active === channel) status("channel-status", error.message);
      }
    }
  };
}
