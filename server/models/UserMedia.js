const mongoose = require('mongoose');

const userMediaSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    kind: { type: String, enum: ['avatar', 'cover'], required: true },
    contentType: { type: String, default: 'image/jpeg' },
    data: { type: Buffer, required: true },
  },
  { timestamps: true }
);

userMediaSchema.index({ userId: 1, kind: 1 }, { unique: true });

module.exports = mongoose.model('UserMedia', userMediaSchema);
