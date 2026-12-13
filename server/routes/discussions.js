const express = require('express');
const router = express.Router();
const Discussion = require('../models/Discussion');
const User = require('../models/User');
const { authentication, protect } = require('../middleware/auth');
const { toSafeAvatarRef } = require('../utils/userMedia');

router.get('/', authentication, async (req, res) => {
  try {
    const { course, search } = req.query;
    const query = {};
    if (course && course !== 'all') query.course = course;
    if (search) query.title = { $regex: search, $options: 'i' };
    const discussions = await Discussion.find(query)
      .populate('author', 'name username university role verified profilePicture avatar')
      .populate('replies.author', 'name username university role verified profilePicture avatar')
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();
    discussions.forEach((d) => {
      if (d.author?._id) {
        const pic = toSafeAvatarRef(d.author._id, d.author.profilePicture || d.author.avatar || '');
        d.author.profilePicture = pic;
        d.author.avatar = pic;
      }
      if (Array.isArray(d.replies)) {
        d.replies.forEach((r) => {
          if (r.author?._id) {
            const pic = toSafeAvatarRef(r.author._id, r.author.profilePicture || r.author.avatar || '');
            r.author.profilePicture = pic;
            r.author.avatar = pic;
          }
        });
      }
    });
    res.json(discussions);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/', protect, async (req, res) => {
  try {
    const { title, body, course, category, tags } = req.body;
    const discussion = await Discussion.create({
      title,
      body,
      course,
      category,
      tags,
      author: req.user._id,
    });

    // Increment author's discussionsCount and XP (+10 XP)
    await User.findByIdAndUpdate(req.user._id, {
      $inc: { discussionsCount: 1, xp: 10 },
    });

    await discussion.populate('author', 'name username university role verified profilePicture avatar');
    const io = req.app.get('io');
    if (io) {
      const broadcast = typeof io.emitBroadcast === 'function' ? io.emitBroadcast : (e, d) => io.emit(e, d);
      broadcast('discussion:created', discussion);
    }
    res.status(201).json(discussion);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/:id/upvote', protect, async (req, res) => {
  try {
    const disc = await Discussion.findById(req.params.id);
    if (!disc) return res.status(404).json({ message: 'Discussion not found' });
    const idx = disc.upvotes.indexOf(req.user._id);
    if (idx > -1) {
      disc.upvotes.splice(idx, 1);
    } else {
      disc.upvotes.push(req.user._id);
    }
    await disc.save();
    const io = req.app.get('io');
    if (io) {
      const broadcast = typeof io.emitBroadcast === 'function' ? io.emitBroadcast : (e, d) => io.emit(e, d);
      broadcast('discussion:upvoted', {
        discussionId: String(disc._id),
        upvotes: disc.upvotes.map((u) => String(u)),
      });
    }
    res.json({ upvotes: disc.upvotes.length, upvoted: idx === -1 });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/:id/reply', protect, async (req, res) => {
  try {
    const { text } = req.body;
    const trimmed = String(text || '').trim();
    if (!trimmed) {
      return res.status(400).json({ message: 'Reply text is required' });
    }
    const disc = await Discussion.findById(req.params.id);
    if (!disc) return res.status(404).json({ message: 'Discussion not found' });
    disc.replies.push({ author: req.user._id, text: trimmed });
    await disc.save();
    await disc.populate('replies.author', 'name username university role verified profilePicture avatar');
    const savedReply = disc.replies[disc.replies.length - 1];
    const io = req.app.get('io');
    if (io) {
      const broadcast = typeof io.emitBroadcast === 'function' ? io.emitBroadcast : (e, d) => io.emit(e, d);
      broadcast('discussion:reply', {
        discussionId: String(disc._id),
        reply: savedReply,
      });
    }
    res.json(savedReply);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
