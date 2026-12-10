import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import axios from 'axios';
import { useAuth, API } from './AuthContext';

const SocketContext = createContext(null);

const SOCKET_URL = 'http://localhost:5000';
const ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export function SocketProvider({ children }) {
  const { user, token, isAuthenticated, prependServerNotification, applyFollowSync } = useAuth();
  const socketRef = useRef(null);
  const [socketInstance, setSocketInstance] = useState(null);
  const [connected, setConnected] = useState(false);
  const [onlineUserIds, setOnlineUserIds] = useState(() => new Set());
  const [unreadChatCount, setUnreadChatCount] = useState(0);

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
  const pendingIceRef = useRef([]);
  const callStateRef = useRef(null);

  useEffect(() => {
    callStateRef.current = callState;
  }, [callState]);

  const cleanupCallResources = useCallback(() => {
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
    pendingIceRef.current = [];
    setLocalStream(null);
    setRemoteStream(null);
    setIsMuted(false);
    setIsCameraOff(false);
    setCallState(null);
  }, []);

  const refreshUnreadChatCount = useCallback(async () => {
    if (!token || !isAuthenticated) return;
    try {
      const { data } = await axios.get(`${API}/chat/sidebar`);
      if (typeof data?.totalUnread === 'number') {
        setUnreadChatCount(data.totalUnread);
      }
    } catch {}
  }, [token, isAuthenticated]);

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

  const flushPendingIce = useCallback(async (pc) => {
    const queued = [...pendingIceRef.current];
    pendingIceRef.current = [];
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
      prependServerNotification(notif);
    });

    s.on('follow:updated', (payload) => {
      applyFollowSync(payload);
    });

    s.on('chat:message', (msg) => {
      if (msg && String(msg.receiverId) === String(user._id)) {
        refreshUnreadChatCount();
      }
    });

    s.on('chat:status_update', () => {
      refreshUnreadChatCount();
    });

    // Incoming WebRTC call
    s.on('call:incoming', ({ callId, fromUserId, callType, offer, caller } = {}) => {
      if (callStateRef.current) {
        // Already in another call -> auto-reject busy
        s.emit('call:reject', { callId, toUserId: fromUserId, reason: 'User is busy on another call' });
        return;
      }
      setCallError('');
      setCallState({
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
        await flushPendingIce(pcRef.current);
        setCallState((prev) =>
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
      if (!candidate) return;
      const current = callStateRef.current;
      if (!current || current.callId !== callId) return;
      if (pcRef.current && pcRef.current.remoteDescription) {
        try {
          await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate));
        } catch {}
      } else {
        pendingIceRef.current.push(candidate);
      }
    });

    s.on('call:ended', ({ callId } = {}) => {
      const current = callStateRef.current;
      if (!current || (callId && current.callId !== callId)) return;
      cleanupCallResources();
    });

    return () => {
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
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: isVideo,
        });
        localStreamRef.current = stream;
        setLocalStream(stream);

        const pc = createPeerConnection(String(peerUser._id), callId);
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        setCallState({
          callId,
          mode: 'outgoing',
          callType: isVideo ? 'video' : 'voice',
          peer: peerUser,
          offer: null,
          statusText: `Calling ${peerUser.name}...`,
          startedAt: null,
        });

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
    [createPeerConnection, cleanupCallResources]
  );

  const acceptIncomingCall = useCallback(async () => {
    const current = callStateRef.current;
    if (!current || current.mode !== 'incoming' || !socketRef.current) return;

    setCallError('');
    const isVideo = current.callType === 'video';
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: isVideo,
      });
      localStreamRef.current = stream;
      setLocalStream(stream);

      const pc = createPeerConnection(String(current.peer._id), current.callId);
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      await pc.setRemoteDescription(new RTCSessionDescription(current.offer));
      await flushPendingIce(pc);

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      socketRef.current.emit('call:accept', {
        callId: current.callId,
        toUserId: String(current.peer._id),
        answer,
      });

      setCallState((prev) =>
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
  }, [createPeerConnection, flushPendingIce, cleanupCallResources]);

  const rejectIncomingCall = useCallback(() => {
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
        refreshUnreadChatCount,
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
