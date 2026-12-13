const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const FeedPost = require('../models/FeedPost');
const User = require('../models/User');
const { authentication, protect } = require('../middleware/auth');
const { toSafeAvatarRef } = require('../utils/userMedia');

const feedUploadDir = path.join(__dirname, '..', 'uploads', 'feed');
if (!fs.existsSync(feedUploadDir)) {
  fs.mkdirSync(feedUploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, feedUploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.png';
    cb(null, `feed-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'), false);
    }
  },
});

// JSON fallback store when MongoDB is unavailable
const fallbackFeedPath = path.join(__dirname, '..', 'data', 'feed.json');
function readFallbackFeed() {
  try {
    if (fs.existsSync(fallbackFeedPath)) {
      const data = JSON.parse(fs.readFileSync(fallbackFeedPath, 'utf8'));
      if (Array.isArray(data)) return data;
    }
  } catch (e) {}
  return [];
}
function writeFallbackFeed(posts) {
  try {
    fs.writeFileSync(fallbackFeedPath, JSON.stringify(posts, null, 2), 'utf8');
  } catch (e) {}
}

router.get('/', authentication, async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json(readFallbackFeed());
    }
    const posts = await FeedPost.find()
      .populate('author', 'name username university role department profilePicture avatar')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    posts.forEach((p) => {
      if (p.author?._id) {
        const pic = toSafeAvatarRef(p.author._id, p.author.profilePicture || p.author.avatar || '');
        p.author.profilePicture = pic;
        p.author.avatar = pic;
      }
    });
    res.json(posts);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.get('/:id', authentication, async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      const post = readFallbackFeed().find((p) => String(p._id) === String(req.params.id));
      if (!post) return res.status(404).json({ message: 'Post not found' });
      return res.json(post);
    }
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ message: 'Post not found' });
    }
    const post = await FeedPost.findById(req.params.id)
      .populate('author', 'name username university role department profilePicture avatar');
    if (!post) return res.status(404).json({ message: 'Post not found' });
    res.json(post);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/', protect, upload.single('image'), async (req, res) => {
  try {
    const { imageUrl: rawUrl = '', caption = '', category = 'results', tags } = req.body;
    if (!caption.trim()) {
      return res.status(400).json({ message: 'Post caption or update text is required.' });
    }

    const imageUrl = req.file ? `/uploads/feed/${req.file.filename}` : rawUrl;
    const parsedTags = Array.isArray(tags)
      ? tags
      : typeof tags === 'string'
      ? tags.split(',').map((t) => t.trim()).filter(Boolean)
      : [];

    if (mongoose.connection.readyState !== 1) {
      const posts = readFallbackFeed();
      const newPost = {
        _id: 'f-' + Date.now(),
        imageUrl,
        caption: caption.trim(),
        category,
        tags: parsedTags,
        author: {
          _id: req.user._id,
          name: req.user.name,
          university: req.user.university,
          role: req.user.role,
          department: req.user.department,
        },
        likes: [],
        comments: [],
        createdAt: new Date().toISOString(),
      };
      posts.unshift(newPost);
      writeFallbackFeed(posts);
      return res.status(201).json(newPost);
    }

    const post = await FeedPost.create({
      imageUrl,
      caption: caption.trim(),
      category,
      tags: parsedTags,
      author: req.user._id,
    });

    await User.findByIdAndUpdate(req.user._id, {
      $inc: { feedCount: 1, xp: 10 },
    });

    await post.populate('author', 'name username university role department profilePicture avatar');
    const postObj = post.toObject();
    if (postObj.author?._id) {
      const pic = toSafeAvatarRef(postObj.author._id, postObj.author.profilePicture || postObj.author.avatar || '');
      postObj.author.profilePicture = pic;
      postObj.author.avatar = pic;
    }
    const io = req.app.get('io');
    if (io) {
      const emitAll = typeof io.emitBroadcast === 'function' ? io.emitBroadcast : (e, d) => io.emit(e, d);
      emitAll('feed:created', postObj);
    }
    res.status(201).json(postObj);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/:id/like', protect, async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      const posts = readFallbackFeed();
      const post = posts.find((p) => String(p._id) === String(req.params.id));
      if (!post) return res.status(404).json({ message: 'Post not found' });
      post.likes = post.likes || [];
      const uid = String(req.user._id);
      const idx = post.likes.indexOf(uid);
      if (idx > -1) post.likes.splice(idx, 1);
      else post.likes.push(uid);
      writeFallbackFeed(posts);
      return res.json({ likes: post.likes.length, liked: idx === -1 });
    }

    const post = await FeedPost.findById(req.params.id);
    if (!post) return res.status(404).json({ message: 'Post not found' });
    const idx = post.likes.findIndex((id) => String(id) === String(req.user._id));
    if (idx > -1) {
      post.likes.splice(idx, 1);
    } else {
      post.likes.push(req.user._id);
    }
    await post.save();
    const io = req.app.get('io');
    if (io) {
      const emitAll = typeof io.emitBroadcast === 'function' ? io.emitBroadcast : (e, d) => io.emit(e, d);
      emitAll('feed:liked', {
        postId: String(post._id),
        userId: String(req.user._id),
        likesCount: post.likes.length,
        liked: idx === -1,
      });
    }
    res.json({ likes: post.likes.length, liked: idx === -1 });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/:id/comment', protect, async (req, res) => {
  try {
    const text = String(req.body.text || '').trim();
    if (!text) return res.status(400).json({ message: 'Comment cannot be empty' });

    if (mongoose.connection.readyState !== 1) {
      const posts = readFallbackFeed();
      const post = posts.find((p) => String(p._id) === String(req.params.id));
      if (!post) return res.status(404).json({ message: 'Post not found' });
      const comment = {
        _id: 'c-' + Date.now(),
        user: req.user._id,
        authorName: req.user.name,
        authorRole: req.user.role,
        text,
        createdAt: new Date().toISOString(),
      };
      post.comments = [...(post.comments || []), comment];
      writeFallbackFeed(posts);
      return res.status(201).json(comment);
    }

    const post = await FeedPost.findById(req.params.id);
    if (!post) return res.status(404).json({ message: 'Post not found' });
    const comment = {
      user: req.user._id,
      authorName: req.user.name,
      authorRole: req.user.role,
      text,
      createdAt: new Date(),
    };
    post.comments.push(comment);
    await post.save();
    const savedComment = post.comments[post.comments.length - 1];
    const io = req.app.get('io');
    if (io) {
      const emitAll = typeof io.emitBroadcast === 'function' ? io.emitBroadcast : (e, d) => io.emit(e, d);
      emitAll('feed:commented', {
        postId: String(post._id),
        comment: savedComment,
        commentsCount: post.comments.length,
      });
    }
    res.status(201).json(savedComment);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.delete('/:id', protect, async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      const posts = readFallbackFeed();
      const post = posts.find((p) => String(p._id) === String(req.params.id));
      if (!post) return res.status(404).json({ message: 'Post not found' });
      const isAuthor = String(post.author?._id || post.author) === String(req.user._id);
      if (!isAuthor && req.user.role !== 'teacher') {
        return res.status(403).json({ message: 'Not authorized to delete this post' });
      }
      writeFallbackFeed(posts.filter((p) => String(p._id) !== String(req.params.id)));
      return res.json({ success: true });
    }

    const post = await FeedPost.findById(req.params.id);
    if (!post) return res.status(404).json({ message: 'Post not found' });
    const isAuthor = String(post.author) === String(req.user._id);
    if (!isAuthor && req.user.role !== 'teacher') {
      return res.status(403).json({ message: 'Not authorized to delete this post' });
    }
    await FeedPost.findByIdAndDelete(req.params.id);
    const io = req.app.get('io');
    if (io) {
      const emitAll = typeof io.emitBroadcast === 'function' ? io.emitBroadcast : (e, d) => io.emit(e, d);
      emitAll('feed:deleted', { postId: String(req.params.id) });
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
