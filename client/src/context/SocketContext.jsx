import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import axios from 'axios';
import { useAuth, API } from './AuthContext';
import { SOCKET_URL } from '../config/api';
import {
  initAudioUnlock,
  playMessageSound,
  playNotificationSound,
  startCallRingtone,
  stopCallRingtone,
} from '../utils/sound';
import {
  dedupeRequest,
  isAuthorizedForUser,
  isCacheFresh,
  getCachedChatSidebar,
  setCachedChatSidebar,
  appendCachedChatMessage,
  updateCachedChatMessage,
  removeCachedChatMessage,
  updateCachedChatReadStatus,
  updateCachedSidebarOnMessage,
  upsertCachedNote,
} from '../utils/authCache';

const SocketContext = createContext(null);

const ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
    { urls: 'stun:stun4.l.google.com:19302' },
  ],
};

export function SocketProvider({ children }) {
  const { user, token, isAuthenticated, prependServerNotification, applyFollowSync } = useAuth();
  const socketRef = useRef(null);
  const [socketInstance, setSocketInstance] = useState(null);
  const [connected, setConnected] = useState(false);
  const [onlineUserIds, setOnlineUserIds] = useState(() => new Set());
  const [unreadChatCount, setUnreadChatCount] = useState(() => {
    if (!user?._id) return 0;
    const cached = getCachedChatSidebar(user._id);
    return typeof cached?.totalUnread === 'number' ? cached.totalUnread : 0;
  });
  const [liveNotifToasts, setLiveNotifToasts] = useState([]);

  const activeChatPeerIdRef = useRef(null);
  const setActiveChatPeerId = useCallback((peerId) => {
    activeChatPeerIdRef.current = peerId ? String(peerId) : null;
  }, []);

  // Global User Profile Popup state
  const [profilePopupTarget, setProfilePopupTarget] = useState(null);
  const openProfileModal = useCallback((target) => {
    if (!target) return;
    setProfilePopupTarget(target);
  }, []);
  const closeProfileModal = useCallback(() => setProfilePopupTarget(null), []);

  // WebRTC Calling State
  const [callState, setCallState] = useState(null);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [callError, setCallError] = useState('');

  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const pendingIceByCallRef = useRef(new Map());
  const callStateRef = useRef(null);

  const updateCallState = useCallback((nextOrUpdater) => {
    if (typeof nextOrUpdater === 'function') {
      setCallState((prev) => {
        const next = nextOrUpdater(prev);
        callStateRef.current = next;
        return next;
      });
    } else {
      callStateRef.current = nextOrUpdater;
      setCallState(nextOrUpdater);
    }
  }, []);

  useEffect(() => {
    callStateRef.current = callState;
  }, [callState]);

  useEffect(() => {
    initAudioUnlock();
  }, []);

  const dismissNotifToast = useCallback((toastId) => {
    setLiveNotifToasts((prev) => prev.filter((t) => t.toastId !== toastId));
  }, []);

  const pushLiveNotifToast = useCallback((notif) => {
    if (!notif) return;
    const toastId = String(notif._id || notif.id || `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
    setLiveNotifToasts((prev) => {
      if (prev.some((t) => t.toastId === toastId)) return prev;
      return [{ ...notif, toastId }, ...prev].slice(0, 3);
    });
    setTimeout(() => {
      setLiveNotifToasts((prev) => prev.filter((t) => t.toastId !== toastId));
    }, 5000);
  }, []);

  const cleanupCallResources = useCallback(() => {
    stopCallRingtone();
    const activeCallId = callStateRef.current?.callId;
    if (activeCallId) {
      pendingIceByCallRef.current.delete(activeCallId);
    }
    if (pcRef.current) {
      try {
        pcRef.current.onicecandidate = null;
        pcRef.current.ontrack = null;
        pcRef.current.onconnectionstatechange = null;
        pcRef.current.close();
      } catch {}
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      localStreamRef.current = null;
    }
    setLocalStream(null);
    setRemoteStream(null);
    setIsMuted(false);
    setIsCameraOff(false);
    updateCallState(null);
  }, [updateCallState]);

  const refreshUnreadChatCount = useCallback(async (force = false) => {
    const uid = user?._id;
    if (!token || !isAuthenticated || !uid || !isAuthorizedForUser(uid)) return;

    const cached = getCachedChatSidebar(uid);
    if (cached && typeof cached.totalUnread === 'number') {
      setUnreadChatCount(cached.totalUnread);
      if (!force && isCacheFresh(uid, 'chatSidebar')) {
        return;
      }
    }

    try {
      const data = await dedupeRequest(`${uid}:chatSidebar`, async () => {
        const res = await axios.get(`${API}/chat/sidebar`);
        return res.data;
      });
      if (data && typeof data === 'object') {
        setCachedChatSidebar(uid, data, { markSessionSynced: true });
        if (typeof data.totalUnread === 'number') {
          setUnreadChatCount(data.totalUnread);
        }
      }
    } catch {}
  }, [token, isAuthenticated, user?._id]);

  const createPeerConnection = useCallback((peerUserId, callId) => {
    const pc = new RTCPeerConnection(ICE_SERVERS);

    pc.onicecandidate = (event) => {
      if (event.candidate && socketRef.current) {
        socketRef.current.emit('call:ice_candidate', {
          callId,
          toUserId: peerUserId,
          candidate: event.candidate,
        });
      }
    };

    const remoteMedia = new MediaStream();
    setRemoteStream(remoteMedia);

    pc.ontrack = (event) => {
      if (event.streams && event.streams[0]) {
        event.streams[0].getTracks().forEach((track) => {
          remoteMedia.addTrack(track);
        });
      } else if (event.track) {
        remoteMedia.addTrack(event.track);
      }
      setRemoteStream(new MediaStream(remoteMedia.getTracks()));
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        cleanupCallResources();
      }
    };

    pcRef.current = pc;
    return pc;
  }, [cleanupCallResources]);

  const flushPendingIce = useCallback(async (pc, callId) => {
    if (!pc || !callId) return;
    const queued = pendingIceByCallRef.current.get(callId) || [];
    pendingIceByCallRef.current.delete(callId);
    for (const cand of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {}
    }
  }, []);

  // Connect & bind Socket.IO events
  useEffect(() => {
    if (!isAuthenticated || !token || !user?._id) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setSocketInstance(null);
      setConnected(false);
      setOnlineUserIds(new Set());
      setUnreadChatCount(0);
      return;
    }

    const s = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
    });

    socketRef.current = s;
    setSocketInstance(s);

    s.on('connect', () => {
      setConnected(true);
      refreshUnreadChatCount();
    });

    s.on('disconnect', () => {
      setConnected(false);
    });

    s.on('presence:list', ({ onlineUserIds: ids } = {}) => {
      if (Array.isArray(ids)) {
        setOnlineUserIds(new Set(ids.map(String)));
      }
    });

    s.on('user:online', ({ userId: uid } = {}) => {
      if (!uid) return;
      setOnlineUserIds((prev) => {
        const next = new Set(prev);
        next.add(String(uid));
        return next;
      });
    });

    s.on('user:offline', ({ userId: uid } = {}) => {
      if (!uid) return;
      setOnlineUserIds((prev) => {
        const next = new Set(prev);
        next.delete(String(uid));
        return next;
      });
    });

    s.on('notification:new', (notif) => {
      if (!notif) return;
      prependServerNotification(notif);

      if (notif.type !== 'call') {
        if (notif.type === 'message' || notif.type === 'share') {
          playMessageSound();
        } else {
          playNotificationSound();
        }

        const senderId = String(notif.sender?._id || notif.sender || '');
        const viewingThisChat =
          typeof window !== 'undefined' &&
          window.location.pathname === '/chat' &&
          activeChatPeerIdRef.current &&
          senderId &&
          activeChatPeerIdRef.current === senderId;

        if (!viewingThisChat) {
          pushLiveNotifToast(notif);
        }
      }
    });

    s.on('follow:updated', (payload) => {
      applyFollowSync(payload);
    });

    s.on('chat:message', (msg) => {
      if (!msg) return;
      const msgConvId = String(msg.conversationId || '');
      if (msgConvId) {
        appendCachedChatMessage(user._id, msgConvId, msg);
      }
      const senderId = String(msg.senderId || '');
      const viewingThisChat =
        typeof window !== 'undefined' &&
        window.location.pathname === '/chat' &&
        activeChatPeerIdRef.current &&
        activeChatPeerIdRef.current === senderId;

      const { knownPeer, totalUnread } = updateCachedSidebarOnMessage(
        user._id,
        msg,
        Boolean(viewingThisChat)
      );

      if (String(msg.receiverId) === String(user._id)) {
        if (knownPeer && typeof totalUnread === 'number') {
          setUnreadChatCount(totalUnread);
        } else {
          refreshUnreadChatCount(true);
        }
      }
    });

    s.on('chat:status_update', ({ conversationId, readStatus } = {}) => {
      if (conversationId && readStatus) {
        updateCachedChatReadStatus(user._id, conversationId, readStatus);
      }
    });

    s.on('chat:message_edited', ({ conversationId, messageId, content, isEdited, editedAt } = {}) => {
      if (conversationId && messageId) {
        updateCachedChatMessage(user._id, conversationId, messageId, {
          content,
          isEdited: Boolean(isEdited),
          editedAt,
        });
      }
    });

    s.on('chat:message_deleted', ({ conversationId, messageId } = {}) => {
      if (conversationId && messageId) {
        removeCachedChatMessage(user._id, conversationId, messageId);
      }
    });

    s.on('note:audit_updated', ({ note } = {}) => {
      if (note?._id) {
        upsertCachedNote(user._id, note);
      }
    });

    s.on('note:published', ({ note } = {}) => {
      if (note?._id) {
        upsertCachedNote(user._id, note);
      }
    });

    // Incoming WebRTC call
    s.on('call:incoming', ({ callId, fromUserId, callType, offer, caller } = {}) => {
      if (callStateRef.current) {
        // Already in another call -> auto-reject busy
        s.emit('call:reject', { callId, toUserId: fromUserId, reason: 'User is busy on another call' });
        return;
      }
      setCallError('');
      startCallRingtone();
      updateCallState({
        callId,
        mode: 'incoming',
        callType: callType === 'video' ? 'video' : 'voice',
        peer: caller || { _id: fromUserId, name: 'UniVibe User', username: 'user' },
        offer,
        statusText: `Incoming ${callType === 'video' ? 'Video' : 'Voice'} Call...`,
        startedAt: null,
      });
    });

    s.on('call:accepted', async ({ callId, answer } = {}) => {
      const current = callStateRef.current;
      if (!current || current.callId !== callId || !pcRef.current) return;
      try {
        await pcRef.current.setRemoteDescription(new RTCSessionDescription(answer));
        await flushPendingIce(pcRef.current, callId);
        updateCallState((prev) =>
          prev ? { ...prev, mode: 'active', statusText: 'Connected', startedAt: Date.now() } : prev
        );
      } catch (err) {
        setCallError(err?.message || 'Failed to establish media connection');
        cleanupCallResources();
      }
    });

    s.on('call:rejected', ({ callId, reason } = {}) => {
      const current = callStateRef.current;
      if (!current || current.callId !== callId) return;
      setCallError(reason || 'Call declined');
      cleanupCallResources();
    });

    s.on('call:unavailable', ({ callId, reason } = {}) => {
      const current = callStateRef.current;
      if (!current || current.callId !== callId) return;
      setCallError(reason || 'User is offline');
      cleanupCallResources();
    });

    s.on('call:ice_candidate', async ({ callId, candidate } = {}) => {
      if (!candidate || !callId) return;
      const current = callStateRef.current;
      if (current && current.callId === callId && pcRef.current && pcRef.current.remoteDescription) {
        try {
          await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate));
        } catch {}
      } else {
        const list = pendingIceByCallRef.current.get(callId) || [];
        list.push(candidate);
        pendingIceByCallRef.current.set(callId, list);
      }
    });

    s.on('call:ended', ({ callId } = {}) => {
      const current = callStateRef.current;
      if (!current || (callId && current.callId !== callId)) return;
      cleanupCallResources();
    });

    return () => {
      stopCallRingtone();
      s.disconnect();
      socketRef.current = null;
      setSocketInstance(null);
      setConnected(false);
    };
  }, [
    isAuthenticated,
    token,
    user?._id,
    prependServerNotification,
    applyFollowSync,
    refreshUnreadChatCount,
    flushPendingIce,
    cleanupCallResources,
    pushLiveNotifToast,
    updateCallState,
  ]);

  // Start outgoing Voice or Video call
  const startCall = useCallback(
    async (peerUser, callType = 'voice') => {
      if (!peerUser?._id || !socketRef.current) {
        setCallError('Socket connection not ready.');
        return;
      }
      if (callStateRef.current) {
        setCallError('Finish your current call first.');
        return;
      }

      setCallError('');
      const callId = `call-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const isVideo = callType === 'video';

      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw new Error('Camera/Microphone requires http://localhost or HTTPS.');
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: isVideo,
        });
        localStreamRef.current = stream;
        setLocalStream(stream);

        updateCallState({
          callId,
          mode: 'outgoing',
          callType: isVideo ? 'video' : 'voice',
          peer: peerUser,
          offer: null,
          statusText: `Calling ${peerUser.name}...`,
          startedAt: null,
        });

        const pc = createPeerConnection(String(peerUser._id), callId);
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        socketRef.current.emit(
          'call:initiate',
          {
            callId,
            toUserId: String(peerUser._id),
            callType: isVideo ? 'video' : 'voice',
            offer,
          },
          (ack) => {
            if (ack && ack.ok === false) {
              setCallError(ack.reason || 'User is currently offline');
              cleanupCallResources();
            }
          }
        );
      } catch (err) {
        const msg =
          err?.name === 'NotAllowedError'
            ? 'Microphone/Camera permission denied. Please allow access in browser settings.'
            : err?.name === 'NotFoundError'
            ? 'No microphone or camera device found.'
            : err?.message || 'Unable to start call.';
        setCallError(msg);
        cleanupCallResources();
      }
    },
    [createPeerConnection, cleanupCallResources, updateCallState]
  );

  const acceptIncomingCall = useCallback(async () => {
    const current = callStateRef.current;
    if (!current || current.mode !== 'incoming' || !socketRef.current) return;

    stopCallRingtone();
    setCallError('');
    const isVideo = current.callType === 'video';
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera/Microphone requires http://localhost or HTTPS.');
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: isVideo,
      });
      localStreamRef.current = stream;
      setLocalStream(stream);

      const pc = createPeerConnection(String(current.peer._id), current.callId);
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      await pc.setRemoteDescription(new RTCSessionDescription(current.offer));
      await flushPendingIce(pc, current.callId);

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      socketRef.current.emit('call:accept', {
        callId: current.callId,
        toUserId: String(current.peer._id),
        answer,
      });

      updateCallState((prev) =>
        prev ? { ...prev, mode: 'active', statusText: 'Connected', startedAt: Date.now() } : prev
      );
    } catch (err) {
      setCallError(err?.message || 'Could not access microphone/camera to accept call.');
      socketRef.current.emit('call:reject', {
        callId: current.callId,
        toUserId: String(current.peer._id),
        reason: 'Callee media device unavailable',
      });
      cleanupCallResources();
    }
  }, [createPeerConnection, flushPendingIce, cleanupCallResources, updateCallState]);

  const rejectIncomingCall = useCallback(() => {
    stopCallRingtone();
    const current = callStateRef.current;
    if (!current) return;
    if (socketRef.current && current.peer?._id) {
      socketRef.current.emit('call:reject', {
        callId: current.callId,
        toUserId: String(current.peer._id),
        reason: 'Call declined',
      });
    }
    cleanupCallResources();
  }, [cleanupCallResources]);

  const endCall = useCallback(() => {
    stopCallRingtone();
    const current = callStateRef.current;
    if (current && socketRef.current && current.peer?._id) {
      socketRef.current.emit('call:end', {
        callId: current.callId,
        toUserId: String(current.peer._id),
      });
    }
    cleanupCallResources();
  }, [cleanupCallResources]);

  const toggleMute = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextMuted = !isMuted;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setIsMuted(nextMuted);
  }, [isMuted]);

  const toggleCamera = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextOff = !isCameraOff;
    stream.getVideoTracks().forEach((t) => {
      t.enabled = !nextOff;
    });
    setIsCameraOff(nextOff);
  }, [isCameraOff]);

  const isUserOnline = useCallback(
    (uid) => Boolean(uid && onlineUserIds.has(String(uid))),
    [onlineUserIds]
  );

  return (
    <SocketContext.Provider
      value={{
        socket: socketInstance,
        connected,
        onlineUserIds,
        isUserOnline,
        unreadChatCount,
        setUnreadChatCount,
        refreshUnreadChatCount,
        setActiveChatPeerId,
        liveNotifToasts,
        dismissNotifToast,
        profilePopupTarget,
        openProfileModal,
        closeProfileModal,
        callState,
        localStream,
        remoteStream,
        isMuted,
        isCameraOff,
        callError,
        setCallError,
        startCall,
        acceptIncomingCall,
        rejectIncomingCall,
        endCall,
        toggleMute,
        toggleCamera,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export const useSocket = () => useContext(SocketContext);
