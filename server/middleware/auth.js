const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const { findFallbackById } = require('../utils/fallbackUsers');
const { toSafeAvatarRef } = require('../utils/userMedia');

/**
 * Authentication middleware using JWT (1-month / 30d validity).
 * Verifies the Bearer token and attaches the authenticated user to req.user.
 */
const authentication = async (req, res, next) => {
  try {
    let token;
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    }

    if (!token || token === 'demo-token' || token === 'null' || token === 'undefined') {
      return res.status(401).json({
        message: 'Authentication required. Please sign up or log in.',
        code: 'NO_TOKEN',
      });
    }

    const secret = process.env.JWT_SECRET || 'univibe_super_secret_jwt_key_2025';
    const decoded = jwt.verify(token, secret);

    let user = null;
    if (mongoose.connection.readyState === 1) {
      user = await User.findById(decoded.id).select('-password').lean();
      if (user) {
        user.profilePicture = toSafeAvatarRef(user._id, user.profilePicture || user.avatar || '');
        user.avatar = user.profilePicture;
        if (typeof user.coverImage === 'string' && user.coverImage.startsWith('data:') && user.coverImage.length > 4096) {
          user.coverImage = `/api/users/${user._id}/cover`;
        }
      }
    }
    if (!user) {
      const fbUser = findFallbackById(decoded.id);
      if (fbUser) {
        const { password, ...safeUser } = fbUser;
        user = safeUser;
      }
    }

    if (!user) {
      return res.status(401).json({
        message: 'User not found. Please sign up.',
        code: 'USER_NOT_FOUND',
      });
    }

    req.user = user;
    next();
  } catch (err) {
    const isExpired = err.name === 'TokenExpiredError';
    return res.status(401).json({
      message: isExpired
        ? 'Session token expired after 1 month. Please log in or sign up again.'
        : 'Not authorized, invalid token.',
      code: isExpired ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN',
    });
  }
};

const teacherOnly = (req, res, next) => {
  if (req.user && req.user.role === 'teacher') return next();
  res.status(403).json({ message: 'Teacher access required' });
};

module.exports = { authentication, protect: authentication, teacherOnly };
