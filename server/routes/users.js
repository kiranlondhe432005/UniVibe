const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const User = require('../models/User');
const Note = require('../models/Note');
const Notification = require('../models/Notification');
const { authentication } = require('../middleware/auth');
const { fallbackUsers, findFallbackById } = require('../utils/fallbackUsers');
const { computeNextStreak, getLocalDateStr } = require('../utils/streak');

// Leaderboard
router.get('/leaderboard', authentication, async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      const safeUsers = fallbackUsers
        .map(({ password, ...u }) => u)
        .sort((a, b) => (b.xp || 0) - (a.xp || 0));
      return res.json(safeUsers);
    }
    const users = await User.find()
      .sort({ xp: -1 })
      .limit(20)
      .select('name username university xp streak role verified department problemsSolved notesUploaded cgpa avatar profilePicture followers');
    res.json(users);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Search students, teachers, and notes from database
router.get('/search', authentication, async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    if (!q) {
      return res.json({ users: [], notes: [] });
    }

    const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escapeRegex(q), 'i');

    if (mongoose.connection.readyState !== 1) {
      const matchedUsers = fallbackUsers
        .filter((u) => regex.test(u.name) || regex.test(u.username || '') || regex.test(u.email) || regex.test(u.university || '') || regex.test(u.department || ''))
        .slice(0, 10)
        .map(({ password, ...u }) => u);
      return res.json({ users: matchedUsers, notes: [] });
    }

    const currentUserId = req.user._id;
    const isTeacher = req.user.role === 'teacher';

    const noteFilter = {
      $and: [
        {
          $or: [
            { title: regex },
            { course: regex },
            { subject: regex },
            { tags: regex },
          ],
        },
        ...(isTeacher ? [] : [{ $or: [{ verified: true }, { author: currentUserId }] }]),
      ],
    };

    const [users, notes] = await Promise.all([
      User.find({
        $or: [
          { name: regex },
          { username: regex },
          { email: regex },
          { university: regex },
          { department: regex },
        ],
      })
        .select('name username email role university school department year classYear designation bio avatar profilePicture coverImage xp streak followers following verified notesUploaded')
        .limit(10),
      Note.find(noteFilter)
        .populate('author', 'name university role')
        .sort({ downloads: -1, createdAt: -1 })
        .limit(10),
    ]);

    res.json({ users, notes });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Update stats (solve problem, post to feed, etc.)
router.post('/activity', authentication, async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json(req.user);
    }

    const { type, problemId, xp = 10 } = req.body;
    const update = {};
    const today = getLocalDateStr();

    if (type === 'problem') {
      const userDoc = await User.findById(req.user._id);
      const alreadySolved =
        problemId && Array.isArray(userDoc?.solvedProblems) && userDoc.solvedProblems.includes(Number(problemId));
      if (!alreadySolved) {
        update.$inc = { problemsSolved: 1, xp: Number(xp) || 10 };
        if (problemId) {
          update.$addToSet = { solvedProblems: Number(problemId) };
        }
      }
      if (userDoc) {
        const nextStreak = computeNextStreak(userDoc.streak, userDoc.lastProblemSolvedDate, today);
        update.streak = nextStreak.streak;
        update.lastProblemSolvedDate = nextStreak.lastProblemSolvedDate;
      }
    } else if (type === 'feed') {
      update.$inc = { feedCount: 1, xp: 10 };
    } else if (type === 'discussion') {
      update.$inc = { discussionsCount: 1, xp: 10 };
    } else if (type === 'note') {
      update.$inc = { notesUploaded: 1, vaultCount: 1, xp: 20 };
    }

    const user = await User.findByIdAndUpdate(req.user._id, update, { new: true }).select('-password');
    res.json(user);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Follow / Unfollow another student or teacher
router.post('/follow/:id', authentication, async (req, res) => {
  try {
    const targetId = String(req.params.id);
    const currentId = String(req.user._id);

    if (targetId === currentId) {
      return res.status(400).json({ message: 'You cannot follow your own profile.' });
    }

    if (mongoose.connection.readyState !== 1) {
      const target = findFallbackById(targetId);
      const current = findFallbackById(currentId);
      if (!target) return res.status(404).json({ message: 'User not found' });

      target.followerIds = target.followerIds || [];
      const alreadyFollowing = target.followerIds.includes(currentId);

      if (alreadyFollowing) {
        target.followerIds = target.followerIds.filter((id) => id !== currentId);
        target.followers = Math.max(0, (target.followers || 1) - 1);
        if (current) {
          current.followingIds = (current.followingIds || []).filter((id) => id !== targetId);
          current.following = Math.max(0, (current.following || 1) - 1);
        }
      } else {
        target.followerIds.push(currentId);
        target.followers = (target.followers || 0) + 1;
        if (current) {
          current.followingIds = current.followingIds || [];
          if (!current.followingIds.includes(targetId)) current.followingIds.push(targetId);
          current.following = (current.following || 0) + 1;
        }
      }

      return res.json({
        success: true,
        following: !alreadyFollowing,
        followers: target.followers,
        currentUserFollowing: current ? current.following : 0,
        followingIds: current ? current.followingIds : [],
      });
    }

    const [targetUser, currentUser] = await Promise.all([
      User.findById(targetId),
      User.findById(currentId),
    ]);

    if (!targetUser || !currentUser) {
      return res.status(404).json({ message: 'User not found' });
    }

    const existingFollowerIds = (targetUser.followerIds || []).map(String);
    const existingFollowingIds = (currentUser.followingIds || []).map(String);
    const alreadyFollowing =
      existingFollowerIds.includes(currentId) || existingFollowingIds.includes(targetId);

    if (alreadyFollowing) {
      targetUser.followerIds = (targetUser.followerIds || []).filter((id) => String(id) !== currentId);
      targetUser.followers = Math.max(0, (targetUser.followers || 1) - 1);
      currentUser.followingIds = (currentUser.followingIds || []).filter((id) => String(id) !== targetId);
      currentUser.following = Math.max(0, (currentUser.following || 1) - 1);
    } else {
      targetUser.followerIds = [...(targetUser.followerIds || []), currentUser._id];
      targetUser.followers = (targetUser.followers || 0) + 1;
      currentUser.followingIds = [...(currentUser.followingIds || []), targetUser._id];
      currentUser.following = (currentUser.following || 0) + 1;

      await Notification.create({
        user: targetUser._id,
        title: 'New Campus Follower 👥',
        message: `${currentUser.name} (${currentUser.role === 'teacher' ? 'Faculty' : 'Student'}) started following you!`,
        type: 'system',
        link: `/profile/${currentUser._id}`,
      }).catch(() => {});
    }

    await Promise.all([targetUser.save(), currentUser.save()]);

    res.json({
      success: true,
      following: !alreadyFollowing,
      followers: targetUser.followers,
      currentUserFollowing: currentUser.following,
      followingIds: (currentUser.followingIds || []).map(String),
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Get user profile by ID (Read-only peer profile view)
router.get('/:id', authentication, async (req, res) => {
  try {
    const targetId = String(req.params.id);

    if (mongoose.connection.readyState !== 1) {
      const fb = findFallbackById(targetId);
      if (!fb) return res.status(404).json({ message: 'User not found' });
      const { password, ...safe } = fb;
      const isFollowing = (req.user.followingIds || []).map(String).includes(targetId);
      return res.json({ ...safe, notes: [], isFollowing });
    }

    const user = await User.findById(targetId).select('-password');
    if (!user) return res.status(404).json({ message: 'User not found' });

    const isOwn = String(req.user._id) === targetId;
    const notes = await Note.find({
      author: user._id,
      ...(isOwn ? {} : { verified: true }),
    })
      .populate('author', 'name university role')
      .sort({ createdAt: -1 })
      .limit(20);

    const isFollowing =
      (req.user.followingIds || []).map(String).includes(targetId) ||
      (user.followerIds || []).map(String).includes(String(req.user._id));

    res.json({
      ...user.toObject(),
      followerIds: (user.followerIds || []).map(String),
      followingIds: (user.followingIds || []).map(String),
      notes,
      isFollowing,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Update user profile (followers & following counts CANNOT be edited by the user)
router.put('/profile', authentication, async (req, res) => {
  try {
    const {
      name,
      username,
      bio,
      university,
      school,
      department,
      year,
      classYear,
      cgpa,
      gpa,
      avatar,
      profilePicture,
      coverImage,
      github,
      linkedin,
      portfolio,
    } = req.body;

    const updates = {};
    if (name !== undefined) updates.name = name;
    if (username !== undefined) updates.username = username;
    if (bio !== undefined) updates.bio = bio;
    if (university !== undefined) updates.university = university;
    if (school !== undefined) updates.school = school;
    if (department !== undefined) updates.department = department;
    if (year !== undefined) updates.year = year;
    if (classYear !== undefined) updates.classYear = classYear;
    if (coverImage !== undefined) updates.coverImage = coverImage;
    if (github !== undefined) updates.github = github;
    if (linkedin !== undefined) updates.linkedin = linkedin;
    if (portfolio !== undefined) updates.portfolio = portfolio;

    if (cgpa !== undefined) {
      updates.cgpa = String(cgpa);
      const parsed = parseFloat(cgpa);
      if (!isNaN(parsed)) updates.gpa = parsed;
    } else if (gpa !== undefined) {
      updates.gpa = Number(gpa);
      updates.cgpa = Number(gpa).toFixed(2);
    }

    if (profilePicture !== undefined) {
      updates.profilePicture = profilePicture;
      updates.avatar = profilePicture;
    } else if (avatar !== undefined) {
      updates.avatar = avatar;
      updates.profilePicture = avatar;
    }

    if (mongoose.connection.readyState !== 1) {
      return res.json({ ...req.user, ...updates });
    }

    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updates },
      { new: true }
    ).select('-password');

    res.json(user);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
