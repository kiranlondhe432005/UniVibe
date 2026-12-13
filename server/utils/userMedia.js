const UserMedia = require('../models/UserMedia');

const DATA_URI_RE = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/;
const mediaCache = new Map();

function getCachedUserMedia(userId, kind) {
  return mediaCache.get(`${userId}:${kind}`) || null;
}

function setCachedUserMedia(userId, kind, entry) {
  const key = `${userId}:${kind}`;
  if (mediaCache.size > 200 && !mediaCache.has(key)) {
    const oldestKey = mediaCache.keys().next().value;
    if (oldestKey) mediaCache.delete(oldestKey);
  }
  mediaCache.set(key, entry);
}

/**
 * Decodes a base64 image data URI into { contentType, buffer }.
 * Returns null if input is not a valid base64 image data URI.
 */
function parseImageDataUri(dataUri) {
  if (typeof dataUri !== 'string') return null;
  const match = dataUri.match(DATA_URI_RE);
  if (!match) return null;
  const contentType = match[1] || 'image/jpeg';
  const buffer = Buffer.from(match[2], 'base64');
  if (!buffer || buffer.length === 0) return null;
  return { contentType, buffer };
}

/**
 * If value is a base64 image data URI, stores it in UserMedia and returns
 * a lightweight versioned URL (`/api/users/:id/avatar?v=...`).
 * Otherwise returns value as-is.
 */
async function storeUserMediaIfDataUri(userId, kind, value) {
  if (!value || typeof value !== 'string') return value;
  const parsed = parseImageDataUri(value);
  if (!parsed) return value;

  await UserMedia.findOneAndUpdate(
    { userId, kind },
    {
      $set: {
        userId,
        kind,
        contentType: parsed.contentType,
        data: parsed.buffer,
      },
    },
    { upsert: true, new: true }
  );

  setCachedUserMedia(String(userId), kind, {
    contentType: parsed.contentType,
    buffer: parsed.buffer,
  });

  return `/api/users/${userId}/${kind}?v=${Date.now()}`;
}

/**
 * Ensures we never embed a multi-KB/MB base64 data URI inside Notifications or socket payloads.
 */
function toSafeAvatarRef(userId, rawAvatar) {
  if (!rawAvatar || typeof rawAvatar !== 'string') return '';
  if (rawAvatar.startsWith('data:') && rawAvatar.length > 4096) {
    return userId ? `/api/users/${userId}/avatar` : '';
  }
  return rawAvatar;
}

module.exports = {
  parseImageDataUri,
  storeUserMediaIfDataUri,
  toSafeAvatarRef,
  getCachedUserMedia,
  setCachedUserMedia,
};
