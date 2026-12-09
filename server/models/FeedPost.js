const mongoose = require('mongoose');

const feedPostSchema = new mongoose.Schema(
  {
    imageUrl: { type: String, default: '' },
    caption: { type: String, required: true },
    category: { type: String, default: 'results' },
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    likes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    comments: [
      {
        user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        authorName: String,
        authorRole: String,
        text: String,
        createdAt: { type: Date, default: Date.now },
      },
    ],
    tags: [String],
    createdAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

module.exports = mongoose.model('FeedPost', feedPostSchema);
