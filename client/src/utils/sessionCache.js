/**
 * Session-scoped cache (in-memory + sessionStorage).
 * Persists across page navigation and reloads until the browser tab/website is closed.
 * Scoped per userId and cleared on logout so accounts never leak into each other.
 */
const PREFIX = 'uv_sess_v1:';
const memCache = new Map();

function makeKey(userId, bucket) {
  return `${PREFIX}${userId || 'anon'}:${bucket}`;
}

function readEntry(key) {
  if (memCache.has(key)) {
    return memCache.get(key);
  }
  try {
    if (typeof sessionStorage !== 'undefined') {
      const raw = sessionStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        memCache.set(key, parsed);
        return parsed;
      }
    }
  } catch {}
  return null;
}

function writeEntry(key, value) {
  memCache.set(key, value);
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(key, JSON.stringify(value));
    }
  } catch {}
}

export function clearAllSessionCaches() {
  memCache.clear();
  try {
    if (typeof sessionStorage !== 'undefined') {
      const toRemove = [];
      for (let i = 0; i < sessionStorage.length; i += 1) {
        const k = sessionStorage.key(i);
        if (k && k.startsWith(PREFIX)) toRemove.push(k);
      }
      toRemove.forEach((k) => sessionStorage.removeItem(k));
    }
  } catch {}
}

// --- Notes session cache ---
export function getSessionNotes(userId) {
  return readEntry(makeKey(userId, 'notes'));
}

export function setSessionNotes(userId, notes, meta = {}) {
  writeEntry(makeKey(userId, 'notes'), {
    notes: Array.isArray(notes) ? notes : [],
    hasMore: Boolean(meta.hasMore),
    page: Number(meta.page) || 1,
    total: Number(meta.total) || (Array.isArray(notes) ? notes.length : 0),
    loadedAt: Date.now(),
  });
}

// --- Chat sidebar + active conversation session cache ---
export function getSessionChatSidebar(userId) {
  return readEntry(makeKey(userId, 'chat_sidebar'));
}

export function setSessionChatSidebar(userId, data) {
  writeEntry(makeKey(userId, 'chat_sidebar'), {
    currentlyChatting: Array.isArray(data?.currentlyChatting) ? data.currentlyChatting : [],
    following: Array.isArray(data?.following) ? data.following : [],
    contacts: Array.isArray(data?.contacts) ? data.contacts : [],
    loadedAt: Date.now(),
  });
}

export function getSessionLastChat(userId) {
  return readEntry(makeKey(userId, 'chat_last'));
}

export function setSessionLastChat(userId, peer, convId) {
  if (!peer?._id || !convId) return;
  writeEntry(makeKey(userId, 'chat_last'), { peer, convId: String(convId) });
}

export function getSessionChatMessages(userId, conversationId) {
  if (!conversationId) return null;
  return readEntry(makeKey(userId, `chat_msgs:${conversationId}`));
}

export function setSessionChatMessages(userId, conversationId, messages, hasMore = false) {
  if (!conversationId) return;
  // Keep latest 120 messages in sessionStorage to keep storage fast
  const list = Array.isArray(messages) ? messages : [];
  const trimmed = list.length > 120 ? list.slice(-120) : list;
  writeEntry(makeKey(userId, `chat_msgs:${conversationId}`), {
    messages: trimmed,
    hasMore: Boolean(hasMore),
    loadedAt: Date.now(),
  });
}

// --- Following list session cache (Share modal, etc.) ---
export function getSessionFollowing(userId) {
  return readEntry(makeKey(userId, 'following'));
}

export function setSessionFollowing(userId, list) {
  writeEntry(makeKey(userId, 'following'), Array.isArray(list) ? list : []);
}
