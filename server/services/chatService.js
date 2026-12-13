const mongoose = require('mongoose');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const Notification = require('../models/Notification');
const User = require('../models/User');
const { toSafeAvatarRef } = require('../utils/userMedia');

async function findOrCreateConversation(userAId, userBId) {
  if (!mongoose.Types.ObjectId.isValid(userAId) || !mongoose.Types.ObjectId.isValid(userBId)) {
    throw new Error('Invalid participant ID');
  }
  if (String(userAId) === String(userBId)) {
    throw new Error('Cannot start a conversation with yourself');
  }

  let conv = await Conversation.findOne({
    participants: { $all: [userAId, userBId], $size: 2 },
  });

  if (!conv) {
    conv = await Conversation.create({
      participants: [userAId, userBId],
      lastMessageAt: new Date(),
    });
  }

  return conv;
}

async function createAndEmitMessage({ io, isUserOnline, senderUser, payload }) {
  const senderId = String(senderUser._id);
  const {
    conversationId,
    receiverId: rawReceiverId,
    receiverUsername,
    messageType = 'text',
    content = '',
    sharedPost = null,
  } = payload || {};

  if (mongoose.connection.readyState !== 1) {
    throw new Error('Database unavailable for persistent chat');
  }

  let receiverDoc = null;
  let conv = null;

  if (
    rawReceiverId &&
    mongoose.Types.ObjectId.isValid(rawReceiverId) &&
    conversationId &&
    mongoose.Types.ObjectId.isValid(conversationId)
  ) {
    const [rDoc, cDoc] = await Promise.all([
      User.findById(rawReceiverId)
        .select('name username profilePicture avatar role university department')
        .lean(),
      Conversation.findById(conversationId),
    ]);
    receiverDoc = rDoc;
    conv = cDoc;
    if (!conv || !conv.participants.some((p) => String(p) === senderId)) {
      throw new Error('Not authorized to access this conversation');
    }
  } else if (rawReceiverId && mongoose.Types.ObjectId.isValid(rawReceiverId)) {
    receiverDoc = await User.findById(rawReceiverId)
      .select('name username profilePicture avatar role university department')
      .lean();
  } else if (receiverUsername) {
    const cleanUname = String(receiverUsername).trim().replace(/^@/, '');
    receiverDoc = await User.findOne({
      username: new RegExp(`^${cleanUname.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
    })
      .select('name username profilePicture avatar role university department')
      .lean();
  } else if (conversationId && mongoose.Types.ObjectId.isValid(conversationId)) {
    conv = await Conversation.findById(conversationId);
    if (conv && conv.participants.some((p) => String(p) === senderId)) {
      const otherId = conv.participants.find((p) => String(p) !== senderId);
      if (otherId) {
        receiverDoc = await User.findById(otherId)
          .select('name username profilePicture avatar role university department')
          .lean();
      }
    }
  }

  if (!receiverDoc) {
    throw new Error('Recipient user not found');
  }

  const receiverId = String(receiverDoc._id);
  if (receiverId === senderId) {
    throw new Error('Cannot send a message to yourself');
  }

  if (!conv) {
    if (conversationId && mongoose.Types.ObjectId.isValid(conversationId)) {
      conv = await Conversation.findById(conversationId);
      if (!conv || !conv.participants.some((p) => String(p) === senderId)) {
        throw new Error('Not authorized to access this conversation');
      }
    } else {
      conv = await findOrCreateConversation(senderId, receiverId);
    }
  }

  const trimmedContent = String(content || '').trim();
  if (messageType === 'text' && !trimmedContent) {
    throw new Error('Message content cannot be empty');
  }
  if (messageType === 'shared_post' && (!sharedPost || !sharedPost.postId)) {
    throw new Error('Shared post reference is required');
  }

  const receiverOnline = typeof isUserOnline === 'function' ? isUserOnline(receiverId) : false;

  const messageDoc = await Message.create({
    conversationId: conv._id,
    senderId,
    receiverId,
    messageType,
    content:
      trimmedContent ||
      (messageType === 'shared_post'
        ? `Shared a ${sharedPost.postType === 'note' ? 'study note' : 'feed post'}`
        : ''),
    sharedPostId: sharedPost?.postId ? String(sharedPost.postId) : null,
    sharedPost: messageType === 'shared_post' ? sharedPost : null,
    readStatus: receiverOnline ? 'delivered' : 'sent',
  });

  const previewText =
    messageType === 'shared_post'
      ? `Shared ${sharedPost.postType === 'note' ? 'Note' : 'Post'}: ${sharedPost.title || sharedPost.content?.slice(0, 40) || 'View Post'}`
      : trimmedContent;

  const senderAvatar = toSafeAvatarRef(senderUser._id, senderUser.profilePicture || senderUser.avatar || '');
  const senderSummary = {
    _id: senderUser._id,
    name: senderUser.name,
    username: senderUser.username,
    profilePicture: senderAvatar,
    avatar: senderAvatar,
    role: senderUser.role,
  };

  const receiverAvatar = toSafeAvatarRef(receiverDoc._id, receiverDoc.profilePicture || receiverDoc.avatar || '');
  const populatedMsg = {
    ...messageDoc.toObject(),
    sender: senderSummary,
    receiver: {
      _id: receiverDoc._id,
      name: receiverDoc.name,
      username: receiverDoc.username,
      profilePicture: receiverAvatar,
      avatar: receiverAvatar,
      role: receiverDoc.role,
    },
  };

  const notifId = new mongoose.Types.ObjectId();
  const notifData = {
    _id: notifId,
    user: receiverId,
    sender: senderId,
    senderName: senderUser.name,
    senderUsername: senderUser.username || '',
    senderAvatar: senderSummary.profilePicture,
    title: messageType === 'shared_post' ? 'Post Shared With You' : 'New Message',
    message:
      messageType === 'shared_post'
        ? `${senderUser.name} (@${senderUser.username || 'scholar'}) shared a ${sharedPost.postType === 'note' ? 'study note' : 'feed post'} with you.`
        : `${senderUser.name}: ${trimmedContent.slice(0, 80)}`,
    type: messageType === 'shared_post' ? 'share' : 'message',
    read: false,
    link: `/chat?userId=${senderId}`,
    createdAt: new Date(),
  };

  // Emit real-time chat & notification immediately while conversation preview & notification persist in parallel
  if (io) {
    const emitUser = typeof io.emitToUser === 'function'
      ? io.emitToUser
      : (uid, ev, data) => io.to(`user:${uid}`).emit(ev, data);
    emitUser(receiverId, 'chat:message', populatedMsg);
    emitUser(senderId, 'chat:message', populatedMsg);
    emitUser(receiverId, 'notification:new', {
      ...notifData,
      sender: senderSummary,
    });
  }

  Promise.all([
    Conversation.findByIdAndUpdate(conv._id, {
      lastMessage: messageDoc._id,
      lastMessageText: previewText,
      lastMessageAt: messageDoc.createdAt,
    }),
    Notification.create(notifData),
  ]).catch(() => {});

  return { conversation: conv, message: populatedMsg };
}

function formatMessagePreview(msg) {
  if (!msg) return '';
  if (msg.messageType === 'shared_post' && msg.sharedPost) {
    const sp = msg.sharedPost;
    return `Shared ${sp.postType === 'note' ? 'Note' : 'Post'}: ${sp.title || sp.content?.slice(0, 40) || 'View Post'}`;
  }
  return msg.content || '';
}

async function editAndEmitMessage({ io, senderId, messageId, content }) {
  if (mongoose.connection.readyState !== 1) {
    throw new Error('Database unavailable');
  }
  if (!mongoose.Types.ObjectId.isValid(messageId)) {
    throw new Error('Invalid message ID');
  }

  const trimmed = String(content || '').trim();
  if (!trimmed) {
    throw new Error('Edited message cannot be empty');
  }

  const msg = await Message.findById(messageId);
  if (!msg) {
    const err = new Error('Message not found');
    err.statusCode = 404;
    throw err;
  }
  if (String(msg.senderId) !== String(senderId)) {
    const err = new Error('You can only edit your own messages');
    err.statusCode = 403;
    throw err;
  }
  if (msg.messageType !== 'text') {
    throw new Error('Only text messages can be edited');
  }

  msg.content = trimmed;
  msg.isEdited = true;
  msg.editedAt = new Date();
  await msg.save();

  const conv = await Conversation.findById(msg.conversationId);
  let lastMessageText = conv?.lastMessageText || '';
  if (conv && String(conv.lastMessage) === String(msg._id)) {
    lastMessageText = trimmed;
    conv.lastMessageText = trimmed;
    await conv.save();
  }

  const payload = {
    conversationId: String(msg.conversationId),
    messageId: String(msg._id),
    content: msg.content,
    isEdited: true,
    editedAt: msg.editedAt,
    lastMessageText,
  };

  if (io) {
    const emitUser = typeof io.emitToUser === 'function'
      ? io.emitToUser
      : (uid, ev, data) => io.to(`user:${uid}`).emit(ev, data);
    emitUser(String(msg.senderId), 'chat:message_edited', payload);
    emitUser(String(msg.receiverId), 'chat:message_edited', payload);
  }

  return { message: msg, payload };
}

async function deleteAndEmitMessage({ io, senderId, messageId }) {
  if (mongoose.connection.readyState !== 1) {
    throw new Error('Database unavailable');
  }
  if (!mongoose.Types.ObjectId.isValid(messageId)) {
    throw new Error('Invalid message ID');
  }

  const msg = await Message.findById(messageId);
  if (!msg) {
    const err = new Error('Message not found');
    err.statusCode = 404;
    throw err;
  }
  if (String(msg.senderId) !== String(senderId)) {
    const err = new Error('You can only delete your own messages');
    err.statusCode = 403;
    throw err;
  }

  const convId = msg.conversationId;
  const senderStr = String(msg.senderId);
  const receiverStr = String(msg.receiverId);

  await Message.findByIdAndDelete(messageId);

  const latestRemaining = await Message.findOne({ conversationId: convId })
    .sort({ createdAt: -1 })
    .exec();

  const nextLastText = latestRemaining ? formatMessagePreview(latestRemaining) : '';
  const nextLastAt = latestRemaining ? latestRemaining.createdAt : null;

  await Conversation.findByIdAndUpdate(convId, {
    lastMessage: latestRemaining ? latestRemaining._id : null,
    lastMessageText: nextLastText,
    lastMessageAt: nextLastAt || new Date(),
  });

  const payload = {
    conversationId: String(convId),
    messageId: String(messageId),
    lastMessageText: nextLastText,
    lastMessageAt: nextLastAt,
    hasMessages: Boolean(latestRemaining),
  };

  if (io) {
    const emitUser = typeof io.emitToUser === 'function'
      ? io.emitToUser
      : (uid, ev, data) => io.to(`user:${uid}`).emit(ev, data);
    emitUser(senderStr, 'chat:message_deleted', payload);
    emitUser(receiverStr, 'chat:message_deleted', payload);
  }

  return payload;
}

module.exports = {
  findOrCreateConversation,
  createAndEmitMessage,
  editAndEmitMessage,
  deleteAndEmitMessage,
};
