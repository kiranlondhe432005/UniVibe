const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const Notification = require('../models/Notification');
const Presence = require('../models/Presence');
const RealtimeEvent = require('../models/RealtimeEvent');
const { findFallbackById } = require('../utils/fallbackUsers');
const { toSafeAvatarRef } = require('../utils/userMedia');
const {
  createAndEmitMessage,
  editAndEmitMessage,
  deleteAndEmitMessage,
} = require('../services/chatService');

const INSTANCE_ID = crypto.randomUUID();
const PRESENCE_TTL_MS = 40000;
const HEARTBEAT_INTERVAL_MS = 12000;

function setupSocketServer(io, app) {
  // Local connections on this server process: userId -> Set<socketId>
  const onlineUsers = new Map();
  // Remote connections on other server instances sharing the same MongoDB
  let remoteOnlineUserIds = new Set();

  const isLocallyOnline = (userId) => {
    const set = onlineUsers.get(String(userId));
    return Boolean(set && set.size > 0);
  };

  const isUserOnline = (userId) => {
    const uid = String(userId || '');
    if (!uid) return false;
    return isLocallyOnline(uid) || remoteOnlineUserIds.has(uid);
  };

  const getOnlineUserIds = () => {
    const all = new Set(onlineUsers.keys());
    remoteOnlineUserIds.forEach((id) => all.add(id));
    return Array.from(all);
  };

  const checkUserOnlineLive = async (userId) => {
    const uid = String(userId || '');
    if (!uid) return false;
    if (isLocallyOnline(uid) || remoteOnlineUserIds.has(uid)) return true;
    if (mongoose.connection.readyState !== 1) return false;
    try {
      const exists = await Presence.findOne({
        userId: uid,
        $expr: { $gte: ['$lastHeartbeat', { $subtract: ['$$NOW', PRESENCE_TTL_MS] }] },
      })
        .select('_id')
        .lean();
      if (exists) {
        remoteOnlineUserIds.add(uid);
        return true;
      }
    } catch {}
    return false;
  };

  const publishRemoteEvent = async (targetUserIds, event, payload) => {
    if (mongoose.connection.readyState !== 1) return;
    try {
      await RealtimeEvent.create({
        sourceInstanceId: INSTANCE_ID,
        targetUserIds,
        event,
        payload,
      });
    } catch {}
  };

  const emitToUsers = (userIds, event, payload, { onlyIfRemote = false } = {}) => {
    const ids = [...new Set((Array.isArray(userIds) ? userIds : [userIds]).map(String).filter(Boolean))];
    if (ids.length === 0) return;

    // 1. Immediate local socket delivery
    ids.forEach((uid) => {
      io.to(`user:${uid}`).emit(event, payload);
    });

    // 2. Cross-instance MongoDB relay when any target user isn't purely local
    const needsRemoteRelay = ids.some((uid) => !isLocallyOnline(uid) || remoteOnlineUserIds.has(uid));
    if (needsRemoteRelay || !onlyIfRemote) {
      // Skip DB write if all targets are strictly local and no remote instance has them
      if (needsRemoteRelay) {
        publishRemoteEvent(ids, event, payload);
      }
    }
  };

  const emitToUser = (userId, event, payload, options) => {
    emitToUsers([userId], event, payload, options);
  };

  const emitBroadcast = (event, payload) => {
    io.emit(event, payload);
    publishRemoteEvent(['*'], event, payload);
  };

  io.emitToUser = emitToUser;
  io.emitToUsers = emitToUsers;
  io.emitBroadcast = emitBroadcast;

  if (app) {
    app.set('io', io);
    app.set('onlineUsers', onlineUsers);
    app.set('isUserOnline', isUserOnline);
    app.set('getOnlineUserIds', getOnlineUserIds);
    app.set('emitToUser', emitToUser);
    app.set('emitBroadcast', emitBroadcast);
  }

  // ====================================================
  // MongoDB Cross-Instance Presence & RealtimeEvent Sync
  // ====================================================
  const processedEventIds = new Set();
  const trackProcessedId = (idStr) => {
    if (processedEventIds.has(idStr)) return false;
    processedEventIds.add(idStr);
    if (processedEventIds.size > 1500) {
      const oldest = processedEventIds.values().next().value;
      if (oldest) processedEventIds.delete(oldest);
    }
    return true;
  };

  const deliverRemoteEvent = (doc) => {
    if (!doc || doc.sourceInstanceId === INSTANCE_ID) return;
    const eid = String(doc._id);
    if (!trackProcessedId(eid)) return;

    const targets = Array.isArray(doc.targetUserIds) ? doc.targetUserIds : [];
    if (targets.includes('*')) {
      io.emit(doc.event, doc.payload);
      return;
    }

    targets.forEach((uid) => {
      const uidStr = String(uid);
      if (isLocallyOnline(uidStr)) {
        io.to(`user:${uidStr}`).emit(doc.event, doc.payload);
      }
    });
  };

  const upsertLocalPresence = async (userId) => {
    if (mongoose.connection.readyState !== 1) return;
    try {
      await Presence.updateOne(
        { userId: String(userId), instanceId: INSTANCE_ID },
        {
          $set: { userId: String(userId), instanceId: INSTANCE_ID },
          $currentDate: { lastHeartbeat: true },
        },
        { upsert: true }
      );
    } catch {}
  };

  const removeLocalPresence = async (userId) => {
    if (mongoose.connection.readyState !== 1) return;
    try {
      await Presence.deleteOne({ userId: String(userId), instanceId: INSTANCE_ID });
    } catch {}
  };

  const syncRemotePresence = async () => {
    if (mongoose.connection.readyState !== 1) return;
    try {
      const activeDocs = await Presence.find({
        instanceId: { $ne: INSTANCE_ID },
        $expr: { $gte: ['$lastHeartbeat', { $subtract: ['$$NOW', PRESENCE_TTL_MS] }] },
      })
        .select('userId')
        .lean();

      const prevAll = new Set(getOnlineUserIds());
      remoteOnlineUserIds = new Set(activeDocs.map((d) => String(d.userId)));
      const nextAll = new Set(getOnlineUserIds());

      nextAll.forEach((uid) => {
        if (!prevAll.has(uid)) {
          io.emit('user:online', { userId: uid, online: true });
        }
      });

      prevAll.forEach((uid) => {
        if (!nextAll.has(uid)) {
          io.emit('user:offline', { userId: uid, online: false, lastSeen: new Date().toISOString() });
        }
      });
    } catch {}
  };

  let syncStarted = false;
  let eventStreamActive = false;
  let eventChangeStream = null;
  let presenceChangeStream = null;
  let presenceSyncTimer = null;

  const schedulePresenceSync = () => {
    if (presenceSyncTimer) return;
    presenceSyncTimer = setTimeout(() => {
      presenceSyncTimer = null;
      syncRemotePresence();
    }, 120);
  };

  const startEventChangeStream = () => {
    if (mongoose.connection.readyState !== 1 || eventChangeStream) return;
    try {
      eventChangeStream = RealtimeEvent.watch(
        [{ $match: { operationType: 'insert' } }],
        { fullDocument: 'updateLookup' }
      );
      eventStreamActive = true;
      eventChangeStream.on('change', (change) => {
        if (change?.fullDocument) {
          deliverRemoteEvent(change.fullDocument);
        }
      });
      eventChangeStream.on('error', () => {
        eventStreamActive = false;
        try {
          eventChangeStream?.close();
        } catch {}
        eventChangeStream = null;
        setTimeout(startEventChangeStream, 10000);
      });
      eventChangeStream.on('close', () => {
        eventStreamActive = false;
        eventChangeStream = null;
      });
    } catch {
      eventStreamActive = false;
    }
  };

  const startPresenceChangeStream = () => {
    if (mongoose.connection.readyState !== 1 || presenceChangeStream) return;
    try {
      presenceChangeStream = Presence.watch();
      presenceChangeStream.on('change', () => {
        schedulePresenceSync();
      });
      presenceChangeStream.on('error', () => {
        try {
          presenceChangeStream?.close();
        } catch {}
        presenceChangeStream = null;
        setTimeout(startPresenceChangeStream, 10000);
      });
      presenceChangeStream.on('close', () => {
        presenceChangeStream = null;
      });
    } catch {}
  };

  const initMongoRealtimeSync = async () => {
    if (syncStarted || mongoose.connection.readyState !== 1) return;
    syncStarted = true;

    // Seed processed IDs with existing events so startup doesn't replay stale events
    try {
      const existing = await RealtimeEvent.find().sort({ _id: -1 }).select('_id').limit(200).lean();
      existing.forEach((d) => trackProcessedId(String(d._id)));
    } catch {}

    // Push any already-connected local users into Presence
    for (const uid of onlineUsers.keys()) {
      await upsertLocalPresence(uid);
    }
    await syncRemotePresence();

    startEventChangeStream();
    startPresenceChangeStream();

    // Heartbeat local online users every 15s (only query DB when needed)
    setInterval(async () => {
      if (mongoose.connection.readyState !== 1) return;
      const localIds = Array.from(onlineUsers.keys());
      if (localIds.length > 0) {
        try {
          await Presence.updateMany(
            { instanceId: INSTANCE_ID, userId: { $in: localIds } },
            { $currentDate: { lastHeartbeat: true } }
          );
        } catch {}
        await syncRemotePresence();
      }
    }, HEARTBEAT_INTERVAL_MS);

    // Periodic remote presence check every 5s ONLY when change stream is unavailable and local users exist
    setInterval(() => {
      if (!presenceChangeStream && onlineUsers.size > 0) {
        syncRemotePresence();
      }
    }, 5000);

    // Fallback polling for RealtimeEvent ONLY when change stream is inactive and local sockets are connected
    const pollEvents = async () => {
      if (mongoose.connection.readyState === 1 && !eventStreamActive && onlineUsers.size > 0) {
        try {
          const localIds = Array.from(onlineUsers.keys());
          const docs = await RealtimeEvent.find({
            sourceInstanceId: { $ne: INSTANCE_ID },
            targetUserIds: { $in: ['*', ...localIds] },
          })
            .sort({ _id: -1 })
            .limit(100)
            .lean();
          docs.reverse().forEach(deliverRemoteEvent);
        } catch {}
      }
      setTimeout(pollEvents, eventStreamActive ? 5000 : 1500);
    };
    setTimeout(pollEvents, 1500);
  };

  if (mongoose.connection.readyState === 1) {
    initMongoRealtimeSync();
  } else {
    mongoose.connection.once('connected', initMongoRealtimeSync);
  }

  // Clean up this instance's presence on graceful shutdown
  const cleanupInstancePresence = async () => {
    if (mongoose.connection.readyState === 1) {
      await Presence.deleteMany({ instanceId: INSTANCE_ID }).catch(() => {});
    }
  };
  process.once('SIGINT', async () => {
    await cleanupInstancePresence();
    process.exit(0);
  });
  process.once('SIGTERM', async () => {
    await cleanupInstancePresence();
    process.exit(0);
  });

  // Socket.IO JWT Authentication Middleware
  io.use(async (socket, next) => {
    try {
      const rawAuth =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.replace(/^Bearer\s+/i, '') ||
        '';
      if (!rawAuth || rawAuth === 'demo-token' || rawAuth === 'null' || rawAuth === 'undefined') {
        return next(new Error('Authentication required'));
      }

      const secret = process.env.JWT_SECRET || 'univibe_super_secret_jwt_key_2025';
      const decoded = jwt.verify(rawAuth, secret);

      let user = null;
      if (mongoose.connection.readyState === 1) {
        user = await User.findById(decoded.id).select('-password -coverImage').lean();
        if (user) {
          user.profilePicture = toSafeAvatarRef(user._id, user.profilePicture || user.avatar || '');
          user.avatar = user.profilePicture;
        }
      }
      if (!user) {
        const fb = findFallbackById(decoded.id);
        if (fb) {
          const { password, ...safe } = fb;
          user = safe;
        }
      }

      if (!user) {
        return next(new Error('User not found'));
      }

      socket.userId = String(user._id);
      socket.user = user;
      next();
    } catch (err) {
      next(new Error('Invalid or expired socket token'));
    }
  });

  io.on('connection', async (socket) => {
    const userId = socket.userId;
    socket.join(`user:${userId}`);

    if (!onlineUsers.has(userId)) {
      onlineUsers.set(userId, new Set());
    }
    const userSockets = onlineUsers.get(userId);
    const becameOnline = userSockets.size === 0;
    userSockets.add(socket.id);

    if (becameOnline) {
      Promise.all([upsertLocalPresence(userId), syncRemotePresence()]).catch(() => {});
    }

    // Send full list of currently online users (local + remote instances) to this socket
    socket.emit('presence:list', { onlineUserIds: getOnlineUserIds() });

    if (becameOnline) {
      emitBroadcast('user:online', { userId, online: true });
      // Mark any 'sent' messages waiting for this user as 'delivered'
      if (mongoose.connection.readyState === 1 && mongoose.Types.ObjectId.isValid(userId)) {
        try {
          const pending = await Message.find({ receiverId: userId, readStatus: 'sent' }).select(
            '_id conversationId senderId'
          );
          if (pending.length > 0) {
            await Message.updateMany(
              { receiverId: userId, readStatus: 'sent' },
              { $set: { readStatus: 'delivered' } }
            );
            const senderMap = new Map();
            pending.forEach((m) => {
              const key = `${m.senderId}:${m.conversationId}`;
              if (!senderMap.has(key)) {
                senderMap.set(key, { senderId: String(m.senderId), conversationId: String(m.conversationId) });
              }
            });
            senderMap.forEach(({ senderId, conversationId }) => {
              emitToUser(senderId, 'chat:status_update', {
                conversationId,
                readStatus: 'delivered',
              });
            });
          }
        } catch {}
      }
    }

    // Join specific conversation room (verified participant only)
    socket.on('chat:join', async ({ conversationId } = {}) => {
      try {
        if (!conversationId || !mongoose.Types.ObjectId.isValid(conversationId)) return;
        const conv = await Conversation.findById(conversationId).select('participants');
        if (!conv || !conv.participants.some((p) => String(p) === userId)) return;
        socket.join(`conv:${conversationId}`);
      } catch {}
    });

    // Send real-time message (text or shared_post)
    socket.on('chat:send', async (payload, ack) => {
      try {
        const result = await createAndEmitMessage({
          io,
          isUserOnline,
          senderUser: socket.user,
          payload,
        });
        if (typeof ack === 'function') {
          ack({ ok: true, conversationId: String(result.conversation._id), message: result.message });
        }
      } catch (err) {
        if (typeof ack === 'function') {
          ack({ ok: false, error: err.message || 'Failed to send message' });
        }
      }
    });

    // Edit sent message in real time
    socket.on('chat:edit', async ({ messageId, content } = {}, ack) => {
      try {
        const result = await editAndEmitMessage({
          io,
          senderId: socket.userId,
          messageId,
          content,
        });
        if (typeof ack === 'function') {
          ack({ ok: true, message: result.message, ...result.payload });
        }
      } catch (err) {
        if (typeof ack === 'function') {
          ack({ ok: false, error: err.message || 'Failed to edit message' });
        }
      }
    });

    // Delete sent message in real time
    socket.on('chat:delete', async ({ messageId } = {}, ack) => {
      try {
        const payload = await deleteAndEmitMessage({
          io,
          senderId: socket.userId,
          messageId,
        });
        if (typeof ack === 'function') {
          ack({ ok: true, ...payload });
        }
      } catch (err) {
        if (typeof ack === 'function') {
          ack({ ok: false, error: err.message || 'Failed to delete message' });
        }
      }
    });

    // Typing indicator
    socket.on('chat:typing', async ({ conversationId, receiverId, isTyping } = {}) => {
      if (!receiverId) return;
      emitToUser(
        String(receiverId),
        'chat:typing',
        {
          conversationId: conversationId ? String(conversationId) : null,
          userId,
          username: socket.user.username || socket.user.name,
          isTyping: Boolean(isTyping),
        },
        { onlyIfRemote: true }
      );
    });

    // Read receipt update
    socket.on('chat:read', async ({ conversationId, senderId } = {}) => {
      try {
        if (!conversationId || !mongoose.Types.ObjectId.isValid(conversationId)) return;
        const conv = await Conversation.findById(conversationId).select('participants');
        if (!conv || !conv.participants.some((p) => String(p) === userId)) return;

        await Message.updateMany(
          { conversationId, receiverId: userId, readStatus: { $ne: 'read' } },
          { $set: { readStatus: 'read' } }
        );

        const otherId =
          senderId || String(conv.participants.find((p) => String(p) !== userId) || '');
        if (otherId) {
          emitToUser(otherId, 'chat:status_update', {
            conversationId: String(conversationId),
            readBy: userId,
            readStatus: 'read',
          });
        }
      } catch {}
    });

    // ====================================================
    // WebRTC Voice & Video Call Signaling (Local + Cross-Instance)
    // ====================================================
    socket.on('call:initiate', async ({ callId, toUserId, callType = 'voice', offer } = {}, ack) => {
      try {
        const targetId = String(toUserId || '');
        if (!targetId || targetId === userId) {
          if (typeof ack === 'function') ack({ ok: false, reason: 'Invalid call recipient' });
          return;
        }

        const targetOnline = await checkUserOnlineLive(targetId);
        if (!targetOnline) {
          if (typeof ack === 'function') ack({ ok: false, reason: 'User is currently offline' });
          socket.emit('call:unavailable', { callId, toUserId: targetId, reason: 'User is currently offline' });
          return;
        }

        const callerAvatar = toSafeAvatarRef(socket.user._id, socket.user.profilePicture || socket.user.avatar || '');
        const callerInfo = {
          _id: socket.user._id,
          name: socket.user.name,
          username: socket.user.username || (socket.user.name || 'scholar').toLowerCase().replace(/[^a-z0-9_]/g, '_'),
          profilePicture: callerAvatar,
          avatar: callerAvatar,
          role: socket.user.role,
        };

        emitToUser(targetId, 'call:incoming', {
          callId,
          fromUserId: userId,
          callType: callType === 'video' ? 'video' : 'voice',
          offer,
          caller: callerInfo,
        });

        if (mongoose.connection.readyState === 1 && mongoose.Types.ObjectId.isValid(targetId)) {
          const notifDoc = await Notification.create({
            user: targetId,
            sender: userId,
            senderName: socket.user.name,
            senderUsername: callerInfo.username,
            senderAvatar: callerInfo.profilePicture,
            title: callType === 'video' ? 'Incoming Video Call' : 'Incoming Voice Call',
            message: `${socket.user.name} (@${callerInfo.username}) started a ${callType} call with you.`,
            type: 'call',
            link: `/chat?userId=${userId}`,
          }).catch(() => null);

          if (notifDoc) {
            emitToUser(targetId, 'notification:new', {
              ...notifDoc.toObject(),
              sender: callerInfo,
            });
          }
        }

        if (typeof ack === 'function') ack({ ok: true });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, reason: err.message });
      }
    });

    socket.on('call:accept', ({ callId, toUserId, answer } = {}) => {
      if (!toUserId) return;
      emitToUser(String(toUserId), 'call:accepted', {
        callId,
        fromUserId: userId,
        answer,
      });
    });

    socket.on('call:reject', ({ callId, toUserId, reason = 'Call declined' } = {}) => {
      if (!toUserId) return;
      emitToUser(String(toUserId), 'call:rejected', {
        callId,
        fromUserId: userId,
        reason,
      });
    });

    socket.on('call:ice_candidate', ({ callId, toUserId, candidate } = {}) => {
      if (!toUserId || !candidate) return;
      emitToUser(String(toUserId), 'call:ice_candidate', {
        callId,
        fromUserId: userId,
        candidate,
      });
    });

    socket.on('call:end', ({ callId, toUserId } = {}) => {
      if (!toUserId) return;
      emitToUser(String(toUserId), 'call:ended', {
        callId,
        fromUserId: userId,
      });
    });

    // Legacy compatibility
    socket.on('join_room', (roomUserId) => {
      if (String(roomUserId) === userId) {
        socket.join(`user:${userId}`);
      }
    });

    socket.on('disconnect', async () => {
      const set = onlineUsers.get(userId);
      if (set) {
        set.delete(socket.id);
        if (set.size === 0) {
          onlineUsers.delete(userId);
          await removeLocalPresence(userId);
          const now = new Date();
          if (mongoose.connection.readyState === 1 && mongoose.Types.ObjectId.isValid(userId)) {
            await User.findByIdAndUpdate(userId, { lastSeen: now }).catch(() => {});
          }
          // Only broadcast offline if user is not still connected on another instance
          if (!remoteOnlineUserIds.has(userId)) {
            emitBroadcast('user:offline', { userId, online: false, lastSeen: now.toISOString() });
          }
        }
      }
    });
  });
}

module.exports = setupSocketServer;
