const mongoose = require('mongoose');

const presenceSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    instanceId: { type: String, required: true, index: true },
    lastHeartbeat: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

presenceSchema.index({ userId: 1, instanceId: 1 }, { unique: true });
// Automatically clean up stale server instances after 45s
presenceSchema.index({ lastHeartbeat: 1 }, { expireAfterSeconds: 45 });

module.exports = mongoose.model('Presence', presenceSchema);
