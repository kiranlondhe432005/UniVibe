const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const User = require('../models/User');
const UserMedia = require('../models/UserMedia');
const Follow = require('../models/Follow');
const Note = require('../models/Note');
const Notification = require('../models/Notification');
const { authentication, protect } = require('../middleware/auth');
const { fallbackUsers, findFallbackById } = require('../utils/fallbackUsers');
const { computeNextStreak, getEffectiveStreak, getLocalDateStr } = require('../utils/streak');
const {
  parseImageDataUri,
  storeUserMediaIfDataUri,
  toSafeAvatarRef,
  getCachedUserMedia,
  setCachedUserMedia,
} = require('../utils/userMedia');

const pickPublicUser = (u, isUserOnline) => {
  const obj = u.toObject ? u.toObject() : { ...u };
  const idStr = String(obj._id);
  return {
    _id: obj._id,
    name: obj.name,
    username: obj.username || (obj.name || 'scholar').toLowerCase().replace(/[^a-z0-9_]/g, '_'),
    email: obj.email,
    role: obj.role,
    university: obj.university || '',
    school: obj.school || '',
    department: obj.department || '',
    designation: obj.designation || '',
    year: obj.year || '',
    classYear: obj.classYear || '',
    bio: obj.bio || '',
    avatar: toSafeAvatarRef(idStr, obj.profilePicture || obj.avatar || ''),
    profilePicture: toSafeAvatarRef(idStr, obj.profilePicture || obj.avatar || ''),
    coverImage:
      typeof obj.coverImage === 'string' && obj.coverImage.startsWith('data:') && obj.coverImage.length > 4096
        ? `/api/users/${idStr}/cover`
        : obj.coverImage || '',
    github: obj.github || '',
    linkedin: obj.linkedin || '',
    portfolio: obj.portfolio || '',
    xp: obj.xp || 0,
    streak: getEffectiveStreak(obj.streak, obj.lastProblemSolvedDate),
    problemsSolved: obj.problemsSolved || 0,
    notesUploaded: obj.notesUploaded || 0,
    followers: obj.followers || 0,
    following: obj.following || 0,
    followerIds: Array.isArray(obj.followerIds) ? obj.followerIds.map(String) : [],
    followingIds: Array.isArray(obj.followingIds) ? obj.followingIds.map(String) : [],
    verified: Boolean(obj.verified),
    online: typeof isUserOnline === 'function' ? isUserOnline(idStr) : false,
    lastSeen: obj.lastSeen || obj.lastActive || null,
  };
};

// Leaderboard
router.get('/leaderboard', authentication, async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      const safeUsers = fallbackUsers
        .map(({ password, ...u }) => ({
          ...u,
          streak: getEffectiveStreak(u.streak, u.lastProblemSolvedDate),
        }))
        .sort((a, b) => (b.xp || 0) - (a.xp || 0));
      return res.json(safeUsers);
    }
    const users = await User.find()
      .sort({ xp: -1 })
      .limit(20)
      .select('name username university xp streak lastProblemSolvedDate role verified department problemsSolved notesUploaded cgpa avatar profilePicture followers')
      .lean();
    const normalized = users.map((obj) => ({
      ...obj,
      avatar: toSafeAvatarRef(obj._id, obj.profilePicture || obj.avatar || ''),
      profilePicture: toSafeAvatarRef(obj._id, obj.profilePicture || obj.avatar || ''),
      streak: getEffectiveStreak(obj.streak, obj.lastProblemSolvedDate),
    }));
    res.json(normalized);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Search students, teachers, and notes from database (supports username search)
router.get('/search', authentication, async (req, res) => {
  try {
    const q = String(req.query.q || '').trim().replace(/^@/, '');
    if (!q) {
      return res.json({ users: [], notes: [] });
    }

    const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escapeRegex(q), 'i');
    const isUserOnline = req.app.get('isUserOnline');

    if (mongoose.connection.readyState !== 1) {
      const matchedUsers = fallbackUsers
        .filter((u) => regex.test(u.name) || regex.test(u.username || '') || regex.test(u.email) || regex.test(u.university || '') || regex.test(u.department || ''))
        .slice(0, 12)
        .map(({ password, ...u }) => pickPublicUser(u, isUserOnline));
      return res.json({ users: matchedUsers, notes: [] });
    }

    const currentUserId = req.user?._id;
    const isTeacher = req.user?.role === 'teacher';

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
        ...(isTeacher ? [] : currentUserId ? [{ $or: [{ verified: true }, { author: currentUserId }] }] : [{ verified: true }]),
      ],
    };

    const [users, notes] = await Promise.all([
      User.find({
        $or: [
          { username: regex },
          { name: regex },
          { email: regex },
          { university: regex },
          { department: regex },
        ],
      })
        .select('name username email role university school department year classYear designation bio avatar profilePicture coverImage xp streak lastProblemSolvedDate followers following followerIds followingIds verified notesUploaded problemsSolved lastSeen')
        .limit(12),
      Note.find(noteFilter)
        .populate('author', 'name username university role profilePicture avatar')
        .sort({ downloads: -1, createdAt: -1 })
        .limit(10),
    ]);

    res.json({
      users: users.map((u) => pickPublicUser(u, isUserOnline)),
      notes,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET list of users the current user follows (for Following Sidebar & Share Popup)
router.get('/following', protect, async (req, res) => {
  try {
    const isUserOnline = req.app.get('isUserOnline');
    const currentId = String(req.user._id);

    if (mongoose.connection.readyState !== 1) {
      const fbUser = findFallbackById(currentId);
      const ids = Array.isArray(fbUser?.followingIds) ? fbUser.followingIds.map(String) : [];
      const list = fallbackUsers
        .filter((u) => ids.includes(String(u._id)))
        .map(({ password, ...u }) => pickPublicUser(u, isUserOnline));
      return res.json(list);
    }

    const edges = await Follow.find({ followerId: req.user._id })
      .sort({ createdAt: -1 })
      .populate(
        'followingId',
        'name username email role university department avatar profilePicture followers following xp verified lastSeen'
      )
      .lean();

    let list = edges
      .map((e) => e.followingId)
      .filter(Boolean)
      .map((u) => pickPublicUser(u, isUserOnline));

    // Backfill check if Follow collection was empty but User.followingIds had legacy entries
    if (list.length === 0 && Array.isArray(req.user.followingIds) && req.user.followingIds.length > 0) {
      const legacyUsers = await User.find({ _id: { $in: req.user.followingIds } })
        .select('name username email role university department avatar profilePicture followers following xp verified lastSeen')
        .lean();
      list = legacyUsers.map((u) => pickPublicUser(u, isUserOnline));
    }

    res.json(list);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET list of followers of the current user
router.get('/followers', protect, async (req, res) => {
  try {
    const isUserOnline = req.app.get('isUserOnline');
    if (mongoose.connection.readyState !== 1) {
      const fbUser = findFallbackById(req.user._id);
      const ids = Array.isArray(fbUser?.followerIds) ? fbUser.followerIds.map(String) : [];
      const list = fallbackUsers
        .filter((u) => ids.includes(String(u._id)))
        .map(({ password, ...u }) => pickPublicUser(u, isUserOnline));
      return res.json(list);
    }

    const edges = await Follow.find({ followingId: req.user._id })
      .sort({ createdAt: -1 })
      .populate(
        'followerId',
        'name username email role university department avatar profilePicture followers following xp verified lastSeen'
      )
      .lean();

    const list = edges
      .map((e) => e.followerId)
      .filter(Boolean)
      .map((u) => pickPublicUser(u, isUserOnline));
    res.json(list);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET user profile by username
router.get('/by-username/:username', authentication, async (req, res) => {
  try {
    const uname = String(req.params.username || '').trim().replace(/^@/, '').toLowerCase();
    const isUserOnline = req.app.get('isUserOnline');

    if (mongoose.connection.readyState !== 1) {
      const fb = fallbackUsers.find((u) => (u.username || '').toLowerCase() === uname);
      if (!fb) return res.status(404).json({ message: 'User not found' });
      const { password, ...safe } = fb;
      const isFollowing = (req.user?.followingIds || []).map(String).includes(String(safe._id));
      return res.json({ ...pickPublicUser(safe, isUserOnline), notes: [], isFollowing });
    }

    const user = await User.findOne({ username: new RegExp(`^${uname.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }).select('-password');
    if (!user) return res.status(404).json({ message: 'User not found' });

    const [followersCount, followingCount, followEdge] = await Promise.all([
      Follow.countDocuments({ followingId: user._id }),
      Follow.countDocuments({ followerId: user._id }),
      req.user?._id
        ? Follow.findOne({ followerId: req.user._id, followingId: user._id }).select('_id')
        : null,
    ]);

    const pub = pickPublicUser(user, isUserOnline);
    pub.followers = followersCount;
    pub.following = followingCount;

    res.json({
      ...pub,
      isFollowing: Boolean(followEdge),
    });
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
      update.$inc = { notesUploaded: 1, vaultCount: 1 };
    }

    const user = await User.findByIdAndUpdate(req.user._id, update, { new: true }).select('-password');
    res.json(user);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Follow / Unfollow another student or teacher (backed by Follow relationship collection)
router.post('/follow/:id', protect, async (req, res) => {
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

      target.followerIds = Array.isArray(target.followerIds) ? target.followerIds.map(String) : [];
      if (current) {
        current.followingIds = Array.isArray(current.followingIds) ? current.followingIds.map(String) : [];
      }

      const alreadyFollowing =
        target.followerIds.includes(currentId) ||
        (current ? current.followingIds.includes(targetId) : false);

      if (alreadyFollowing) {
        target.followerIds = target.followerIds.filter((id) => id !== currentId);
        target.followers = target.followerIds.length;
        if (current) {
          current.followingIds = current.followingIds.filter((id) => id !== targetId);
          current.following = current.followingIds.length;
        }
      } else {
        if (!target.followerIds.includes(currentId)) target.followerIds.push(currentId);
        target.followers = target.followerIds.length;
        if (current) {
          if (!current.followingIds.includes(targetId)) current.followingIds.push(targetId);
          current.following = current.followingIds.length;
        }
      }

      return res.json({
        success: true,
        following: !alreadyFollowing,
        followers: target.followers,
        currentUserFollowing: current ? current.following : 0,
        followingIds: current ? current.followingIds : [],
        followerIds: target.followerIds,
      });
    }

    if (!mongoose.Types.ObjectId.isValid(targetId)) {
      return res.status(400).json({ message: 'Invalid user ID.' });
    }

    const [targetUser, existingEdge] = await Promise.all([
      User.findById(targetId).select('name username profilePicture avatar role followerIds'),
      Follow.exists({ followerId: currentId, followingId: targetId }),
    ]);

    const currentUser = req.user;
    if (!targetUser || !currentUser) {
      return res.status(404).json({ message: 'User not found' });
    }

    const isLegacyFollowing =
      (targetUser.followerIds || []).some((id) => String(id) === currentId) ||
      (currentUser.followingIds || []).some((id) => String(id) === targetId);

    const alreadyFollowing = Boolean(existingEdge) || isLegacyFollowing;

    let createdNotificationPayload = null;

    if (alreadyFollowing) {
      await Promise.all([
        Follow.deleteOne({ followerId: currentUser._id, followingId: targetUser._id }),
        User.findByIdAndUpdate(targetUser._id, { $pull: { followerIds: currentUser._id } }),
        User.findByIdAndUpdate(currentUser._id, { $pull: { followingIds: targetUser._id } }),
      ]);
    } else {
      const notifId = new mongoose.Types.ObjectId();
      const senderAvatar = toSafeAvatarRef(currentUser._id, currentUser.profilePicture || currentUser.avatar || '');
      const senderUsername =
        currentUser.username || (currentUser.name || 'scholar').toLowerCase().replace(/[^a-z0-9_]/g, '_');

      createdNotificationPayload = {
        _id: notifId,
        user: targetUser._id,
        sender: currentUser._id,
        senderName: currentUser.name,
        senderUsername,
        senderAvatar,
        title: 'New Follower',
        message: `${currentUser.name} (@${senderUsername}) started following you!`,
        type: 'follow',
        read: false,
        link: `/profile/${currentUser._id}`,
        createdAt: new Date(),
      };

      await Promise.all([
        Follow.create({ followerId: currentUser._id, followingId: targetUser._id }).catch((dupErr) => {
          if (dupErr?.code !== 11000) throw dupErr;
        }),
        User.findByIdAndUpdate(targetUser._id, { $addToSet: { followerIds: currentUser._id } }),
        User.findByIdAndUpdate(currentUser._id, { $addToSet: { followingIds: targetUser._id } }),
        Notification.create(createdNotificationPayload).catch(() => null),
      ]);
    }

    // Recompute exact counts directly from Follow relationships in DB
    const [
      targetFollowerEdges,
      targetFollowingCount,
      currentFollowerCount,
      currentFollowingEdges,
    ] = await Promise.all([
      Follow.find({ followingId: targetUser._id }).select('followerId').lean(),
      Follow.countDocuments({ followerId: targetUser._id }),
      Follow.countDocuments({ followingId: currentUser._id }),
      Follow.find({ followerId: currentUser._id }).select('followingId').lean(),
    ]);

    const targetFollowersCount = targetFollowerEdges.length;
    const currentFollowingCount = currentFollowingEdges.length;
    const targetFollowerIds = targetFollowerEdges.map((e) => e.followerId);
    const currentFollowingIds = currentFollowingEdges.map((e) => e.followingId);

    // Real-time Socket.IO events immediately while User cached counts update in background
    const io = req.app.get('io');
    if (io) {
      const emitUser = typeof io.emitToUser === 'function'
        ? io.emitToUser
        : (uid, ev, data) => io.to(`user:${uid}`).emit(ev, data);
      if (createdNotificationPayload) {
        emitUser(targetId, 'notification:new', {
          ...createdNotificationPayload,
          sender: {
            _id: currentUser._id,
            name: currentUser.name,
            username: currentUser.username,
            profilePicture: createdNotificationPayload.senderAvatar,
            avatar: createdNotificationPayload.senderAvatar,
            role: currentUser.role,
          },
        });
      }
      emitUser(targetId, 'follow:updated', {
        userId: targetId,
        followers: targetFollowersCount,
        following: targetFollowingCount,
        followerIds: targetFollowerIds.map(String),
      });
      emitUser(currentId, 'follow:updated', {
        userId: currentId,
        followers: currentFollowerCount,
        following: currentFollowingCount,
        followingIds: currentFollowingIds.map(String),
      });
    }

    Promise.all([
      User.findByIdAndUpdate(targetUser._id, {
        $set: {
          followers: targetFollowersCount,
          following: targetFollowingCount,
          followerIds: targetFollowerIds,
        },
      }),
      User.findByIdAndUpdate(currentUser._id, {
        $set: {
          followers: currentFollowerCount,
          following: currentFollowingCount,
          followingIds: currentFollowingIds,
        },
      }),
    ]).catch(() => {});

    res.json({
      success: true,
      following: !alreadyFollowing,
      followers: targetFollowersCount,
      targetFollowing: targetFollowingCount,
      currentUserFollowing: currentFollowingCount,
      currentUserFollowers: currentFollowerCount,
      followingIds: currentFollowingIds.map(String),
      followerIds: targetFollowerIds.map(String),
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
    if (username !== undefined) updates.username = String(username).trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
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

    if (updates.coverImage !== undefined) {
      updates.coverImage = await storeUserMediaIfDataUri(req.user._id, 'cover', updates.coverImage);
    }
    if (updates.profilePicture !== undefined) {
      const storedAvatarUrl = await storeUserMediaIfDataUri(req.user._id, 'avatar', updates.profilePicture);
      updates.profilePicture = storedAvatarUrl;
      updates.avatar = storedAvatarUrl;
    }

    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updates },
      { new: true }
    )
      .select('-password')
      .lean();

    res.json(user);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET registered teachers/professors for Course Professor autocomplete
router.get('/teachers', protect, async (req, res) => {
  try {
    const q = String(req.query.q || '').trim().replace(/^@/, '');
    if (mongoose.connection.readyState !== 1) {
      const teachers = fallbackUsers
        .filter((u) => u.role === 'teacher')
        .filter((u) => {
          if (!q) return true;
          const lower = q.toLowerCase();
          return (
            (u.name || '').toLowerCase().includes(lower) ||
            (u.username || '').toLowerCase().includes(lower) ||
            (u.department || '').toLowerCase().includes(lower) ||
            (u.university || '').toLowerCase().includes(lower)
          );
        })
        .map(({ password, ...u }) => ({
          _id: u._id,
          name: u.name,
          username: u.username || '',
          department: u.department || '',
          designation: u.designation || '',
          university: u.university || '',
          profilePicture: u.profilePicture || u.avatar || '',
          avatar: u.profilePicture || u.avatar || '',
        }));
      return res.json(teachers);
    }

    const filter = { role: 'teacher' };
    if (q) {
      const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { name: regex },
        { username: regex },
        { department: regex },
        { university: regex },
      ];
    }

    const teachers = await User.find(filter)
      .select('name username department designation university profilePicture avatar')
      .sort({ name: 1 })
      .limit(50)
      .lean();

    res.json(
      teachers.map((t) => ({
        ...t,
        profilePicture: toSafeAvatarRef(t._id, t.profilePicture || t.avatar || ''),
        avatar: toSafeAvatarRef(t._id, t.profilePicture || t.avatar || ''),
      }))
    );
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Serve cached avatar / cover binary without bloating User JSON documents
async function serveUserMedia(req, res, kind) {
  try {
    const targetId = String(req.params.id || '');
    if (mongoose.connection.readyState !== 1 || !mongoose.Types.ObjectId.isValid(targetId)) {
      return res.status(404).end();
    }

    const cached = getCachedUserMedia(targetId, kind);
    if (cached?.buffer) {
      res.setHeader('Content-Type', cached.contentType || 'image/jpeg');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.send(cached.buffer);
    }

    const media = await UserMedia.findOne({ userId: targetId, kind })
      .select('contentType data updatedAt')
      .lean();
    if (media?.data) {
      const buf = Buffer.isBuffer(media.data) ? media.data : Buffer.from(media.data.buffer || media.data);
      const contentType = media.contentType || 'image/jpeg';
      setCachedUserMedia(targetId, kind, { contentType, buffer: buf });
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.send(buf);
    }

    // Legacy fallback if base64 is still directly on the User document
    const fieldSel = kind === 'cover' ? 'coverImage' : 'profilePicture avatar';
    const userDoc = await User.findById(targetId).select(fieldSel).lean();
    if (!userDoc) return res.status(404).end();

    const raw = kind === 'cover' ? userDoc.coverImage : (userDoc.profilePicture || userDoc.avatar);
    const parsed = parseImageDataUri(raw);
    if (parsed) {
      setCachedUserMedia(targetId, kind, parsed);
      res.setHeader('Content-Type', parsed.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.send(parsed.buffer);
    }
    if (raw && /^https?:\/\//i.test(raw)) {
      return res.redirect(raw);
    }
    return res.status(404).end();
  } catch {
    return res.status(404).end();
  }
}

router.get('/:id/avatar', (req, res) => serveUserMedia(req, res, 'avatar'));
router.get('/:id/cover', (req, res) => serveUserMedia(req, res, 'cover'));

// Get user profile by ID (Read-only peer profile view / popup data)
router.get('/:id', authentication, async (req, res) => {
  try {
    const targetId = String(req.params.id);
    const isUserOnline = req.app.get('isUserOnline');

    if (mongoose.connection.readyState !== 1) {
      const fb = findFallbackById(targetId);
      if (!fb) return res.status(404).json({ message: 'User not found' });
      const { password, ...safe } = fb;
      const pub = pickPublicUser(safe, isUserOnline);
      const isFollowing = (req.user?.followingIds || []).map(String).includes(targetId);
      return res.json({ ...pub, notes: [], isFollowing });
    }

    if (!mongoose.Types.ObjectId.isValid(targetId)) {
      return res.status(404).json({ message: 'User not found' });
    }

    const user = await User.findById(targetId).select('-password').lean();
    if (!user) return res.status(404).json({ message: 'User not found' });

    const isOwn = req.user?._id && String(req.user._id) === targetId;

    const [notes, followerEdges, followingEdges, followEdge, followsYouEdge] = await Promise.all([
      Note.find({
        author: user._id,
        ...(isOwn ? {} : { verified: true }),
      })
        .select('-annotatedPreview')
        .populate('author', 'name username university role profilePicture avatar')
        .sort({ createdAt: -1 })
        .limit(20)
        .lean(),
      Follow.find({ followingId: user._id }).select('followerId').lean(),
      Follow.find({ followerId: user._id }).select('followingId').lean(),
      req.user?._id
        ? Follow.exists({ followerId: req.user._id, followingId: user._id })
        : null,
      req.user?._id
        ? Follow.exists({ followerId: user._id, followingId: req.user._id })
        : null,
    ]);

    const followersCount = followerEdges.length;
    const followingCount = followingEdges.length;
    const isFollowing =
      Boolean(followEdge) ||
      (req.user?.followingIds || []).map(String).includes(targetId) ||
      (user.followerIds || []).map(String).includes(String(req.user?._id));

    const userObj = pickPublicUser(user, isUserOnline);
    userObj.followers = followersCount;
    userObj.following = followingCount;
    userObj.followerIds = followerEdges.map((e) => String(e.followerId));
    userObj.followingIds = followingEdges.map((e) => String(e.followingId));

    res.json({
      ...userObj,
      notes,
      isFollowing,
      followsYou: Boolean(followsYouEdge),
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
