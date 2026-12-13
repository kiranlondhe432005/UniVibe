const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const User = require('../models/User');
const Follow = require('../models/Follow');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const { protect } = require('../middleware/auth');
const { toSafeAvatarRef } = require('../utils/userMedia');
const {
  findOrCreateConversation,
  createAndEmitMessage,
  editAndEmitMessage,
  deleteAndEmitMessage,
} = require('../services/chatService');

const formatPeer = (u, isUserOnline) => {
  const obj = u.toObject ? u.toObject() : { ...u };
  const idStr = String(obj._id);
  const avatarRef = toSafeAvatarRef(idStr, obj.profilePicture || obj.avatar || '');
  return {
    _id: obj._id,
    name: obj.name,
    username: obj.username || (obj.name || 'scholar').toLowerCase().replace(/[^a-z0-9_]/g, '_'),
    profilePicture: avatarRef,
    avatar: avatarRef,
    role: obj.role,
    university: obj.university || '',
    department: obj.department || '',
    bio: obj.bio || '',
    online: typeof isUserOnline === 'function' ? isUserOnline(idStr) : false,
    lastSeen: obj.lastSeen || null,
  };
};

// GET /api/chat/unread-count - lightweight unread counter for navbar/socket badge
router.get('/unread-count', protect, async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json({ totalUnread: 0 });
    }
    const totalUnread = await Message.countDocuments({
      receiverId: req.user._id,
      readStatus: { $ne: 'read' },
    });
    res.json({ totalUnread });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/chat/sidebar
// Returns the authenticated user's Following list + existing conversations with last message, timestamp, unread count, and online status
router.get('/sidebar', protect, async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json({ contacts: [], totalUnread: 0 });
    }

    const currentId = req.user._id;
    const currentIdStr = String(currentId);
    const isUserOnline = req.app.get('isUserOnline');

    const [followEdges, conversations, unreadAgg] = await Promise.all([
      Follow.find({ followerId: currentId })
        .populate(
          'followingId',
          'name username profilePicture avatar role university department lastSeen'
        )
        .lean(),
      Conversation.find({ participants: currentId })
        .populate(
          'participants',
          'name username profilePicture avatar role university department lastSeen'
        )
        .sort({ lastMessageAt: -1, updatedAt: -1 })
        .lean(),
      Message.aggregate([
        {
          $match: {
            receiverId: new mongoose.Types.ObjectId(currentIdStr),
            readStatus: { $ne: 'read' },
          },
        },
        { $group: { _id: '$conversationId', count: { $sum: 1 } } },
      ]),
    ]);
    const unreadMap = new Map(unreadAgg.map((r) => [String(r._id), r.count]));

    const contactMap = new Map();

    // 1. Add all people I follow
    for (const edge of followEdges) {
      if (!edge.followingId) continue;
      const peer = formatPeer(edge.followingId, isUserOnline);
      const pid = String(peer._id);
      if (pid === currentIdStr) continue;
      contactMap.set(pid, {
        user: peer,
        isFollowing: true,
        hasConversation: false,
        conversationId: null,
        lastMessageText: '',
        lastMessageAt: null,
        unreadCount: 0,
      });
    }

    // 2. Merge active conversations (ongoing conversations with messages go to Currently Chatting)
    for (const conv of conversations) {
      const other = (conv.participants || []).find((p) => String(p._id) !== currentIdStr);
      if (!other) continue;
      const pid = String(other._id);
      const existing = contactMap.get(pid);
      const convIdStr = String(conv._id);
      const unreadCount = unreadMap.get(convIdStr) || 0;
      const hasMessages = Boolean(conv.lastMessage || (conv.lastMessageText && conv.lastMessageText.trim()));

      contactMap.set(pid, {
        user: existing?.user || formatPeer(other, isUserOnline),
        isFollowing: Boolean(existing?.isFollowing),
        hasConversation: hasMessages,
        conversationId: convIdStr,
        lastMessageText: conv.lastMessageText || '',
        lastMessageAt: hasMessages ? conv.lastMessageAt || conv.updatedAt : null,
        unreadCount,
      });
    }

    const allContacts = Array.from(contactMap.values());

    // Section 1: Currently Chatting (ongoing conversations sorted newest-first)
    const currentlyChatting = allContacts
      .filter((c) => c.hasConversation)
      .sort((a, b) => {
        const ta = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
        const tb = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
        return tb - ta;
      });

    // Section 2: Remaining people I follow (not yet in Currently Chatting)
    const following = allContacts
      .filter((c) => !c.hasConversation && c.isFollowing)
      .sort((a, b) => {
        if (a.user.online !== b.user.online) return a.user.online ? -1 : 1;
        return a.user.name.localeCompare(b.user.name);
      });

    const contacts = [...currentlyChatting, ...following];
    let totalUnread = contacts.reduce((acc, c) => acc + (c.unreadCount || 0), 0);

    let initialConversationId = null;
    let initialMessages = null;
    let initialHasMore = false;

    if (req.query.includeFirstMessages === '1' && contacts.length > 0 && contacts[0].conversationId) {
      initialConversationId = contacts[0].conversationId;
      const msgLimit = 40;
      const [rawMsgs, updated] = await Promise.all([
        Message.find({ conversationId: initialConversationId })
          .sort({ createdAt: -1 })
          .limit(msgLimit + 1)
          .lean(),
        contacts[0].unreadCount > 0
          ? Message.updateMany(
              { conversationId: initialConversationId, receiverId: currentId, readStatus: { $ne: 'read' } },
              { $set: { readStatus: 'read' } }
            )
          : Promise.resolve({ modifiedCount: 0 }),
      ]);
      initialHasMore = rawMsgs.length > msgLimit;
      initialMessages = (initialHasMore ? rawMsgs.slice(0, msgLimit) : rawMsgs).reverse();
      if (contacts[0].unreadCount > 0) {
        totalUnread = Math.max(0, totalUnread - contacts[0].unreadCount);
        contacts[0].unreadCount = 0;
      }
      if (updated.modifiedCount > 0) {
        const io = req.app.get('io');
        if (io && contacts[0].user?._id) {
          const emitUser = typeof io.emitToUser === 'function'
            ? io.emitToUser
            : (uid, ev, data) => io.to(`user:${uid}`).emit(ev, data);
          emitUser(String(contacts[0].user._id), 'chat:status_update', {
            conversationId: String(initialConversationId),
            readBy: currentIdStr,
            readStatus: 'read',
          });
        }
      }
    }

    res.json({
      currentlyChatting,
      following,
      contacts,
      totalUnread,
      ...(initialConversationId ? { initialConversationId, initialMessages, initialHasMore } : {}),
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/chat/search?q=username - find registered UniVibe users by username or name
router.get('/search', protect, async (req, res) => {
  try {
    const q = String(req.query.q || '').trim().replace(/^@/, '');
    if (!q || mongoose.connection.readyState !== 1) {
      return res.json([]);
    }

    const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escapeRegex(q), 'i');
    const isUserOnline = req.app.get('isUserOnline');

    const users = await User.find({
      _id: { $ne: req.user._id },
      $or: [{ username: regex }, { name: regex }],
    })
      .select('name username profilePicture avatar role university department bio lastSeen')
      .limit(15)
      .lean();

    res.json(users.map((u) => formatPeer(u, isUserOnline)));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/chat/conversations - get or create 1-on-1 conversation by participantId or username
router.post('/conversations', protect, async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ message: 'Database unavailable' });
    }

    const { participantId, username } = req.body;
    const isUserOnline = req.app.get('isUserOnline');
    let targetUser = null;

    if (participantId && mongoose.Types.ObjectId.isValid(participantId)) {
      targetUser = await User.findById(participantId).select(
        'name username profilePicture avatar role university department bio lastSeen'
      );
    } else if (username) {
      const clean = String(username).trim().replace(/^@/, '');
      targetUser = await User.findOne({
        username: new RegExp(`^${clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
      }).select('name username profilePicture avatar role university department bio lastSeen');
    }

    if (!targetUser) {
      return res.status(404).json({ message: 'User not found' });
    }

    const conv = await findOrCreateConversation(req.user._id, targetUser._id);
    res.json({
      conversationId: String(conv._id),
      peer: formatPeer(targetUser, isUserOnline),
    });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// GET /api/chat/conversations/:conversationId/messages - load permanent message history (participants only)
router.get('/conversations/:conversationId/messages', protect, async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json([]);
    }

    const { conversationId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(conversationId)) {
      return res.status(400).json({ message: 'Invalid conversation ID' });
    }

    const conv = await Conversation.findById(conversationId).select('participants').lean();
    if (!conv) return res.status(404).json({ message: 'Conversation not found' });

    const currentIdStr = String(req.user._id);
    if (!conv.participants.some((p) => String(p) === currentIdStr)) {
      return res.status(403).json({ message: 'Not authorized to access this conversation' });
    }

    const limitNum = Math.min(100, Math.max(1, Number(req.query.limit) || 40));
    const msgQuery = { conversationId };
    if (req.query.before) {
      const beforeDate = new Date(req.query.before);
      if (!Number.isNaN(beforeDate.getTime())) {
        msgQuery.createdAt = { $lt: beforeDate };
      }
    }

    // Load newest messages (paged) and mark incoming unread messages as read in parallel
    const [rawMessages, updated] = await Promise.all([
      Message.find(msgQuery)
        .sort({ createdAt: -1 })
        .limit(limitNum + 1)
        .lean(),
      req.query.before
        ? Promise.resolve({ modifiedCount: 0 })
        : Message.updateMany(
            { conversationId, receiverId: req.user._id, readStatus: { $ne: 'read' } },
            { $set: { readStatus: 'read' } }
          ),
    ]);

    const hasMore = rawMessages.length > limitNum;
    const messages = (hasMore ? rawMessages.slice(0, limitNum) : rawMessages).reverse();

    if (updated.modifiedCount > 0) {
      const io = req.app.get('io');
      const otherId = conv.participants.find((p) => String(p) !== currentIdStr);
      if (io && otherId) {
        const emitUser = typeof io.emitToUser === 'function'
          ? io.emitToUser
          : (uid, ev, data) => io.to(`user:${uid}`).emit(ev, data);
        emitUser(String(otherId), 'chat:status_update', {
          conversationId: String(conversationId),
          readBy: currentIdStr,
          readStatus: 'read',
        });
      }
    }

    if (req.query.paginated === '1') {
      return res.json({ messages, hasMore });
    }
    res.json(messages);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/chat/messages - send text or shared_post message
router.post('/messages', protect, async (req, res) => {
  try {
    const io = req.app.get('io');
    const isUserOnline = req.app.get('isUserOnline');
    const result = await createAndEmitMessage({
      io,
      isUserOnline,
      senderUser: req.user,
      payload: req.body,
    });
    res.status(201).json(result);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// PUT /api/chat/messages/:messageId - edit own sent message
router.put('/messages/:messageId', protect, async (req, res) => {
  try {
    const io = req.app.get('io');
    const result = await editAndEmitMessage({
      io,
      senderId: req.user._id,
      messageId: req.params.messageId,
      content: req.body?.content,
    });
    res.json(result.payload);
  } catch (err) {
    res.status(err.statusCode || 400).json({ message: err.message });
  }
});

// DELETE /api/chat/messages/:messageId - delete own sent message
router.delete('/messages/:messageId', protect, async (req, res) => {
  try {
    const io = req.app.get('io');
    const payload = await deleteAndEmitMessage({
      io,
      senderId: req.user._id,
      messageId: req.params.messageId,
    });
    res.json({ success: true, ...payload });
  } catch (err) {
    res.status(err.statusCode || 400).json({ message: err.message });
  }
});

// PUT /api/chat/conversations/:conversationId/read
router.put('/conversations/:conversationId/read', protect, async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) return res.json({ success: true });
    const { conversationId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(conversationId)) {
      return res.status(400).json({ message: 'Invalid conversation ID' });
    }
    const conv = await Conversation.findById(conversationId);
    if (!conv || !conv.participants.some((p) => String(p) === String(req.user._id))) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    await Message.updateMany(
      { conversationId, receiverId: req.user._id, readStatus: { $ne: 'read' } },
      { $set: { readStatus: 'read' } }
    );

    const io = req.app.get('io');
    const otherId = conv.participants.find((p) => String(p) !== String(req.user._id));
    if (io && otherId) {
      const emitUser = typeof io.emitToUser === 'function'
        ? io.emitToUser
        : (uid, ev, data) => io.to(`user:${uid}`).emit(ev, data);
      emitUser(String(otherId), 'chat:status_update', {
        conversationId: String(conversationId),
        readBy: String(req.user._id),
        readStatus: 'read',
      });
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
