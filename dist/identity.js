import { googleClientId } from "./config.js";
import { readStored } from "./storage.js";

const clientPattern = /^[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/;
const storageKey = "khaiyoutube.google-client-id";
let googleScript;

function loadGoogle() {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (!googleScript) {
    googleScript = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.onload = resolve;
      script.onerror = () => {
        script.remove();
        googleScript = undefined;
        reject(new Error("Không tải được dịch vụ đăng nhập Google."));
      };
      document.head.append(script);
    });
  }
  return googleScript;
}

function nonceValue() {
  return Array.from(crypto.getRandomValues(new Uint8Array(24)), byte => byte.toString(16).padStart(2, "0")).join("");
}

function decode(value) {
  return Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), character => character.charCodeAt(0));
}

async function verifyCredential(credential, clientId, nonce) {
  const [header64, payload64, signature64, extra] = credential.split(".");
  if (!header64 || !payload64 || !signature64 || extra !== undefined) throw new Error("Phản hồi đăng nhập không hợp lệ.");
  const decoder = new TextDecoder();
  const header = JSON.parse(decoder.decode(decode(header64)));
  const claims = JSON.parse(decoder.decode(decode(payload64)));
  const now = Math.floor(Date.now() / 1000);
  const validIssuer = ["accounts.google.com", "https://accounts.google.com"].includes(claims.iss);
  if (header.alg !== "RS256" || !validIssuer || claims.aud !== clientId || claims.nonce !== nonce ||
      !Number.isFinite(claims.exp) || claims.exp <= now || typeof claims.sub !== "string" || !claims.sub) {
    throw new Error("Phiên Google đã hết hạn hoặc không khớp cấu hình OAuth.");
  }
  const response = await fetch("https://www.googleapis.com/oauth2/v3/certs");
  if (!response.ok) throw new Error("Không lấy được khóa xác thực của Google.");
  const { keys } = await response.json();
  const signingKey = keys.find(key => key.kid === header.kid && key.kty === "RSA");
  if (!signingKey) throw new Error("Không tìm thấy khóa chữ ký hợp lệ của Google.");
  const algorithm = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
  const key = await crypto.subtle.importKey("jwk", signingKey, algorithm, false, ["verify"]);
  const signedData = new TextEncoder().encode(`${header64}.${payload64}`);
  if (!await crypto.subtle.verify(algorithm, key, decode(signature64), signedData)) {
    throw new Error("Không xác thực được chữ ký Google.");
  }
  return { sub: claims.sub, name: claims.name || claims.email || "Tài khoản Google" };
}

export function setupIdentity(onChange) {
  const id = name => document.getElementById(name);
  const dialog = id("account-dialog");
  const status = id("account-status");
  const config = id("identity-config");
  const form = id("identity-form");
  const input = id("client-id");
  const saveClient = id("save-client-id");
  const slot = id("identity-slot");
  const nativeButton = id("native-sign-in");
  const native = window.KhaiIdentity;
  const copyStatus = id("oauth-copy-status");
  let client = googleClientId;
  let request;
  let user;
  try { client = readStored(storageKey) || client; } catch {}

  id("oauth-web-values").hidden = Boolean(native);
  id("oauth-android-values").hidden = !native;
  if (native) {
    id("identity-package").textContent = location.hostname;
    for (const link of config.querySelectorAll(".oauth-link")) link.removeAttribute("target");
  } else {
    id("identity-origin").textContent = location.origin;
  }

  async function copyText(value, button) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      const field = document.createElement("textarea");
      field.className = "oauth-clipboard";
      field.value = value;
      field.readOnly = true;
      dialog.append(field);
      try {
        field.select();
        return Boolean(document.execCommand("copy"));
      } catch {
        return false;
      } finally {
        field.remove();
        button.focus();
      }
    }
  }

  for (const button of config.querySelectorAll("[data-copy]")) {
    button.addEventListener("click", async () => {
      const source = id(button.dataset.copy);
      const value = (source.value ?? source.textContent).trim();
      if (!value) return;
      const copied = await copyText(value, button);
      copyStatus.hidden = false;
      copyStatus.textContent = copied ? "Đã sao chép." : "Không sao chép được tự động. Hãy chọn nội dung để sao chép.";
    });
  }

  function message(text = "") {
    status.textContent = text;
    status.hidden = !text;
  }

  function render() {
    id("account-label").textContent = user?.name || "Đăng nhập";
    id("account-message").textContent = user ?
      `Đang dùng tủ phim của ${user.name} trên thiết bị này.` : "Đăng nhập bằng Google để dùng tủ phim riêng trên thiết bị này.";
    id("sign-out").hidden = !user;
    nativeButton.hidden = Boolean(user) || !native || !clientPattern.test(client);
    input.value = client;
    input.readOnly = Boolean(user);
    saveClient.disabled = Boolean(user);
  }

  async function accept(token, expected) {
    if (request !== expected || !dialog.open) return;
    try {
      const identity = await verifyCredential(token, expected.client, expected.nonce);
      if (request !== expected || !dialog.open) return;
      user = identity;
      request = undefined;
      slot.replaceChildren();
      message();
      render();
      onChange(user);
    } catch (error) {
      if (request === expected) message(error.message || "Đăng nhập Google chưa hoàn tất.");
    }
  }

  async function prepare(savedMessage = "") {
    slot.replaceChildren();
    render();
    if (user) return;
    if (!clientPattern.test(client)) {
      message("Cần Web OAuth Client ID để bật đăng nhập Google.");
      return;
    }
    message(savedMessage);
    if (native) return;
    if (!window.isSecureContext) {
      message("Đăng nhập Google cần HTTPS hoặc localhost.");
      return;
    }
    const expected = request = { client, nonce: nonceValue() };
    try {
      await loadGoogle();
      if (!dialog.open || request !== expected) return;
      google.accounts.id.initialize({
        client_id: expected.client,
        nonce: expected.nonce,
        callback: result => accept(result.credential, expected)
      });
      google.accounts.id.renderButton(slot, { type: "standard", theme: "outline", size: "large", text: "signin_with", locale: "vi" });
    } catch (error) {
      if (request === expected) message(error.message || "Không tạo được nút đăng nhập Google.");
    }
  }

  id("account-button").addEventListener("click", () => {
    message();
    copyStatus.hidden = true;
    dialog.showModal();
    prepare();
  });
  dialog.addEventListener("close", () => { request = undefined; });
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (user) return;
    const next = input.value.trim();
    if (!clientPattern.test(next)) { message("Client ID phải có đuôi .apps.googleusercontent.com."); return; }
    client = next;
    let savedMessage = "Đã lưu Client ID trên thiết bị này.";
    try { localStorage.setItem(storageKey, client); } catch {
      savedMessage = "Client ID hiện chỉ dùng trong phiên này.";
    }
    prepare(savedMessage);
  });
  nativeButton.addEventListener("click", () => {
    if (request) return;
    request = { client, nonce: nonceValue() };
    message("Đang mở trình đăng nhập Google…");
    native.postMessage(JSON.stringify({ action: "signin", ...request }));
  });
  if (native) native.onmessage = event => {
    const result = JSON.parse(event.data);
    if (result.packageName) {
      id("identity-package").textContent = result.packageName;
      id("identity-sha1").textContent = result.sha1;
      id("oauth-fingerprint").hidden = !result.sha1;
      return;
    }
    if (!request || result.nonce !== request.nonce) return;
    if (result.token) {
      const expected = request;
      accept(result.token, expected).finally(() => { if (request === expected) request = undefined; });
    } else {
      request = undefined;
      message(result.message || "Đăng nhập Google chưa hoàn tất.");
    }
  };
  if (native) native.postMessage(JSON.stringify({ action: "config" }));
  id("sign-out").addEventListener("click", () => {
    user = undefined;
    if (native) native.postMessage(JSON.stringify({ action: "signout" }));
    else window.google?.accounts?.id?.disableAutoSelect();
    onChange();
    prepare();
  });
  render();
}
