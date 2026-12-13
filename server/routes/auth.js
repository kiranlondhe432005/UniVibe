const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const User = require('../models/User');
const Follow = require('../models/Follow');
const { authentication } = require('../middleware/auth');
const {
  findFallbackByEmail,
  createFallbackUser,
  verifyFallbackPassword,
} = require('../utils/fallbackUsers');
const { getEffectiveStreak, getLocalDateStr } = require('../utils/streak');
const { toSafeAvatarRef } = require('../utils/userMedia');

const JWT_EXPIRY = process.env.JWT_EXPIRES_IN || '30d'; // 1 month expiry

const generateToken = (id) =>
  jwt.sign({ id: String(id) }, process.env.JWT_SECRET || 'univibe_super_secret_jwt_key_2025', {
    expiresIn: JWT_EXPIRY,
  });

const formatUserResponse = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  username: user.username || (user.name || 'scholar').toLowerCase().replace(/\s+/g, '_'),
  university: user.university || 'Savitribai Phule Pune University (SPPU), Pune',
  school: user.school || (user.role === 'teacher' ? 'Faculty of Computer Engineering' : 'Department of Computer Engineering'),
  department: user.department || 'Computer Engineering',
  year: user.year || (user.role === 'teacher' ? 'Faculty Lead' : 'Junior (6th Sem)'),
  classYear: user.classYear || (user.role === 'teacher' ? 'Faculty Lead' : 'Class of 2026'),
  designation: user.designation || (user.role === 'teacher' ? 'Academic Auditor & Faculty' : 'Student'),
  semester: user.semester || '',
  gradYear: user.gradYear || '',
  experience: user.experience || '',
  phone: user.phone || '',
  dob: user.dob || '',
  pronouns: user.pronouns || '',
  gender: user.gender || '',
  verificationDocName: user.verificationDocName || '',
  bio: user.bio || '',
  avatar: toSafeAvatarRef(user._id, user.profilePicture || user.avatar || ''),
  profilePicture: toSafeAvatarRef(user._id, user.profilePicture || user.avatar || ''),
  coverImage:
    typeof user.coverImage === 'string' && user.coverImage.startsWith('data:') && user.coverImage.length > 4096
      ? `/api/users/${user._id}/cover`
      : user.coverImage || '',
  github: user.github || '',
  linkedin: user.linkedin || '',
  portfolio: user.portfolio || '',
  followers: user.followers || 0,
  following: user.following || 0,
  followerIds: Array.isArray(user.followerIds) ? user.followerIds.map(String) : [],
  followingIds: Array.isArray(user.followingIds) ? user.followingIds.map(String) : [],
  cgpa: user.cgpa || (user.gpa ? user.gpa.toFixed(2) : '0.00'),
  gpa: user.gpa !== undefined ? user.gpa : 0,
  verified: user.verified,
  xp: user.xp || 0,
  streak: getEffectiveStreak(user.streak, user.lastProblemSolvedDate),
  lastProblemSolvedDate: user.lastProblemSolvedDate || '',
  consecutiveDays: user.consecutiveDays || 0,
  lastActiveDate: user.lastActiveDate || '',
  notesUploaded: user.notesUploaded || 0,
  notesAudited: user.notesAudited || 0,
  vaultCount: user.vaultCount || user.notesUploaded || 0,
  feedCount: user.feedCount || 0,
  eventsCount: user.eventsCount || 0,
  discussionsCount: user.discussionsCount || 0,
  problemsSolved: user.problemsSolved || 0,
  solvedProblems: user.solvedProblems || [],
});

const generateUniqueUsername = async (name, email) => {
  const base = String(name || email.split('@')[0] || 'scholar')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '') || 'scholar';

  if (mongoose.connection.readyState !== 1) return base;
  const existing = await User.findOne({ username: base }).select('_id');
  if (!existing) return base;
  return `${base}_${Math.floor(100 + Math.random() * 900)}`;
};

const syncUserFollowCounts = async (user) => {
  if (mongoose.connection.readyState !== 1 || !user?._id) return user;
  const [followersEdges, followingEdges] = await Promise.all([
    Follow.find({ followingId: user._id }).select('followerId').lean(),
    Follow.find({ followerId: user._id }).select('followingId').lean(),
  ]);
  // Preserve legacy followerIds/followingIds if Follow collection hasn't been backfilled yet
  if (followersEdges.length > 0 || followingEdges.length > 0) {
    user.followerIds = followersEdges.map((e) => e.followerId);
    user.followingIds = followingEdges.map((e) => e.followingId);
    user.followers = followersEdges.length;
    user.following = followingEdges.length;
  } else {
    user.followers = Array.isArray(user.followerIds) ? user.followerIds.length : user.followers || 0;
    user.following = Array.isArray(user.followingIds) ? user.followingIds.length : user.following || 0;
  }
  return user;
};

// @route POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const {
      name,
      username,
      email,
      password,
      role,
      university,
      department,
      year,
      designation,
      semester,
      gradYear,
      experience,
      phone,
      dob,
      pronouns,
      gender,
      verificationDocName,
    } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Please fill all required fields (name, email, password)' });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const today = getLocalDateStr();
    const resolvedRole = role === 'teacher' ? 'teacher' : 'student';
    const resolvedUni = university || 'Savitribai Phule Pune University (SPPU), Pune';
    const resolvedDept = department || 'Computer Engineering';
    const resolvedYear =
      year ||
      semester ||
      (resolvedRole === 'teacher' ? designation || 'Faculty Lead' : 'Semester 3 (2nd Year)');

    const resolvedUsername =
      username && String(username).trim()
        ? String(username).trim().toLowerCase().replace(/[^a-z0-9_]/g, '_')
        : await generateUniqueUsername(name, cleanEmail);

    const userData = {
      name,
      username: resolvedUsername,
      email: cleanEmail,
      password,
      role: resolvedRole,
      university: resolvedUni,
      department: resolvedDept,
      year: resolvedYear,
      classYear: gradYear ? `Class of ${gradYear}` : resolvedRole === 'teacher' ? 'Faculty Lead' : 'Class of 2027',
      designation: designation || (resolvedRole === 'teacher' ? 'Associate Professor' : 'Undergraduate Scholar'),
      semester: semester || '',
      gradYear: gradYear || '',
      experience: experience || '',
      phone: phone || '',
      dob: dob || '',
      pronouns: pronouns || '',
      gender: gender || '',
      verificationDocName: verificationDocName || '',
      bio: '',
      profilePicture: '',
      avatar: '',
      cgpa: '0.00',
      gpa: 0,
      xp: 0,
      streak: 0,
      lastProblemSolvedDate: '',
      consecutiveDays: 1,
      lastActiveDate: today,
      notesUploaded: 0,
      vaultCount: 0,
      feedCount: 0,
      discussionsCount: 0,
      problemsSolved: 0,
      solvedProblems: [],
      verified: true,
    };

    let createdUser;
    if (mongoose.connection.readyState === 1) {
      const exists = await User.findOne({ email: cleanEmail });
      if (exists) {
        return res.status(400).json({ message: 'Email already registered' });
      }
      createdUser = await User.create(userData);
    } else {
      const exists = findFallbackByEmail(cleanEmail);
      if (exists) {
        return res.status(400).json({ message: 'Email already registered' });
      }
      createdUser = await createFallbackUser(userData);
    }

    res.status(201).json({
      token: generateToken(createdUser._id),
      expiresIn: JWT_EXPIRY,
      user: formatUserResponse(createdUser),
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// @route POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const cleanEmail = String(email || '').trim().toLowerCase();

    if (!cleanEmail || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    let user = null;
    if (mongoose.connection.readyState === 1) {
      user = await User.findOne({ email: cleanEmail }).lean();
      if (!user || !(await bcrypt.compare(password, user.password))) {
        return res.status(401).json({ message: 'Invalid credentials or account not registered' });
      }
      const effectiveStreak = getEffectiveStreak(user.streak, user.lastProblemSolvedDate);
      const setFields = { lastActive: Date.now() };
      if (effectiveStreak !== user.streak) {
        user.streak = effectiveStreak;
        setFields.streak = effectiveStreak;
      }
      await syncUserFollowCounts(user);
      User.updateOne({ _id: user._id }, { $set: setFields }).catch(() => {});
    } else {
      user = findFallbackByEmail(cleanEmail);
      if (!user || !(await verifyFallbackPassword(user, password))) {
        return res.status(401).json({ message: 'Invalid credentials or account not registered' });
      }
    }

    res.json({
      token: generateToken(user._id),
      expiresIn: JWT_EXPIRY,
      user: formatUserResponse(user),
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// @route GET /api/auth/me
router.get('/me', authentication, async (req, res) => {
  const userObj = req.user.toObject ? req.user.toObject() : { ...req.user };
  await syncUserFollowCounts(userObj);
  res.json(formatUserResponse(userObj));
});

// @route GET /api/auth/verify
router.get('/verify', authentication, async (req, res) => {
  const userObj = req.user.toObject ? req.user.toObject() : { ...req.user };
  await syncUserFollowCounts(userObj);
  res.json({ valid: true, user: formatUserResponse(userObj) });
});

module.exports = router;
