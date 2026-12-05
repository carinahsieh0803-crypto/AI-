// 邀請碼放在網址的 # 後面：被導向登入頁時瀏覽器會保留，再暫存到 localStorage。
const STORAGE_KEY = "pending-group-invite";

export function buildInviteLink(origin: string, code: string) {
  return `${origin}/#invite=${code}`;
}

export function rememberInviteFromUrl() {
  const match = window.location.hash.match(/invite=([A-Za-z0-9-]+)/);
  if (match) window.localStorage.setItem(STORAGE_KEY, match[1]);
}

export function getPendingInvite() {
  rememberInviteFromUrl();
  return window.localStorage.getItem(STORAGE_KEY);
}

export function clearPendingInvite() {
  window.localStorage.removeItem(STORAGE_KEY);
  if (window.location.hash.includes("invite=")) {
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
  }
}
