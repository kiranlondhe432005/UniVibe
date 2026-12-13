const mongoose = require('mongoose');

const noteSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  course: { type: String, required: true },
  subject: { type: String, default: '' },
  university: { type: String, default: '' },
  professor: { type: String, default: '' },
  assignedTeacher: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  fileUrl: { type: String, default: '' },
  fileName: { type: String, default: '' },
  fileSize: { type: String, default: '' },
  fileGridFsId: { type: mongoose.Schema.Types.ObjectId, default: null },
  downloads: { type: Number, default: 0 },
  rating: { type: Number, default: 4.5 },
  ratingCount: { type: Number, default: 0 },
  verified: { type: Boolean, default: false },
  xpAwarded: { type: Boolean, default: false },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
  reviewFeedback: { type: String, default: '' },
  annotations: [{ type: Object }],
  annotatedPreview: { type: String, default: '' },
  verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  tags: [String],
  pages: { type: Number, default: 1 },
  createdAt: { type: Date, default: Date.now },
}, { timestamps: true });

noteSchema.index({ assignedTeacher: 1, verified: 1, createdAt: -1 });
noteSchema.index({ verified: 1, createdAt: -1 });
noteSchema.index({ author: 1, createdAt: -1 });
noteSchema.index({ course: 1, verified: 1, createdAt: -1 });

module.exports = mongoose.model('Note', noteSchema);
