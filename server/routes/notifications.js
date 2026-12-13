const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Notification = require('../models/Notification');
const { protect } = require('../middleware/auth');
const { toSafeAvatarRef } = require('../utils/userMedia');

const ONE_HOUR_MS = 60 * 60 * 1000;

router.get('/', protect, async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json([]);
    }
    const cutoff = new Date(Date.now() - ONE_HOUR_MS);
    // Prune expired read notifications asynchronously so GET /notifications responds immediately
    Notification.deleteMany({
      user: req.user._id,
      read: true,
      readAt: { $ne: null, $lte: cutoff },
    }).catch(() => {});

    const notifications = await Notification.find({ user: req.user._id })
      .populate('sender', 'name username profilePicture avatar role')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    const sanitized = notifications.map((n) => {
      const senderId = n.sender?._id || n.sender;
      const safeAvatar = toSafeAvatarRef(senderId, n.sender?.profilePicture || n.sender?.avatar || n.senderAvatar || '');
      return {
        ...n,
        senderAvatar: safeAvatar,
        ...(n.sender && typeof n.sender === 'object'
          ? { sender: { ...n.sender, profilePicture: safeAvatar, avatar: safeAvatar } }
          : {}),
      };
    });
    res.json(sanitized);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.put('/:id/read', protect, async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json({ success: true });
    }
    const now = new Date();
    await Notification.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      { read: true, readAt: now }
    );
    res.json({ success: true, readAt: now.toISOString() });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.put('/read-all', protect, async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json({ success: true });
    }
    const now = new Date();
    await Notification.updateMany(
      { user: req.user._id, $or: [{ read: false }, { readAt: null }] },
      { $set: { read: true, readAt: now } }
    );
    res.json({ success: true, readAt: now.toISOString() });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
