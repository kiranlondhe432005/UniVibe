const mongoose = require('mongoose');

const realtimeEventSchema = new mongoose.Schema(
  {
    sourceInstanceId: { type: String, required: true, index: true },
    targetUserIds: { type: [String], required: true, index: true },
    event: { type: String, required: true },
    payload: { type: mongoose.Schema.Types.Mixed, default: {} },
    createdAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

// Auto-expire short-lived cross-instance signaling events after 60s
realtimeEventSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 });

module.exports = mongoose.model('RealtimeEvent', realtimeEventSchema);
