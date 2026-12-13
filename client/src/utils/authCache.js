const CACHE_PREFIX = 'uvCache:v1:';
const DEFAULT_TTL_MS = 5 * 60 * 1000; // 5 minutes
const MAX_CACHED_MESSAGES_PER_CONV = 200;

// Fast in-memory cache layer (0ms reads during session)
const memoryCache = new Map();
// Tracks keys synced from the server during the current browser session
const sessionSyncedKeys = new Set();
// Deduplicates concurrent identical fetches (e.g., React StrictMode double mount)
const inFlightRequests = new Map();

export function parseJwtPayload(token) {
  try {
    if (!token || typeof token !== 'string' || token === 'demo-token') return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    return JSON.parse(atob(padded));
  } catch {
    return null;
  }
}

export function isSessionTokenValid(token) {
  const payload = parseJwtPayload(token);
  if (!payload || typeof payload.exp !== 'number') return false;
  return payload.exp * 1000 > Date.now();
}

/**
 * Verifies that a valid, unexpired JWT is present AND belongs to `userId` (if provided).
 * Prevents any cached data from being read or written without active authorization.
 */
export function isAuthorizedForUser(userId) {
  if (!userId) return false;
  try {
    const token = localStorage.getItem('uvToken');
    const payload = parseJwtPayload(token);
    if (!payload || typeof payload.exp !== 'number' || payload.exp * 1000 <= Date.now()) {
      return false;
    }
    if (payload.id && String(payload.id) !== String(userId)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function buildKey(userId, namespace) {
  return `${CACHE_PREFIX}${String(userId)}:${namespace}`;
}

function emitCacheEvent(namespace, userId) {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent('uv-cache-updated', {
        detail: { namespace, userId: String(userId) },
      })
    );
  } catch {}
}

function evictOldestChatCaches(exceptKey) {
  try {
    const candidates = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(CACHE_PREFIX) && k.includes(':chatMessages:') && k !== exceptKey) {
        let ts = 0;
        try {
          const parsed = JSON.parse(localStorage.getItem(k) || '{}');
          ts = Number(parsed.cachedAt) || 0;
        } catch {}
        candidates.push({ k, ts });
      }
    }
    candidates.sort((a, b) => a.ts - b.ts);
    const toRemove = candidates.slice(0, Math.max(1, Math.ceil(candidates.length / 2)));
    toRemove.forEach((item) => localStorage.removeItem(item.k));
  } catch {}
}

function readCacheEntry(userId, namespace) {
  if (!isAuthorizedForUser(userId)) return null;
  const fullKey = buildKey(userId, namespace);

  if (memoryCache.has(fullKey)) {
    return memoryCache.get(fullKey);
  }

  try {
    const raw = localStorage.getItem(fullKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    memoryCache.set(fullKey, parsed);
    return parsed;
  } catch {
    return null;
  }
}

function writeCacheEntry(userId, namespace, data, { markSessionSynced = false } = {}) {
  if (!isAuthorizedForUser(userId)) return null;
  const fullKey = buildKey(userId, namespace);
  const entry = {
    data,
    cachedAt: Date.now(),
  };

  memoryCache.set(fullKey, entry);
  if (markSessionSynced) {
    sessionSyncedKeys.add(fullKey);
  }

  try {
    localStorage.setItem(fullKey, JSON.stringify(entry));
  } catch {
    // Free up older chat message caches if localStorage quota is tight
    evictOldestChatCaches(fullKey);
    try {
      localStorage.setItem(fullKey, JSON.stringify(entry));
    } catch {}
  }

  emitCacheEvent(namespace, userId);
  return entry;
}

export function isCacheFresh(userId, namespace, ttlMs = DEFAULT_TTL_MS) {
  if (!isAuthorizedForUser(userId)) return false;
  const fullKey = buildKey(userId, namespace);
  const entry = readCacheEntry(userId, namespace);
  if (!entry) return false;
  const age = Date.now() - (Number(entry.cachedAt) || 0);
  if (age > ttlMs) return false;
  return sessionSyncedKeys.has(fullKey);
}

export function markCacheSessionSynced(userId, namespace) {
  if (!isAuthorizedForUser(userId)) return;
  sessionSyncedKeys.add(buildKey(userId, namespace));
}

export function dedupeRequest(key, fetcher) {
  if (inFlightRequests.has(key)) {
    return inFlightRequests.get(key);
  }
  const promise = Promise.resolve()
    .then(fetcher)
    .finally(() => {
      inFlightRequests.delete(key);
    });
  inFlightRequests.set(key, promise);
  return promise;
}

export function clearAuthCache(userId = null) {
  const userPrefix = userId ? `${CACHE_PREFIX}${String(userId)}:` : CACHE_PREFIX;

  for (const key of Array.from(memoryCache.keys())) {
    if (key.startsWith(userPrefix)) {
      memoryCache.delete(key);
    }
  }
  for (const key of Array.from(sessionSyncedKeys.values())) {
    if (key.startsWith(userPrefix)) {
      sessionSyncedKeys.delete(key);
    }
  }
  for (const key of Array.from(inFlightRequests.keys())) {
    if (!userId || key.startsWith(`${String(userId)}:`)) {
      inFlightRequests.delete(key);
    }
  }

  try {
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(userPrefix)) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
    if (!userId) {
      localStorage.removeItem('uvNotes');
    }
  } catch {}
}

// ============================
// Notes & Teachers Cache
// ============================

export function getCachedNotes(userId) {
  const entry = readCacheEntry(userId, 'notes');
  return Array.isArray(entry?.data) ? entry.data : null;
}

export function setCachedNotes(userId, notes, { markSessionSynced = false } = {}) {
  if (!Array.isArray(notes)) return;
  // Strip any oversized base64 annotatedPreview if present so localStorage stays lean
  const compact = notes.map((n) => {
    if (n && typeof n.annotatedPreview === 'string' && n.annotatedPreview.length > 8192) {
      const { annotatedPreview: _drop, ...rest } = n;
      return rest;
    }
    return n;
  });
  writeCacheEntry(userId, 'notes', compact, { markSessionSynced });
}

export function upsertCachedNote(userId, note) {
  if (!note?._id || !isAuthorizedForUser(userId)) return;
  const existing = getCachedNotes(userId);
  if (!existing) return;
  const idx = existing.findIndex((n) => String(n._id) === String(note._id));
  const next =
    idx >= 0
      ? existing.map((n, i) => (i === idx ? note : n))
      : [note, ...existing];
  setCachedNotes(userId, next, { markSessionSynced: sessionSyncedKeys.has(buildKey(userId, 'notes')) });
}

export function removeCachedNote(userId, noteId) {
  if (!noteId || !isAuthorizedForUser(userId)) return;
  const existing = getCachedNotes(userId);
  if (!existing) return;
  const next = existing.filter((n) => String(n._id) !== String(noteId));
  setCachedNotes(userId, next, { markSessionSynced: sessionSyncedKeys.has(buildKey(userId, 'notes')) });
}

export function getCachedTeachers(userId) {
  const entry = readCacheEntry(userId, 'teachers');
  return Array.isArray(entry?.data) ? entry.data : null;
}

export function setCachedTeachers(userId, teachers, { markSessionSynced = true } = {}) {
  if (!Array.isArray(teachers)) return;
  writeCacheEntry(userId, 'teachers', teachers, { markSessionSynced });
}

export function getCachedAuditQueue(userId) {
  const entry = readCacheEntry(userId, 'auditQueue');
  return entry?.data || null;
}

export function setCachedAuditQueue(userId, payload, { markSessionSynced = true } = {}) {
  if (!payload || !Array.isArray(payload.pendingNotes)) return;
  writeCacheEntry(
    userId,
    'auditQueue',
    {
      pendingNotes: payload.pendingNotes,
      verifiedCount: Number(payload.verifiedCount || 0),
    },
    { markSessionSynced }
  );
}

// ============================
// Chat Sidebar & Messages Cache
// ============================

export function getCachedChatSidebar(userId) {
  const entry = readCacheEntry(userId, 'chatSidebar');
  return entry?.data || null;
}

export function setCachedChatSidebar(userId, sidebar, { markSessionSynced = false } = {}) {
  if (!sidebar || typeof sidebar !== 'object') return;
  const currentlyChatting = Array.isArray(sidebar.currentlyChatting) ? sidebar.currentlyChatting : [];
  const following = Array.isArray(sidebar.following) ? sidebar.following : [];
  const contacts = Array.isArray(sidebar.contacts) ? sidebar.contacts : [...currentlyChatting, ...following];
  const totalUnread =
    typeof sidebar.totalUnread === 'number'
      ? sidebar.totalUnread
      : contacts.reduce((acc, c) => acc + (c.unreadCount || 0), 0);

  writeCacheEntry(
    userId,
    'chatSidebar',
    { currentlyChatting, following, contacts, totalUnread },
    { markSessionSynced }
  );
}

export function getCachedActiveChat(userId) {
  const entry = readCacheEntry(userId, 'chatActive');
  return entry?.data || null;
}

export function setCachedActiveChat(userId, activeChat) {
  if (!isAuthorizedForUser(userId)) return;
  if (!activeChat || !activeChat.peer?._id) {
    writeCacheEntry(userId, 'chatActive', null);
    return;
  }
  writeCacheEntry(userId, 'chatActive', {
    peer: activeChat.peer,
    conversationId: activeChat.conversationId || null,
  });
}

export function getCachedChatMessages(userId, convId) {
  if (!convId) return null;
  const entry = readCacheEntry(userId, `chatMessages:${String(convId)}`);
  if (!entry || !Array.isArray(entry.data)) return null;
  return {
    messages: entry.data,
    cachedAt: entry.cachedAt,
    syncedInSession: sessionSyncedKeys.has(buildKey(userId, `chatMessages:${String(convId)}`)),
  };
}

export function setCachedChatMessages(userId, convId, messages, { markSessionSynced = false } = {}) {
  if (!convId || !Array.isArray(messages)) return;
  const trimmed =
    messages.length > MAX_CACHED_MESSAGES_PER_CONV
      ? messages.slice(messages.length - MAX_CACHED_MESSAGES_PER_CONV)
      : messages;
  writeCacheEntry(userId, `chatMessages:${String(convId)}`, trimmed, { markSessionSynced });
}

export function appendCachedChatMessage(userId, convId, msg) {
  if (!convId || !msg || !isAuthorizedForUser(userId)) return;
  const existing = getCachedChatMessages(userId, convId);
  if (!existing) return; // Only append to conversations already cached so partial lists aren't mistaken for full history
  const list = existing.messages;
  if (list.some((m) => String(m._id) === String(msg._id))) return;

  const isOwn = String(msg.senderId) === String(userId);
  let next;
  if (isOwn) {
    const tempIdx = list.findIndex(
      (m) => String(m._id).startsWith('temp-') && m.content === msg.content
    );
    if (tempIdx !== -1) {
      next = [...list];
      next[tempIdx] = msg;
    } else {
      next = [...list, msg];
    }
  } else {
    next = [...list, msg];
  }

  setCachedChatMessages(userId, convId, next, {
    markSessionSynced: existing.syncedInSession,
  });
}

export function updateCachedChatMessage(userId, convId, messageId, patch) {
  if (!convId || !messageId || !isAuthorizedForUser(userId)) return;
  const existing = getCachedChatMessages(userId, convId);
  if (!existing) return;
  const next = existing.messages.map((m) =>
    String(m._id) === String(messageId) ? { ...m, ...patch } : m
  );
  setCachedChatMessages(userId, convId, next, {
    markSessionSynced: existing.syncedInSession,
  });
}

export function removeCachedChatMessage(userId, convId, messageId) {
  if (!convId || !messageId || !isAuthorizedForUser(userId)) return;
  const existing = getCachedChatMessages(userId, convId);
  if (!existing) return;
  const next = existing.messages.filter((m) => String(m._id) !== String(messageId));
  setCachedChatMessages(userId, convId, next, {
    markSessionSynced: existing.syncedInSession,
  });
}

export function updateCachedChatReadStatus(userId, convId, readStatus) {
  if (!convId || !readStatus || !isAuthorizedForUser(userId)) return;
  const existing = getCachedChatMessages(userId, convId);
  if (!existing) return;
  const next = existing.messages.map((m) => {
    if (String(m.senderId) !== String(userId)) return m;
    if (readStatus === 'read' || (readStatus === 'delivered' && m.readStatus === 'sent')) {
      return { ...m, readStatus };
    }
    return m;
  });
  setCachedChatMessages(userId, convId, next, {
    markSessionSynced: existing.syncedInSession,
  });
}

/**
 * Updates cached chat sidebar in place when a socket message arrives (even while on another page).
 * Returns { knownPeer, totalUnread } so SocketContext can update badge without an extra HTTP roundtrip.
 */
export function updateCachedSidebarOnMessage(userId, msg, isViewingThisPeer = false) {
  if (!msg || !isAuthorizedForUser(userId)) return { knownPeer: false, totalUnread: null };
  const sidebar = getCachedChatSidebar(userId);
  if (!sidebar) return { knownPeer: false, totalUnread: null };

  const uid = String(userId);
  const isFromOther = String(msg.senderId) !== uid;
  const peerId = isFromOther ? String(msg.senderId) : String(msg.receiverId);
  const msgConvId = String(msg.conversationId || '');
  const preview =
    msg.messageType === 'shared_post'
      ? `Shared ${msg.sharedPost?.postType === 'note' ? 'Note' : 'Post'}`
      : msg.content || '';

  const inActive = sidebar.currentlyChatting.find((c) => String(c.user?._id) === peerId);
  const inFollow = sidebar.following.find((c) => String(c.user?._id) === peerId);
  const target = inActive || inFollow;
  if (!target) {
    return { knownPeer: false, totalUnread: sidebar.totalUnread };
  }

  const nextUnread =
    !isFromOther || isViewingThisPeer ? 0 : (target.unreadCount || 0) + 1;

  const updatedItem = {
    ...target,
    conversationId: msgConvId || target.conversationId,
    lastMessageText: preview,
    lastMessageAt: msg.createdAt || new Date().toISOString(),
    hasConversation: true,
    unreadCount: nextUnread,
  };

  const nextCurrentlyChatting = [
    updatedItem,
    ...sidebar.currentlyChatting.filter((c) => String(c.user?._id) !== peerId),
  ];
  const nextFollowing = sidebar.following.filter((c) => String(c.user?._id) !== peerId);
  const nextContacts = [...nextCurrentlyChatting, ...nextFollowing];
  const totalUnread = nextContacts.reduce((acc, c) => acc + (c.unreadCount || 0), 0);

  setCachedChatSidebar(
    userId,
    {
      currentlyChatting: nextCurrentlyChatting,
      following: nextFollowing,
      contacts: nextContacts,
      totalUnread,
    },
    { markSessionSynced: sessionSyncedKeys.has(buildKey(userId, 'chatSidebar')) }
  );

  return { knownPeer: true, totalUnread };
}

export function clearCachedUnreadForPeer(userId, peerId, convId = null) {
  if (!peerId || !isAuthorizedForUser(userId)) return null;
  const sidebar = getCachedChatSidebar(userId);
  if (!sidebar) return null;
  const pid = String(peerId);
  const mapper = (c) =>
    String(c.user?._id) === pid
      ? { ...c, conversationId: convId || c.conversationId, unreadCount: 0 }
      : c;
  const nextCurrentlyChatting = sidebar.currentlyChatting.map(mapper);
  const nextFollowing = sidebar.following.map(mapper);
  const nextContacts = [...nextCurrentlyChatting, ...nextFollowing];
  const totalUnread = nextContacts.reduce((acc, c) => acc + (c.unreadCount || 0), 0);

  setCachedChatSidebar(
    userId,
    {
      currentlyChatting: nextCurrentlyChatting,
      following: nextFollowing,
      contacts: nextContacts,
      totalUnread,
    },
    { markSessionSynced: sessionSyncedKeys.has(buildKey(userId, 'chatSidebar')) }
  );
  return totalUnread;
}
