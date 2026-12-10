import { getApiMode, setApiMode, checkYoutubeKey, forgetKeyHistory, getDailyUsage, getKeyConfiguration, getServerKeyStatus, refreshServerKeyStatus, keyStatus, parseYouTubeKeys, saveKeys } from "./youtube.js";

const dateFormat = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" });
const byId = id => document.getElementById(id);

function element(tag, label, className) {
  const node = document.createElement(tag);
  if (label) node.textContent = label;
  if (className) node.className = className;
  return node;
}

function maskedKey(key) {
  return `${key.slice(0, 5)}••••${key.slice(-4)}`;
}

function showSourceKey(id, label, key) {
  const status = byId(id);
  if (!key) {
    status.textContent = label;
    return;
  }
  status.replaceChildren(`${label} key số ${key.number} · `, element("code", key.masked));
}

function statusTag(label, check) {
  const status = keyStatus[check?.code] || keyStatus.pending;
  return element("span", `${label} · ${status.label}`, `key-badge tone-${status.tone}`);
}

export function setupYoutubeSettings(onChange, onTabChange = () => {}) {
  const input = byId("youtube-keys");
  const importButton = byId("youtube-import");
  const keyFile = byId("youtube-key-file");
  const settings = byId("settings-view");
  const selection = new Set();
  let check = null;
  let pasteFrame = 0;
  let showKeys = false;
  let confirmClear = false;
  const mode = byId("youtube-api-mode");
  mode.querySelector(`input[value="${getApiMode()}"]`).checked = true;
  mode.addEventListener("change", event => {
    if (!event.target.checked) return;
    setApiMode(event.target.value);
    onChange();
    refresh();
  });

  function notice(message) {
    const status = byId("youtube-key-status");
    status.textContent = message;
    status.hidden = !message;
  }

  function progress(message) {
    const status = byId("youtube-check-progress");
    status.textContent = message;
    status.hidden = !message;
  }

  const tabs = [...settings.querySelectorAll(".api-tabs [role=tab]")];
  function showPanel(selected) {
    for (const tab of tabs) {
      const active = tab === selected;
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
      byId(tab.getAttribute("aria-controls")).hidden = !active;
    }
  }

  function makeHealthRow(key, position, config, checked) {
    const row = element("article", "", "key-row");
    const information = element("div");
    const heading = element("div", "", "key-row-label");
    heading.append(element("strong", `Key ${position + 1}`), element("code", maskedKey(key)));
    information.append(heading);
    const results = element("div", "", "key-statuses");
    results.append(statusTag("Đọc", checked.videos), statusTag("Tìm kiếm", checked.search));
    information.append(results);
    const last = Math.max(checked.videos?.at || 0, checked.search?.at || 0);
    if (last) information.append(element("small", dateFormat.format(last), "key-time"));
    row.append(information);
    if (position === config.next) row.append(element("span", "Key ưu tiên", "key-badge tone-neutral"));
    return row;
  }

  function makeHistoryRow(key, position, config) {
    const row = element("article", "", "key-row");
    const label = element("label", "", "history-choice");
    const select = element("input");
    select.type = "checkbox";
    select.checked = selection.has(key);
    select.setAttribute("aria-label", `Chọn key lịch sử ${position + 1}`);
    select.addEventListener("change", () => {
      if (select.checked) selection.add(key);
      else selection.delete(key);
      updateHistoryActions(config);
    });
    const copy = element("div");
    const heading = element("div", "", "key-row-label");
    heading.append(element("strong", `Key ${position + 1}`), element("code", showKeys ? key : maskedKey(key)));
    copy.append(heading);
    const results = element("div", "", "key-statuses");
    if (config.keys.includes(key)) results.append(element("span", "Trong cấu hình", "key-badge tone-neutral"));
    const checked = config.checks[key];
    if (checked) results.append(statusTag("Đọc", checked.videos), statusTag("Tìm kiếm", checked.search));
    if (results.childElementCount) copy.append(results);
    label.append(select, copy);
    const remove = element("button", "Xóa", "button subtle danger");
    remove.type = "button";
    remove.disabled = Boolean(check);
    remove.setAttribute("aria-label", `Xóa key lịch sử ${position + 1}`);
    remove.addEventListener("click", async () => {
      selection.delete(key);
      await forgetKeyHistory([key]);
    });
    row.append(label, remove);
    return row;
  }

  function updateHistoryActions(config) {
    const selected = config.history.filter(key => selection.has(key)).length;
    const apply = byId("youtube-apply-selected");
    apply.textContent = selected ? `Dùng ${selected} key` : "Dùng key đã chọn";
    apply.disabled = Boolean(check) || !selected;
    byId("youtube-select-none").disabled = !selected;
    for (const id of ["youtube-use-all", "youtube-select-all", "youtube-clear-history"]) {
      byId(id).disabled = Boolean(check) || !config.history.length;
    }
  }

  function refresh() {
    const config = getKeyConfiguration();
    const personalKey = config.keys[config.next];
    const server = getServerKeyStatus();
    const serverKey = server.lastUsed || server.preferred;
    showSourceKey("api-personal-key", personalKey ? config.next === config.lastUsed ? "Vừa dùng" : "Ưu tiên" : "Chưa lưu key",
      personalKey ? { number: config.next + 1, masked: maskedKey(personalKey) } : null);
    showSourceKey("api-server-key", serverKey ? server.lastUsed ? "Vừa dùng" : "Ưu tiên" :
      server.configured === false ? "Chưa cấu hình key" : "Chưa xác định key", serverKey);
    const usage = getDailyUsage();
    byId("quota-search").textContent = usage.search;
    byId("quota-read").textContent = usage.read;
    byId("youtube-key-count").textContent = `${config.keys.length} key`;
    byId("youtube-history-count").textContent = `${config.history.length} key`;
    const hasKeys = Boolean(config.keys.length);
    const nextKey = byId("youtube-next-key");
    nextKey.hidden = !hasKeys;
    nextKey.textContent = hasKeys ? `Key ${config.next + 1}/${config.keys.length}` : "";
    byId("youtube-health-empty").hidden = hasKeys;
    byId("youtube-health-note").hidden = !hasKeys;
    byId("youtube-check-keys").disabled = Boolean(check);
    importButton.disabled = Boolean(check);
    byId("youtube-check-actions").hidden = !check;
    byId("youtube-clear-keys").disabled = Boolean(check);
    byId("youtube-api-form").querySelector('[type="submit"]').disabled = Boolean(check);
    input.readOnly = Boolean(check);
    byId("youtube-check-results").replaceChildren(...config.keys.map((key, index) =>
      makeHealthRow(key, index, config, config.checks[key] || {})));
    byId("youtube-key-history").replaceChildren(...config.history.map((key, index) => makeHistoryRow(key, index, config)));
    byId("youtube-history-empty").hidden = Boolean(config.history.length);
    byId("history-clear-confirm").hidden = !confirmClear;
    updateHistoryActions(config);
  }

  async function saveInput(value = input.value, allowEmpty = false) {
    if (!value.trim() && !allowEmpty) {
      notice("Nhập ít nhất một key hoặc chọn Xóa cấu hình.");
      return false;
    }
    try {
      const { count, persisted } = await saveKeys(value);
      input.value = getKeyConfiguration().keys.join("\n");
      notice(persisted ? count ? `Đã lưu ${count} key trên thiết bị này.` : "Đã xóa cấu hình đang dùng." :
        "Trình duyệt không ghi được bộ nhớ. Danh sách hiện chỉ dùng trong phiên này.");
      onChange();
      return true;
    } catch (error) {
      notice(error.message);
      return false;
    }
  }

  async function runCheck() {
    if (check) return;
    const tab = byId("api-tab-check");
    showPanel(tab);
    onTabChange(tab.id);
    if (!await saveInput()) {
      progress(byId("youtube-key-status").textContent);
      return;
    }
    if (check) return;
    const keys = getKeyConfiguration().keys;
    const controller = new AbortController();
    check = controller;
    refresh();
    const heading = byId("youtube-check-heading");
    heading.scrollIntoView({ block: "start" });
    heading.focus({ preventScroll: true });
    let done = 0;
    try {
      for (const key of keys) {
        if (controller.signal.aborted) break;
        progress(`Đang kiểm tra key ${done + 1}/${keys.length}…`);
        await checkYoutubeKey(key, controller.signal);
        done += 1;
      }
    } catch (error) {
      if (!controller.signal.aborted) progress("Kiểm tra bị gián đoạn. Hãy thử lại.");
    } finally {
      check = null;
      refresh();
      if (controller.signal.aborted) progress(`Đã dừng sau ${done}/${keys.length} key.`);
      else if (done === keys.length) progress(`Đã kiểm tra ${done} key.`);
    }
  }

  function schedulePasteSave() {
    cancelAnimationFrame(pasteFrame);
    pasteFrame = requestAnimationFrame(() => { if (!check && input.value.trim()) saveInput(); });
  }

  input.addEventListener("paste", schedulePasteSave);
  input.addEventListener("input", event => {
    if (event.inputType === "insertFromPaste") schedulePasteSave();
  });
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => {
      showPanel(tab);
      onTabChange(tab.id);
    });
    tab.addEventListener("keydown", event => {
      let next;
      if (event.key === "Home") next = tabs[0];
      else if (event.key === "End") next = tabs.at(-1);
      else if (event.key === "ArrowLeft") next = tabs[(index + tabs.length - 1) % tabs.length];
      else if (event.key === "ArrowRight") next = tabs[(index + 1) % tabs.length];
      if (!next) return;
      event.preventDefault();
      showPanel(next);
      onTabChange(next.id);
      next.focus();
    });
  });
  byId("youtube-api-form").addEventListener("submit", event => { event.preventDefault(); saveInput(); });
  importButton.addEventListener("click", () => keyFile.click());
  keyFile.addEventListener("change", async () => {
    const file = keyFile.files[0];
    keyFile.value = "";
    if (!file || check) return;
    try {
      if (file.size > input.maxLength) throw new Error("Tệp key phải nhỏ hơn hoặc bằng 8 KB.");
      const keys = parseYouTubeKeys(await file.text());
      if (check) return;
      if (!keys.length) throw new Error("Tệp không có API key.");
      input.value = keys.join("\n");
      notice(`Đã điền ${keys.length} key. Bấm Lưu Key để sử dụng.`);
    } catch (error) {
      notice(error.message || "Không đọc được tệp key.");
    }
  });
  byId("youtube-clear-keys").addEventListener("click", () => { progress(""); saveInput("", true); });
  byId("youtube-check-keys").addEventListener("click", runCheck);
  byId("youtube-stop-check").addEventListener("click", () => check?.abort());
  byId("youtube-key-visibility").addEventListener("click", event => {
    showKeys = !showKeys;
    input.classList.toggle("mask-keys", !showKeys);
    event.currentTarget.textContent = showKeys ? "Ẩn key" : "Hiện key";
    event.currentTarget.setAttribute("aria-pressed", String(showKeys));
    refresh();
  });
  byId("youtube-select-all").addEventListener("click", () => {
    for (const key of getKeyConfiguration().history) selection.add(key);
    refresh();
  });
  byId("youtube-select-none").addEventListener("click", () => { selection.clear(); refresh(); });
  for (const [id, all] of [["youtube-apply-selected", false], ["youtube-use-all", true]]) {
    byId(id).addEventListener("click", async () => {
      const keys = getKeyConfiguration().history.filter(key => all || selection.has(key));
      if (await saveInput(keys.join("\n"))) input.focus();
    });
  }
  byId("youtube-clear-history").addEventListener("click", () => { confirmClear = true; refresh(); });
  byId("youtube-cancel-clear").addEventListener("click", () => { confirmClear = false; refresh(); });
  byId("youtube-confirm-clear").addEventListener("click", async () => {
    selection.clear();
    confirmClear = false;
    await forgetKeyHistory(getKeyConfiguration().history);
  });
  window.addEventListener("khaiyoutube:key-state", () => { if (!settings.hidden) refresh(); });
  return selected => {
    if (selected) showPanel(tabs.find(tab => tab.id === selected) || tabs[0]);
    const { keys } = getKeyConfiguration();
    input.value = keys.join("\n");
    if (!check) notice(keys.length ? `Đã lưu ${keys.length} key trên thiết bị này.` : "");
    refresh();
    refreshServerKeyStatus().then(() => { if (!settings.hidden) refresh(); });
  };
}
