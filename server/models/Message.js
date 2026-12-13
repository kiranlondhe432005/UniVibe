const mongoose = require('mongoose');

const sharedPostSchema = new mongoose.Schema(
  {
    postType: { type: String, enum: ['feed', 'note'], required: true },
    postId: { type: String, required: true },
    title: { type: String, default: '' },
    content: { type: String, default: '' },
    authorId: { type: String, default: '' },
    authorName: { type: String, default: '' },
    authorUsername: { type: String, default: '' },
    authorAvatar: { type: String, default: '' },
    imageUrl: { type: String, default: '' },
    course: { type: String, default: '' },
    fileName: { type: String, default: '' },
    link: { type: String, default: '' },
  },
  { _id: false }
);

const messageSchema = new mongoose.Schema(
  {
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
      index: true,
    },
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    receiverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    messageType: {
      type: String,
      enum: ['text', 'shared_post'],
      default: 'text',
    },
    content: {
      type: String,
      default: '',
      trim: true,
    },
    sharedPostId: {
      type: String,
      default: null,
    },
    sharedPost: {
      type: sharedPostSchema,
      default: null,
    },
    readStatus: {
      type: String,
      enum: ['sent', 'delivered', 'read'],
      default: 'sent',
    },
    isEdited: {
      type: Boolean,
      default: false,
    },
    editedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

messageSchema.index({ conversationId: 1, createdAt: 1 });
messageSchema.index({ conversationId: 1, createdAt: -1 });
messageSchema.index({ receiverId: 1, readStatus: 1, conversationId: 1 });

module.exports = mongoose.model('Message', messageSchema);
