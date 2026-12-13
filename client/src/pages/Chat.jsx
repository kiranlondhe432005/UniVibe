import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import Sidebar from '../components/Sidebar';
import Topbar from '../components/Topbar';
import { useAuth, API } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { resolveBackendUrl } from '../config/api';
import {
  isAuthorizedForUser,
  isCacheFresh,
  dedupeRequest,
  getCachedChatSidebar,
  setCachedChatSidebar,
  getCachedActiveChat,
  setCachedActiveChat,
  getCachedChatMessages,
  setCachedChatMessages,
  clearCachedUnreadForPeer,
} from '../utils/authCache';

function formatMessageTime(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function formatSidebarTime(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) {
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

function getInitials(name) {
  if (!name) return 'UV';
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export default function Chat() {
  const { user } = useAuth();
  const {
    socket,
    connected,
    isUserOnline,
    setUnreadChatCount,
    setActiveChatPeerId,
    openProfileModal,
    startCall,
  } = useSocket();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const requestedUserId = searchParams.get('userId');

  const uid = user?._id;
  const isDesktopInitial = typeof window === 'undefined' || window.innerWidth > 860;
  const initialSidebar = uid ? getCachedChatSidebar(uid) : null;
  const initialActive = uid && !requestedUserId && isDesktopInitial ? getCachedActiveChat(uid) : null;
  const initialMsgsEntry =
    uid && initialActive?.conversationId
      ? getCachedChatMessages(uid, initialActive.conversationId)
      : null;

  const [currentlyChatting, setCurrentlyChatting] = useState(() => initialSidebar?.currentlyChatting || []);
  const [followingContacts, setFollowingContacts] = useState(() => initialSidebar?.following || []);
  const [contacts, setContacts] = useState(() => initialSidebar?.contacts || []);
  const [loadingContacts, setLoadingContacts] = useState(() => !initialSidebar);
  const [search, setSearch] = useState('');
  const [usernameSearchResults, setUsernameSearchResults] = useState([]);
  const [searchingUsers, setSearchingUsers] = useState(false);

  const [activePeer, setActivePeer] = useState(() => initialActive?.peer || null);
  const [activeConvId, setActiveConvId] = useState(() => initialActive?.conversationId || null);
  const [messages, setMessages] = useState(() => initialMsgsEntry?.messages || []);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [inputMsg, setInputMsg] = useState('');
  const [sending, setSending] = useState(false);
  const [peerTyping, setPeerTyping] = useState(false);
  const [chatError, setChatError] = useState('');

  const [editingMessageId, setEditingMessageId] = useState(null);
  const [editDraft, setEditDraft] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingMessageId, setDeletingMessageId] = useState(null);

  const messagesEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const activeConvIdRef = useRef(activeConvId);
  const activePeerRef = useRef(activePeer);
  const contactsRef = useRef(contacts);
  const socketRef = useRef(socket);
  const connectedRef = useRef(connected);

  useEffect(() => {
    socketRef.current = socket;
  }, [socket]);

  useEffect(() => {
    connectedRef.current = connected;
  }, [connected]);

  useEffect(() => {
    contactsRef.current = contacts;
  }, [contacts]);

  useEffect(() => {
    activeConvIdRef.current = activeConvId;
  }, [activeConvId]);

  useEffect(() => {
    activePeerRef.current = activePeer;
    setActiveChatPeerId?.(activePeer?._id ? String(activePeer._id) : null);
  }, [activePeer, setActiveChatPeerId]);

  useEffect(() => {
    return () => {
      setActiveChatPeerId?.(null);
    };
  }, [setActiveChatPeerId]);

  // Keep socket room joined whenever socket connects or active conversation changes
  useEffect(() => {
    if (socket && connected && activeConvId) {
      socket.emit('chat:join', { conversationId: activeConvId });
    }
  }, [socket, connected, activeConvId]);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const loadSidebar = useCallback(async (force = false) => {
    if (!uid || !isAuthorizedForUser(uid)) {
      setLoadingContacts(false);
      return [];
    }

    const cached = getCachedChatSidebar(uid);
    if (cached) {
      setCurrentlyChatting(cached.currentlyChatting);
      setFollowingContacts(cached.following);
      setContacts(cached.contacts);
      setLoadingContacts(false);
      if (!force && isCacheFresh(uid, 'chatSidebar') && connectedRef.current) {
        return cached.contacts;
      }
    }

    try {
      const data = await dedupeRequest(`${uid}:chatSidebar`, async () => {
        const res = await axios.get(`${API}/chat/sidebar`);
        return res.data;
      });
      const activeList = Array.isArray(data?.currentlyChatting) ? data.currentlyChatting : [];
      const followList = Array.isArray(data?.following) ? data.following : [];
      const merged = Array.isArray(data?.contacts) ? data.contacts : [...activeList, ...followList];
      setCurrentlyChatting(activeList);
      setFollowingContacts(followList);
      setContacts(merged);
      setCachedChatSidebar(
        uid,
        {
          currentlyChatting: activeList,
          following: followList,
          contacts: merged,
          totalUnread: typeof data?.totalUnread === 'number' ? data.totalUnread : undefined,
        },
        { markSessionSynced: true }
      );
      if (typeof data?.totalUnread === 'number') {
        setUnreadChatCount?.(data.totalUnread);
      }
      return merged;
    } catch {
      if (!cached) {
        setCurrentlyChatting([]);
        setFollowingContacts([]);
        setContacts([]);
      }
      return cached?.contacts || [];
    } finally {
      setLoadingContacts(false);
    }
  }, [uid, setUnreadChatCount]);

  const promoteContactToTop = useCallback((peerId, conversationId, previewText, messageTime) => {
    const pid = String(peerId);
    const updater = (prev) => prev.map((c) => (String(c.user._id) === pid ? { ...c, conversationId, lastMessageText: previewText, lastMessageAt: messageTime, hasConversation: true, unreadCount: 0 } : c));
    setCurrentlyChatting((prev) => {
      const existing = prev.find((c) => String(c.user._id) === pid);
      if (existing) {
        const updated = { ...existing, conversationId, lastMessageText: previewText, lastMessageAt: messageTime, hasConversation: true, unreadCount: 0 };
        return [updated, ...prev.filter((c) => String(c.user._id) !== pid)];
      }
      return prev;
    });
    setFollowingContacts((prev) => {
      const match = prev.find((c) => String(c.user._id) === pid);
      if (match) {
        const updated = { ...match, conversationId, lastMessageText: previewText, lastMessageAt: messageTime, hasConversation: true, unreadCount: 0 };
        setCurrentlyChatting((curr) => [updated, ...curr.filter((c) => String(c.user._id) !== pid)]);
        return prev.filter((c) => String(c.user._id) !== pid);
      }
      return prev;
    });
    setContacts(updater);

    if (uid) {
      const cached = getCachedChatSidebar(uid);
      if (cached) {
        const match = cached.currentlyChatting.find((c) => String(c.user?._id) === pid)
          || cached.following.find((c) => String(c.user?._id) === pid);
        if (match) {
          const updatedItem = {
            ...match,
            conversationId: conversationId || match.conversationId,
            lastMessageText: previewText,
            lastMessageAt: messageTime,
            hasConversation: true,
            unreadCount: 0,
          };
          const nextActive = [updatedItem, ...cached.currentlyChatting.filter((c) => String(c.user?._id) !== pid)];
          const nextFollow = cached.following.filter((c) => String(c.user?._id) !== pid);
          const nextAll = [...nextActive, ...nextFollow];
          const totalUnread = nextAll.reduce((acc, c) => acc + (c.unreadCount || 0), 0);
          setCachedChatSidebar(
            uid,
            { currentlyChatting: nextActive, following: nextFollow, contacts: nextAll, totalUnread },
            { markSessionSynced: isCacheFresh(uid, 'chatSidebar') }
          );
          setUnreadChatCount?.(totalUnread);
        }
      }
    }
  }, [uid, setUnreadChatCount]);

  const openConversationWithPeer = useCallback(
    async (peerUser, knownConvId = null, options = {}) => {
      if (!peerUser?._id || !uid || !isAuthorizedForUser(uid)) return;
      const { forceRefresh = false } = options;
      const peerIdStr = String(peerUser._id);

      // Look up conversationId & unreadCount from current contacts if not passed
      const matchedContact = contactsRef.current.find((c) => String(c.user?._id) === peerIdStr);
      let convId = knownConvId || matchedContact?.conversationId || null;
      const hadUnread = Number(matchedContact?.unreadCount || 0) > 0;

      // If user clicked the already-open conversation that is already synced and has no unread messages, do nothing!
      if (
        !forceRefresh &&
        !hadUnread &&
        activePeerRef.current &&
        String(activePeerRef.current._id) === peerIdStr &&
        convId &&
        String(activeConvIdRef.current) === String(convId)
      ) {
        const existingEntry = getCachedChatMessages(uid, convId);
        if (existingEntry?.syncedInSession) {
          return;
        }
      }

      setChatError('');
      setEditingMessageId(null);
      setEditDraft('');
      setActivePeer(peerUser);
      activePeerRef.current = peerUser;
      setPeerTyping(false);

      let resolvedPeer = peerUser;
      if (!convId) {
        try {
          const { data } = await axios.post(`${API}/chat/conversations`, {
            participantId: peerUser._id,
          });
          convId = data?.conversationId;
          if (data?.peer) {
            resolvedPeer = data.peer;
            setActivePeer(data.peer);
            activePeerRef.current = data.peer;
          }
        } catch (err) {
          setChatError(err?.response?.data?.message || 'Unable to open conversation.');
          return;
        }
      }

      setActiveConvId(convId);
      activeConvIdRef.current = convId;
      setCachedActiveChat(uid, { peer: resolvedPeer, conversationId: convId });

      const clearUnread = (prev) =>
        prev.map((c) =>
          String(c.user._id) === peerIdStr
            ? { ...c, conversationId: convId, unreadCount: 0 }
            : c
        );
      setCurrentlyChatting(clearUnread);
      setFollowingContacts(clearUnread);
      setContacts(clearUnread);

      const nextUnreadTotal = clearCachedUnreadForPeer(uid, peerIdStr, convId);
      if (typeof nextUnreadTotal === 'number') {
        setUnreadChatCount?.(nextUnreadTotal);
      }

      if (!convId) return;

      const s = socketRef.current;
      if (s) {
        s.emit('chat:join', { conversationId: convId });
        if (hadUnread) {
          s.emit('chat:read', { conversationId: convId, senderId: peerIdStr });
        }
      }

      const cachedEntry = getCachedChatMessages(uid, convId);
      if (cachedEntry) {
        // Instantly display cached messages with ZERO loading spinner
        setMessages(cachedEntry.messages);
        setLoadingMessages(false);
        setTimeout(scrollToBottom, 30);

        // If already synced in this session, no unread messages, and socket is live -> skip server reload!
        if (!forceRefresh && cachedEntry.syncedInSession && !hadUnread && connectedRef.current) {
          return;
        }
      } else {
        setMessages([]);
        setLoadingMessages(true);
      }

      try {
        const list = await dedupeRequest(`${uid}:conv:${convId}`, async () => {
          const { data } = await axios.get(`${API}/chat/conversations/${convId}/messages`);
          return Array.isArray(data) ? data : [];
        });
        setCachedChatMessages(uid, convId, list, { markSessionSynced: true });
        if (String(activeConvIdRef.current) === String(convId)) {
          setMessages(list);
        }
        if (s && hadUnread) {
          s.emit('chat:read', { conversationId: convId, senderId: peerIdStr });
        }
      } catch (err) {
        if (!cachedEntry) {
          setChatError(err?.response?.data?.message || 'Unable to load chat history.');
        }
      } finally {
        setLoadingMessages(false);
        setTimeout(scrollToBottom, 50);
      }
    },
    [uid, scrollToBottom, setUnreadChatCount]
  );

  // Initial load + handle ?userId= param (even when already on /chat)
  useEffect(() => {
    let mounted = true;
    const init = async () => {
      const list = await loadSidebar(false);
      if (!mounted) return;
      if (requestedUserId) {
        const match = list.find((c) => String(c.user._id) === String(requestedUserId));
        if (match) {
          await openConversationWithPeer(match.user, match.conversationId);
        } else {
          try {
            const { data } = await axios.post(`${API}/chat/conversations`, {
              participantId: requestedUserId,
            });
            if (mounted && data?.peer) {
              await loadSidebar(true);
              await openConversationWithPeer(data.peer, data.conversationId);
            }
          } catch {}
        }
        setSearchParams({}, { replace: true });
      } else if (activePeerRef.current && activeConvIdRef.current) {
        // Reconcile restored cached active chat once in background if not yet synced this session
        const entry = uid ? getCachedChatMessages(uid, activeConvIdRef.current) : null;
        if (!entry?.syncedInSession) {
          await openConversationWithPeer(activePeerRef.current, activeConvIdRef.current);
        }
      } else if (list.length > 0 && !activePeerRef.current && window.innerWidth > 860) {
        await openConversationWithPeer(list[0].user, list[0].conversationId);
      }
    };
    init();
    return () => {
      mounted = false;
    };
  }, [uid, loadSidebar, openConversationWithPeer, requestedUserId, setSearchParams]);

  // Search registered UniVibe users by username
  useEffect(() => {
    const q = search.trim().replace(/^@/, '');
    if (!q) {
      setUsernameSearchResults([]);
      setSearchingUsers(false);
      return;
    }

    let cancelled = false;
    setSearchingUsers(true);
    const timer = setTimeout(async () => {
      try {
        const { data } = await axios.get(`${API}/chat/search`, { params: { q } });
        if (!cancelled && Array.isArray(data)) {
          setUsernameSearchResults(data);
        }
      } catch {
        if (!cancelled) setUsernameSearchResults([]);
      } finally {
        if (!cancelled) setSearchingUsers(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search]);

  // Real-time Socket.IO chat listeners
  useEffect(() => {
    if (!socket || !user?._id) return;

    const handleIncomingMessage = (msg) => {
      if (!msg) return;
      const msgConvId = String(msg.conversationId);
      const isActive = activeConvIdRef.current && String(activeConvIdRef.current) === msgConvId;
      const isFromOther = String(msg.senderId) !== String(user._id);
      const peerId = isFromOther ? String(msg.senderId) : String(msg.receiverId);
      const preview =
        msg.messageType === 'shared_post'
          ? `Shared ${msg.sharedPost?.postType === 'note' ? 'Note' : 'Post'}`
          : msg.content || '';

      if (isActive) {
        setMessages((prev) => {
          if (prev.some((m) => String(m._id) === String(msg._id))) return prev;
          let next;
          if (!isFromOther) {
            const tempIdx = prev.findIndex(
              (m) => String(m._id).startsWith('temp-') && m.content === msg.content
            );
            if (tempIdx !== -1) {
              next = [...prev];
              next[tempIdx] = msg;
            } else {
              next = [...prev, msg];
            }
          } else {
            next = [...prev, msg];
          }
          setCachedChatMessages(user._id, msgConvId, next, { markSessionSynced: true });
          return next;
        });
        setPeerTyping(false);
        setTimeout(scrollToBottom, 40);

        if (isFromOther) {
          socket.emit('chat:read', {
            conversationId: msgConvId,
            senderId: String(msg.senderId),
          });
          const nextTotal = clearCachedUnreadForPeer(user._id, peerId, msgConvId);
          if (typeof nextTotal === 'number') {
            setUnreadChatCount?.(nextTotal);
          }
        }
      }

      const knownPeer = contactsRef.current.some((c) => String(c.user?._id) === peerId);
      if (knownPeer) {
        if (isActive || !isFromOther) {
          promoteContactToTop(peerId, msgConvId, preview, msg.createdAt);
        } else {
          setCurrentlyChatting((prev) => {
            const existing = prev.find((c) => String(c.user._id) === peerId);
            if (!existing) return prev;
            const updated = {
              ...existing,
              conversationId: msgConvId,
              lastMessageText: preview,
              lastMessageAt: msg.createdAt,
              hasConversation: true,
              unreadCount: (existing.unreadCount || 0) + 1,
            };
            return [updated, ...prev.filter((c) => String(c.user._id) !== peerId)];
          });
        }
      } else {
        loadSidebar(true);
      }
    };

    const handleTyping = ({ conversationId, userId: typistId, isTyping } = {}) => {
      if (
        activePeerRef.current &&
        String(typistId) === String(activePeerRef.current._id) &&
        (!conversationId || String(conversationId) === String(activeConvIdRef.current))
      ) {
        setPeerTyping(Boolean(isTyping));
      }
    };

    const handleStatusUpdate = ({ conversationId, readStatus } = {}) => {
      if (!conversationId || !readStatus) return;
      if (activeConvIdRef.current && String(activeConvIdRef.current) === String(conversationId)) {
        setMessages((prev) => {
          const next = prev.map((m) => {
            if (String(m.senderId) !== String(user._id)) return m;
            if (readStatus === 'read' || (readStatus === 'delivered' && m.readStatus === 'sent')) {
              return { ...m, readStatus };
            }
            return m;
          });
          setCachedChatMessages(user._id, conversationId, next, { markSessionSynced: true });
          return next;
        });
      }
    };

    const handleMessageEdited = ({ conversationId, messageId, content, isEdited, editedAt } = {}) => {
      if (!conversationId || !messageId) return;
      if (activeConvIdRef.current && String(activeConvIdRef.current) === String(conversationId)) {
        setMessages((prev) => {
          const next = prev.map((m) =>
            String(m._id) === String(messageId)
              ? { ...m, content, isEdited: Boolean(isEdited), editedAt }
              : m
          );
          setCachedChatMessages(user._id, conversationId, next, { markSessionSynced: true });
          return next;
        });
      }
    };

    const handleMessageDeleted = ({ conversationId, messageId } = {}) => {
      if (!conversationId || !messageId) return;
      if (activeConvIdRef.current && String(activeConvIdRef.current) === String(conversationId)) {
        setMessages((prev) => {
          const next = prev.filter((m) => String(m._id) !== String(messageId));
          setCachedChatMessages(user._id, conversationId, next, { markSessionSynced: true });
          return next;
        });
        setEditingMessageId((cur) => (String(cur) === String(messageId) ? null : cur));
      }
    };

    socket.on('chat:message', handleIncomingMessage);
    socket.on('chat:typing', handleTyping);
    socket.on('chat:status_update', handleStatusUpdate);
    socket.on('chat:message_edited', handleMessageEdited);
    socket.on('chat:message_deleted', handleMessageDeleted);

    return () => {
      socket.off('chat:message', handleIncomingMessage);
      socket.off('chat:typing', handleTyping);
      socket.off('chat:status_update', handleStatusUpdate);
      socket.off('chat:message_edited', handleMessageEdited);
      socket.off('chat:message_deleted', handleMessageDeleted);
    };
  }, [socket, user?._id, loadSidebar, promoteContactToTop, setUnreadChatCount, scrollToBottom]);

  const handleInputChange = (val) => {
    setInputMsg(val);
    if (!socket || !activePeer?._id) return;

    socket.emit('chat:typing', {
      conversationId: activeConvId,
      receiverId: String(activePeer._id),
      isTyping: Boolean(val.trim()),
    });

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      socket.emit('chat:typing', {
        conversationId: activeConvId,
        receiverId: String(activePeer._id),
        isTyping: false,
      });
    }, 1500);
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    const text = inputMsg.trim();
    if (!text || !activePeer?._id) return;

    setChatError('');
    const targetPeerId = String(activePeer._id);
    const targetConvId = activeConvId;
    const nowIso = new Date().toISOString();

    if (socket && connected) {
      const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const optimisticMsg = {
        _id: tempId,
        conversationId: targetConvId,
        senderId: user._id,
        receiverId: targetPeerId,
        messageType: 'text',
        content: text,
        readStatus: 'sent',
        createdAt: nowIso,
      };

      setInputMsg('');
      setMessages((prev) => {
        const next = [...prev, optimisticMsg];
        if (targetConvId) setCachedChatMessages(uid, targetConvId, next, { markSessionSynced: true });
        return next;
      });
      promoteContactToTop(targetPeerId, targetConvId, text, nowIso);
      setTimeout(scrollToBottom, 20);

      socket.emit('chat:typing', {
        conversationId: targetConvId,
        receiverId: targetPeerId,
        isTyping: false,
      });

      socket.emit(
        'chat:send',
        {
          conversationId: targetConvId,
          receiverId: targetPeerId,
          messageType: 'text',
          content: text,
        },
        (ack) => {
          if (ack?.ok && ack.message) {
            const finalConvId = ack.conversationId || targetConvId;
            if (!targetConvId && ack.conversationId) {
              setActiveConvId(ack.conversationId);
              setCachedActiveChat(uid, { peer: activePeerRef.current, conversationId: ack.conversationId });
            }
            setMessages((prev) => {
              const hasReal = prev.some((m) => String(m._id) === String(ack.message._id));
              const next = hasReal
                ? prev.filter((m) => String(m._id) !== tempId)
                : prev.map((m) => (String(m._id) === tempId ? ack.message : m));
              if (finalConvId) setCachedChatMessages(uid, finalConvId, next, { markSessionSynced: true });
              return next;
            });
            promoteContactToTop(targetPeerId, finalConvId, text, ack.message.createdAt);
          } else {
            setMessages((prev) => {
              const next = prev.filter((m) => String(m._id) !== tempId);
              if (targetConvId) setCachedChatMessages(uid, targetConvId, next, { markSessionSynced: true });
              return next;
            });
            setChatError(ack?.error || 'Failed to send message.');
          }
        }
      );
      return;
    }

    // REST fallback if socket is reconnecting
    if (sending) return;
    setSending(true);
    try {
      const { data } = await axios.post(`${API}/chat/messages`, {
        conversationId: targetConvId,
        receiverId: targetPeerId,
        messageType: 'text',
        content: text,
      });
      setInputMsg('');
      const resolvedConvId = targetConvId || (data?.conversation?._id ? String(data.conversation._id) : null);
      if (!targetConvId && resolvedConvId) {
        setActiveConvId(resolvedConvId);
        setCachedActiveChat(uid, { peer: activePeerRef.current, conversationId: resolvedConvId });
      }
      if (data?.message) {
        setMessages((prev) => {
          if (prev.some((m) => String(m._id) === String(data.message._id))) return prev;
          const next = [...prev, data.message];
          if (resolvedConvId) setCachedChatMessages(uid, resolvedConvId, next, { markSessionSynced: true });
          return next;
        });
        promoteContactToTop(targetPeerId, resolvedConvId, text, data.message.createdAt);
      }
      setTimeout(scrollToBottom, 40);
    } catch (err) {
      setChatError(err?.response?.data?.message || 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const startEditingMessage = (msg) => {
    setChatError('');
    setEditingMessageId(String(msg._id));
    setEditDraft(msg.content || '');
  };

  const cancelEditingMessage = () => {
    setEditingMessageId(null);
    setEditDraft('');
  };

  const handleSaveEdit = async (msgId) => {
    const trimmed = editDraft.trim();
    if (!trimmed || savingEdit) return;
    setSavingEdit(true);
    setChatError('');
    const convId = activeConvIdRef.current;

    if (socket && connected) {
      socket.emit('chat:edit', { messageId: msgId, content: trimmed }, (ack) => {
        setSavingEdit(false);
        if (ack?.ok && ack.message) {
          setMessages((prev) => {
            const next = prev.map((m) =>
              String(m._id) === String(msgId)
                ? { ...m, content: ack.message.content, isEdited: true, editedAt: ack.message.editedAt }
                : m
            );
            if (convId) setCachedChatMessages(uid, convId, next, { markSessionSynced: true });
            return next;
          });
          setEditingMessageId(null);
          setEditDraft('');
        } else {
          setChatError(ack?.error || 'Failed to edit message.');
        }
      });
      return;
    }

    try {
      const { data } = await axios.put(`${API}/chat/messages/${msgId}`, { content: trimmed });
      if (data?.message) {
        setMessages((prev) => {
          const next = prev.map((m) =>
            String(m._id) === String(msgId)
              ? { ...m, content: data.message.content, isEdited: true, editedAt: data.message.editedAt }
              : m
          );
          if (convId) setCachedChatMessages(uid, convId, next, { markSessionSynced: true });
          return next;
        });
      }
      setEditingMessageId(null);
      setEditDraft('');
    } catch (err) {
      setChatError(err?.response?.data?.message || 'Failed to edit message.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteMessage = async (msgId) => {
    if (!msgId || deletingMessageId) return;
    setDeletingMessageId(String(msgId));
    setChatError('');
    const convId = activeConvIdRef.current;

    if (socket && connected) {
      socket.emit('chat:delete', { messageId: msgId }, (ack) => {
        setDeletingMessageId(null);
        if (ack?.ok) {
          setMessages((prev) => {
            const next = prev.filter((m) => String(m._id) !== String(msgId));
            if (convId) setCachedChatMessages(uid, convId, next, { markSessionSynced: true });
            return next;
          });
          if (String(editingMessageId) === String(msgId)) {
            setEditingMessageId(null);
            setEditDraft('');
          }
        } else {
          setChatError(ack?.error || 'Failed to delete message.');
        }
      });
      return;
    }

    try {
      await axios.delete(`${API}/chat/messages/${msgId}`);
      setMessages((prev) => {
        const next = prev.filter((m) => String(m._id) !== String(msgId));
        if (convId) setCachedChatMessages(uid, convId, next, { markSessionSynced: true });
        return next;
      });
      if (String(editingMessageId) === String(msgId)) {
        setEditingMessageId(null);
        setEditDraft('');
      }
    } catch (err) {
      setChatError(err?.response?.data?.message || 'Failed to delete message.');
    } finally {
      setDeletingMessageId(null);
    }
  };

  const qLower = search.trim().replace(/^@/, '').toLowerCase();
  const matchesQuery = (c) =>
    !qLower ||
    c.user.name?.toLowerCase().includes(qLower) ||
    c.user.username?.toLowerCase().includes(qLower);

  const filteredCurrentlyChatting = currentlyChatting.filter(matchesQuery);
  const filteredFollowing = followingContacts.filter(matchesQuery);
  const filteredContacts = contacts.filter(matchesQuery);
  const existingPeerIds = new Set(contacts.map((c) => String(c.user._id)));
  const extraUsernameUsers = qLower
    ? usernameSearchResults.filter((u) => !existingPeerIds.has(String(u._id)))
    : [];

  const peerOnline = activePeer?._id
    ? (connected ? isUserOnline(activePeer._id) : Boolean(activePeer.online))
    : false;

  const renderContactRow = (item) => {
    const peer = item.user;
    const pid = String(peer._id);
    const isActive = activePeer && String(activePeer._id) === pid;
    const online = connected ? isUserOnline(pid) : Boolean(peer.online);
    const avatar = peer.profilePicture || peer.avatar;

    return (
      <div
        key={pid}
        onClick={() => openConversationWithPeer(peer, item.conversationId)}
        style={{
          padding: '0.675rem 0.75rem',
          borderRadius: '0.75rem',
          border: '1px solid',
          borderColor: isActive ? '#111827' : '#E5E7EB',
          backgroundColor: isActive ? '#F3F4F6' : '#FFFFFF',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem',
          transition: 'all 0.15s',
        }}
      >
        <div style={{ position: 'relative', flexShrink: 0 }}>
          {avatar ? (
            <img
              src={avatar}
              alt={peer.name}
              style={{ width: 40, height: 40, borderRadius: '50%', objectFit: 'cover' }}
            />
          ) : (
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: '50%',
                backgroundColor: '#111827',
                color: '#FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 700,
                fontSize: '0.8125rem',
              }}
            >
              {getInitials(peer.name)}
            </div>
          )}
          <span
            title={online ? 'Online' : 'Offline'}
            style={{
              position: 'absolute',
              bottom: 0,
              right: 0,
              width: 11,
              height: 11,
              borderRadius: '50%',
              backgroundColor: online ? '#10B981' : '#9CA3AF',
              border: '2px solid #FFFFFF',
            }}
          />
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 4 }}>
            <span style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#111827', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {peer.name}
            </span>
            <span style={{ fontSize: '0.625rem', color: '#9CA3AF', flexShrink: 0 }}>
              {formatSidebarTime(item.lastMessageAt)}
            </span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
            <p style={{ fontSize: '0.75rem', color: '#6B7280', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', margin: 0 }}>
              {item.lastMessageText || `@${peer.username}`}
            </p>
            {item.unreadCount > 0 && (
              <span
                style={{
                  minWidth: 18,
                  height: 18,
                  padding: '0 5px',
                  borderRadius: 9999,
                  backgroundColor: '#2563EB',
                  color: '#FFFFFF',
                  fontSize: '0.625rem',
                  fontWeight: 800,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {item.unreadCount}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="sidebar-layout">
      <Sidebar />
      <div className="main-content">
        <Topbar />
        <main className="uv-main" style={{ paddingBottom: '1rem' }}>
          <div className="uv-chat-shell" style={{ maxWidth: 1320, margin: '0 auto' }}>
            {/* Left Sidebar: Currently Chatting & Following */}
            <div
              className={`card${activePeer ? ' uv-chat-pane-hidden' : ''}`}
              style={{
                padding: '1rem',
                backgroundColor: '#FFFFFF',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.75rem',
                overflow: 'hidden',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                <div style={{ minWidth: 0 }}>
                  <h2 style={{ fontSize: '1.125rem', fontWeight: 800, color: '#111827', margin: 0 }}>
                    UniVibe Chat
                  </h2>
                  <span style={{ fontSize: '0.6875rem', color: '#6B7280' }}>
                    Currently Chatting &amp; Following
                  </span>
                </div>
                <span
                  className={`badge ${connected ? 'badge-green' : 'badge-amber'}`}
                  style={{ fontSize: '0.6875rem', flexShrink: 0 }}
                >
                  {connected ? 'Live Socket' : 'Connecting...'}
                </span>
              </div>

              {/* Search by username */}
              <div style={{ position: 'relative' }}>
                <span
                  className="material-symbols-outlined"
                  style={{
                    position: 'absolute',
                    left: 10,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    fontSize: 17,
                    color: '#9CA3AF',
                  }}
                >
                  search
                </span>
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Find users by @username..."
                  className="form-input"
                  style={{ paddingLeft: '2.1rem', fontSize: '0.8125rem', paddingTop: '0.5rem', paddingBottom: '0.5rem' }}
                />
              </div>

              {/* Two-Section Contacts List */}
              <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.65rem', paddingRight: 2 }}>
                {loadingContacts ? (
                  <div style={{ padding: '2rem', textAlign: 'center', fontSize: '0.8125rem', color: '#6B7280' }}>
                    <div className="spinner" style={{ margin: '0 auto 0.5rem' }} />
                    Loading your contacts...
                  </div>
                ) : filteredContacts.length === 0 && extraUsernameUsers.length === 0 ? (
                  <div style={{ padding: '1.75rem 0.75rem', textAlign: 'center', fontSize: '0.8125rem', color: '#6B7280' }}>
                    {searchingUsers
                      ? 'Searching usernames...'
                      : contacts.length === 0
                      ? 'Follow classmates or search a @username above to start chatting.'
                      : 'No users match your search.'}
                  </div>
                ) : qLower ? (
                  <>
                    {filteredContacts.map(renderContactRow)}
                    {extraUsernameUsers.length > 0 && (
                      <div style={{ marginTop: '0.35rem' }}>
                        <div style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#6B7280', textTransform: 'uppercase', padding: '0.25rem 0.25rem' }}>
                          Directory Matches
                        </div>
                        {extraUsernameUsers.map((peer) => {
                          const pid = String(peer._id);
                          const online = connected ? isUserOnline(pid) : Boolean(peer.online);
                          const avatar = peer.profilePicture || peer.avatar;
                          return (
                            <div
                              key={pid}
                              onClick={() => openConversationWithPeer(peer, null)}
                              style={{
                                padding: '0.6rem 0.75rem',
                                borderRadius: '0.75rem',
                                border: '1px solid #E5E7EB',
                                backgroundColor: '#F9FAFB',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.75rem',
                                marginTop: '0.35rem',
                              }}
                            >
                              <div style={{ position: 'relative', flexShrink: 0 }}>
                                {avatar ? (
                                  <img src={avatar} alt={peer.name} style={{ width: 36, height: 36, borderRadius: '50%', objectFit: 'cover' }} />
                                ) : (
                                  <div style={{ width: 36, height: 36, borderRadius: '50%', backgroundColor: '#111827', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.75rem' }}>
                                    {getInitials(peer.name)}
                                  </div>
                                )}
                                <span
                                  style={{
                                    position: 'absolute',
                                    bottom: 0,
                                    right: 0,
                                    width: 10,
                                    height: 10,
                                    borderRadius: '50%',
                                    backgroundColor: online ? '#10B981' : '#9CA3AF',
                                    border: '2px solid #FFFFFF',
                                  }}
                                />
                              </div>
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#111827' }}>{peer.name}</div>
                                <div style={{ fontSize: '0.6875rem', color: '#6B7280' }}>@{peer.username}</div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    {/* Section 1: Currently Chatting */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.125rem 0.25rem' }}>
                        <span style={{ fontSize: '0.6875rem', fontWeight: 800, color: '#374151', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                          Currently Chatting
                        </span>
                        <span style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#6B7280' }}>
                          {filteredCurrentlyChatting.length}
                        </span>
                      </div>
                      {filteredCurrentlyChatting.length > 0 ? (
                        filteredCurrentlyChatting.map(renderContactRow)
                      ) : (
                        <div style={{ padding: '0.625rem 0.75rem', borderRadius: '0.625rem', backgroundColor: '#F9FAFB', border: '1px dashed #E5E7EB', fontSize: '0.75rem', color: '#6B7280' }}>
                          No active chats yet. Click someone under Following to start.
                        </div>
                      )}
                    </div>

                    {/* Section 2: Following */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginTop: '0.25rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.125rem 0.25rem' }}>
                        <span style={{ fontSize: '0.6875rem', fontWeight: 800, color: '#374151', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                          Following
                        </span>
                        <span style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#6B7280' }}>
                          {filteredFollowing.length}
                        </span>
                      </div>
                      {filteredFollowing.length > 0 ? (
                        filteredFollowing.map(renderContactRow)
                      ) : (
                        <div style={{ padding: '0.625rem 0.75rem', borderRadius: '0.625rem', backgroundColor: '#F9FAFB', border: '1px dashed #E5E7EB', fontSize: '0.75rem', color: '#6B7280' }}>
                          {filteredCurrentlyChatting.length > 0
                            ? 'All followed users have active conversations above.'
                            : 'Follow classmates to see them listed here.'}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Right Pane: Individual Chat Window */}
            <div
              className={`card${!activePeer ? ' uv-chat-pane-hidden' : ''}`}
              style={{
                backgroundColor: '#FFFFFF',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                padding: 0,
              }}
            >
              {!activePeer ? (
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '2rem', textAlign: 'center', color: '#6B7280' }}>
                  <span className="material-symbols-outlined" style={{ fontSize: 54, color: '#D1D5DB', marginBottom: '0.75rem' }}>
                    forum
                  </span>
                  <h3 style={{ fontSize: '1.125rem', fontWeight: 800, color: '#111827', marginBottom: '0.35rem' }}>
                    Select a person to start chatting
                  </h3>
                  <p style={{ fontSize: '0.8125rem', maxWidth: 380 }}>
                    Choose someone from your Following sidebar or search by their UniVibe <code>@username</code> to send real-time messages or start a voice/video call.
                  </p>
                </div>
              ) : (
                <>
                  {/* Chat Header */}
                  <div
                    style={{
                      padding: '0.75rem 1rem',
                      borderBottom: '1px solid #E5E7EB',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '0.625rem',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
                      <button
                        type="button"
                        className="btn btn-secondary uv-chat-back-btn"
                        onClick={() => {
                          setActivePeer(null);
                          setActiveConvId(null);
                          setEditingMessageId(null);
                          if (uid) setCachedActiveChat(uid, null);
                        }}
                        style={{ padding: '0.35rem 0.55rem', fontSize: '0.75rem', flexShrink: 0 }}
                        title="Back to contacts"
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: 17 }}>arrow_back</span>
                      </button>
                      <div
                        onClick={() => openProfileModal(activePeer)}
                        style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', cursor: 'pointer', minWidth: 0 }}
                        title="View profile popup"
                      >
                      <div style={{ position: 'relative', flexShrink: 0 }}>
                        {activePeer.profilePicture || activePeer.avatar ? (
                          <img
                            src={activePeer.profilePicture || activePeer.avatar}
                            alt={activePeer.name}
                            style={{ width: 42, height: 42, borderRadius: '50%', objectFit: 'cover' }}
                          />
                        ) : (
                          <div
                            style={{
                              width: 42,
                              height: 42,
                              borderRadius: '50%',
                              backgroundColor: '#111827',
                              color: '#FFFFFF',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontWeight: 700,
                            }}
                          >
                            {getInitials(activePeer.name)}
                          </div>
                        )}
                        <span
                          style={{
                            position: 'absolute',
                            bottom: 0,
                            right: 0,
                            width: 11,
                            height: 11,
                            borderRadius: '50%',
                            backgroundColor: peerOnline ? '#10B981' : '#9CA3AF',
                            border: '2px solid #FFFFFF',
                          }}
                        />
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <h3 style={{ fontSize: '0.9375rem', fontWeight: 800, color: '#111827', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {activePeer.name}
                        </h3>
                        <span style={{ fontSize: '0.75rem', color: peerTyping ? '#2563EB' : peerOnline ? '#10B981' : '#6B7280', fontWeight: 600 }}>
                          {peerTyping
                            ? 'Typing...'
                            : `${peerOnline ? '● Online' : 'Offline'} • @${activePeer.username}`}
                        </span>
                      </div>
                      </div>
                    </div>

                    {/* Voice & Live Video Call Buttons */}
                    <div style={{ display: 'flex', gap: '0.4rem', flexShrink: 0 }}>
                      <button
                        type="button"
                        onClick={() => startCall(activePeer, 'voice')}
                        className="btn btn-secondary btn-press"
                        style={{ padding: '0.45rem 0.65rem', fontSize: '0.75rem' }}
                        title="Start Voice Call"
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: 18, color: '#16A34A' }}>
                          call
                        </span>
                        <span className="uv-hide-xs">Voice</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => startCall(activePeer, 'video')}
                        className="btn btn-secondary btn-press"
                        style={{ padding: '0.45rem 0.65rem', fontSize: '0.75rem' }}
                        title="Start Live Video Call"
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: 18, color: '#2563EB' }}>
                          videocam
                        </span>
                        <span className="uv-hide-xs">Video</span>
                      </button>
                    </div>
                  </div>

                  {/* Message Scroll Area */}
                  <div
                    style={{
                      flex: 1,
                      padding: '1.25rem',
                      overflowY: 'auto',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.875rem',
                      backgroundColor: '#F9FAFB',
                    }}
                  >
                    {loadingMessages ? (
                      <div style={{ padding: '2rem', textAlign: 'center', color: '#6B7280', fontSize: '0.8125rem' }}>
                        <div className="spinner" style={{ margin: '0 auto 0.5rem' }} />
                        Loading conversation history...
                      </div>
                    ) : messages.length === 0 ? (
                      <div style={{ margin: 'auto', textAlign: 'center', color: '#6B7280', fontSize: '0.8125rem' }}>
                        No messages with <strong>{activePeer.name}</strong> yet. Say hello!
                      </div>
                    ) : (
                      messages.map((m, idx) => {
                        const isMe = String(m.senderId) === String(user?._id);
                        const isShared = m.messageType === 'shared_post' && m.sharedPost;
                        const sp = m.sharedPost;
                        const isEditingThis = editingMessageId && String(editingMessageId) === String(m._id);

                        return (
                          <div
                            key={m._id || idx}
                            style={{
                              alignSelf: isMe ? 'flex-end' : 'flex-start',
                              maxWidth: '80%',
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: isMe ? 'flex-end' : 'flex-start',
                            }}
                          >
                            {isEditingThis ? (
                              <form
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  handleSaveEdit(m._id);
                                }}
                                style={{
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: '0.5rem',
                                  backgroundColor: '#FFFFFF',
                                  border: '1.5px solid #111827',
                                  borderRadius: '0.875rem',
                                  padding: '0.625rem',
                                  minWidth: 220,
                                  maxWidth: '100%',
                                }}
                              >
                                <input
                                  type="text"
                                  value={editDraft}
                                  onChange={(e) => setEditDraft(e.target.value)}
                                  className="form-input"
                                  style={{ fontSize: '0.8125rem', padding: '0.45rem 0.65rem' }}
                                  autoFocus
                                />
                                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.375rem' }}>
                                  <button
                                    type="button"
                                    onClick={cancelEditingMessage}
                                    className="btn btn-secondary"
                                    style={{ padding: '0.3rem 0.65rem', fontSize: '0.75rem' }}
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="submit"
                                    disabled={savingEdit || !editDraft.trim()}
                                    className="btn btn-primary"
                                    style={{ padding: '0.3rem 0.75rem', fontSize: '0.75rem' }}
                                  >
                                    {savingEdit ? 'Saving...' : 'Save'}
                                  </button>
                                </div>
                              </form>
                            ) : isShared ? (
                              <div
                                style={{
                                  width: 310,
                                  maxWidth: '100%',
                                  borderRadius: '1rem',
                                  overflow: 'hidden',
                                  backgroundColor: '#FFFFFF',
                                  border: isMe ? '1.5px solid #111827' : '1px solid #E5E7EB',
                                  boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
                                }}
                              >
                                <div
                                  style={{
                                    padding: '0.5rem 0.75rem',
                                    backgroundColor: sp.postType === 'note' ? '#ECFDF5' : '#EFF6FF',
                                    borderBottom: '1px solid #E5E7EB',
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    fontSize: '0.6875rem',
                                    fontWeight: 700,
                                    color: sp.postType === 'note' ? '#15803D' : '#1D4ED8',
                                  }}
                                >
                                  <span>{sp.postType === 'note' ? '📚 Shared Study Note' : '📰 Shared Feed Post'}</span>
                                  {sp.course && <span>{sp.course}</span>}
                                </div>

                                {sp.imageUrl && (
                                  <img
                                    src={resolveBackendUrl(sp.imageUrl)}
                                    alt="Shared attachment"
                                    style={{ width: '100%', maxHeight: 160, objectFit: 'cover', display: 'block' }}
                                  />
                                )}

                                <div style={{ padding: '0.75rem' }}>
                                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#6B7280', marginBottom: 4 }}>
                                    By {sp.authorName || 'UniVibe Member'}
                                    {sp.authorUsername ? ` (@${sp.authorUsername})` : ''}
                                  </div>
                                  {sp.title && sp.postType === 'note' && (
                                    <div style={{ fontSize: '0.875rem', fontWeight: 700, color: '#111827', marginBottom: 4 }}>
                                      {sp.title}
                                    </div>
                                  )}
                                  <p
                                    style={{
                                      fontSize: '0.8125rem',
                                      color: '#1F2937',
                                      margin: '0 0 0.625rem',
                                      lineHeight: 1.45,
                                      display: '-webkit-box',
                                      WebkitLineClamp: 3,
                                      WebkitBoxOrient: 'vertical',
                                      overflow: 'hidden',
                                    }}
                                  >
                                    {sp.content || sp.fileName || sp.title}
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => navigate(sp.link || (sp.postType === 'note' ? '/notes' : '/feed'))}
                                    className="btn btn-primary btn-press"
                                    style={{ width: '100%', fontSize: '0.75rem', padding: '0.4rem 0.75rem' }}
                                  >
                                    <span>Open Original {sp.postType === 'note' ? 'Note' : 'Post'}</span>
                                    <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                                      open_in_new
                                    </span>
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div
                                style={{
                                  padding: '0.675rem 1rem',
                                  borderRadius: isMe ? '1rem 1rem 0.25rem 1rem' : '1rem 1rem 1rem 0.25rem',
                                  backgroundColor: isMe ? '#111827' : '#FFFFFF',
                                  color: isMe ? '#FFFFFF' : '#111827',
                                  border: isMe ? 'none' : '1px solid #E5E7EB',
                                  fontSize: '0.875rem',
                                  lineHeight: 1.5,
                                  boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
                                  wordBreak: 'break-word',
                                }}
                              >
                                {m.content}
                              </div>
                            )}

                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                                fontSize: '0.625rem',
                                color: '#9CA3AF',
                                marginTop: 3,
                              }}
                            >
                              <span>{formatMessageTime(m.createdAt)}</span>
                              {m.isEdited && (
                                <span style={{ fontStyle: 'italic', color: '#6B7280' }}>(edited)</span>
                              )}
                              {isMe && (
                                <span
                                  className="material-symbols-outlined"
                                  title={m.readStatus === 'read' ? 'Read' : m.readStatus === 'delivered' ? 'Delivered' : 'Sent'}
                                  style={{
                                    fontSize: 14,
                                    color: m.readStatus === 'read' ? '#3B82F6' : '#9CA3AF',
                                  }}
                                >
                                  {m.readStatus === 'sent' ? 'done' : 'done_all'}
                                </span>
                              )}
                              {isMe && m._id && !isEditingThis && (
                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 2, marginLeft: 4 }}>
                                  {!isShared && (
                                    <button
                                      type="button"
                                      onClick={() => startEditingMessage(m)}
                                      title="Edit message"
                                      style={{
                                        border: 'none',
                                        background: 'transparent',
                                        color: '#6B7280',
                                        cursor: 'pointer',
                                        padding: '2px 4px',
                                        borderRadius: 4,
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                      }}
                                    >
                                      <span className="material-symbols-outlined" style={{ fontSize: 13 }}>edit</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteMessage(m._id)}
                                    disabled={deletingMessageId === String(m._id)}
                                    title="Delete message"
                                    style={{
                                      border: 'none',
                                      background: 'transparent',
                                      color: '#DC2626',
                                      cursor: 'pointer',
                                      padding: '2px 4px',
                                      borderRadius: 4,
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      opacity: deletingMessageId === String(m._id) ? 0.5 : 1,
                                    }}
                                  >
                                    <span className="material-symbols-outlined" style={{ fontSize: 13 }}>delete</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                    <div ref={messagesEndRef} />
                  </div>

                  {chatError && (
                    <div style={{ padding: '0.5rem 1.25rem', backgroundColor: '#FEF2F2', color: '#B91C1C', fontSize: '0.75rem', borderTop: '1px solid #FECACA' }}>
                      {chatError}
                    </div>
                  )}

                  {/* Input Bar */}
                  <form
                    onSubmit={handleSendMessage}
                    style={{
                      padding: '0.875rem 1.25rem',
                      borderTop: '1px solid #E5E7EB',
                      display: 'flex',
                      gap: '0.75rem',
                      backgroundColor: '#FFFFFF',
                    }}
                  >
                    <input
                      type="text"
                      value={inputMsg}
                      onChange={(e) => handleInputChange(e.target.value)}
                      placeholder={`Message @${activePeer.username}...`}
                      className="form-input"
                      style={{ flex: 1 }}
                    />
                    <button
                      type="submit"
                      disabled={sending || !inputMsg.trim()}
                      className="btn btn-primary btn-press"
                      style={{ padding: '0 1.25rem', opacity: !inputMsg.trim() ? 0.6 : 1 }}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 18 }}>send</span>
                      <span>{sending ? 'Sending...' : 'Send'}</span>
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
