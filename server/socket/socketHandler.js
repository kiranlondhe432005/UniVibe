const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const Notification = require('../models/Notification');
const { findFallbackById } = require('../utils/fallbackUsers');
const {
  createAndEmitMessage,
  editAndEmitMessage,
  deleteAndEmitMessage,
} = require('../services/chatService');

function setupSocketServer(io, app) {
  // userId -> Set<socketId>
  const onlineUsers = new Map();

  const isUserOnline = (userId) => {
    const set = onlineUsers.get(String(userId));
    return Boolean(set && set.size > 0);
  };

  const getOnlineUserIds = () => Array.from(onlineUsers.keys());

  if (app) {
    app.set('io', io);
    app.set('onlineUsers', onlineUsers);
    app.set('isUserOnline', isUserOnline);
    app.set('getOnlineUserIds', getOnlineUserIds);
  }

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
        user = await User.findById(decoded.id).select('-password');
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

    // Send full list of currently online users to this socket
    socket.emit('presence:list', { onlineUserIds: getOnlineUserIds() });

    if (becameOnline) {
      socket.broadcast.emit('user:online', { userId, online: true });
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
              io.to(`user:${senderId}`).emit('chat:status_update', {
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
      io.to(`user:${String(receiverId)}`).emit('chat:typing', {
        conversationId: conversationId ? String(conversationId) : null,
        userId,
        username: socket.user.username || socket.user.name,
        isTyping: Boolean(isTyping),
      });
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
          io.to(`user:${otherId}`).emit('chat:status_update', {
            conversationId: String(conversationId),
            readBy: userId,
            readStatus: 'read',
          });
        }
      } catch {}
    });

    // ====================================================
    // WebRTC Voice & Video Call Signaling
    // ====================================================
    socket.on('call:initiate', async ({ callId, toUserId, callType = 'voice', offer } = {}, ack) => {
      try {
        const targetId = String(toUserId || '');
        if (!targetId || targetId === userId) {
          if (typeof ack === 'function') ack({ ok: false, reason: 'Invalid call recipient' });
          return;
        }

        if (!isUserOnline(targetId)) {
          if (typeof ack === 'function') ack({ ok: false, reason: 'User is currently offline' });
          socket.emit('call:unavailable', { callId, toUserId: targetId, reason: 'User is currently offline' });
          return;
        }

        const callerInfo = {
          _id: socket.user._id,
          name: socket.user.name,
          username: socket.user.username || (socket.user.name || 'scholar').toLowerCase().replace(/[^a-z0-9_]/g, '_'),
          profilePicture: socket.user.profilePicture || socket.user.avatar || '',
          avatar: socket.user.profilePicture || socket.user.avatar || '',
          role: socket.user.role,
        };

        io.to(`user:${targetId}`).emit('call:incoming', {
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
            io.to(`user:${targetId}`).emit('notification:new', {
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
      io.to(`user:${String(toUserId)}`).emit('call:accepted', {
        callId,
        fromUserId: userId,
        answer,
      });
    });

    socket.on('call:reject', ({ callId, toUserId, reason = 'Call declined' } = {}) => {
      if (!toUserId) return;
      io.to(`user:${String(toUserId)}`).emit('call:rejected', {
        callId,
        fromUserId: userId,
        reason,
      });
    });

    socket.on('call:ice_candidate', ({ callId, toUserId, candidate } = {}) => {
      if (!toUserId || !candidate) return;
      io.to(`user:${String(toUserId)}`).emit('call:ice_candidate', {
        callId,
        fromUserId: userId,
        candidate,
      });
    });

    socket.on('call:end', ({ callId, toUserId } = {}) => {
      if (!toUserId) return;
      io.to(`user:${String(toUserId)}`).emit('call:ended', {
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
          const now = new Date();
          if (mongoose.connection.readyState === 1 && mongoose.Types.ObjectId.isValid(userId)) {
            await User.findByIdAndUpdate(userId, { lastSeen: now }).catch(() => {});
          }
          io.emit('user:offline', { userId, online: false, lastSeen: now.toISOString() });
        }
      }
    });
  });
}

module.exports = setupSocketServer;
