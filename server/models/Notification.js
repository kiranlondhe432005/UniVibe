const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    senderName: { type: String, default: '' },
    senderUsername: { type: String, default: '' },
    senderAvatar: { type: String, default: '' },
    title: { type: String, required: true },
    message: { type: String, default: '' },
    type: {
      type: String,
      enum: ['note', 'event', 'discussion', 'feed', 'system', 'achievement', 'follow', 'message', 'call', 'share'],
      default: 'system',
    },
    read: { type: Boolean, default: false },
    readAt: { type: Date, default: null },
    link: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

// Auto-delete read notifications 1 hour (3600s) after readAt is set
notificationSchema.index({ readAt: 1 }, { expireAfterSeconds: 3600 });
notificationSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);
