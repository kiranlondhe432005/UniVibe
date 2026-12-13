const path = require('node:path');
const dns = require('node:dns');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const User = require('../models/User');
const Notification = require('../models/Notification');
const { storeUserMediaIfDataUri, toSafeAvatarRef } = require('./userMedia');

dns.setServers(['8.8.8.8', '8.8.4.4']);
dotenv.config({ path: path.join(__dirname, '..', '.env') });

async function migrateExistingMedia() {
  const users = await User.find({}).select('_id email profilePicture avatar coverImage').lean();
  let migratedUsers = 0;

  for (const u of users) {
    const updates = {};
    const rawAvatar = u.profilePicture || u.avatar || '';
    if (typeof rawAvatar === 'string' && rawAvatar.startsWith('data:image/')) {
      const url = await storeUserMediaIfDataUri(u._id, 'avatar', rawAvatar);
      updates.profilePicture = url;
      updates.avatar = url;
    }
    if (typeof u.coverImage === 'string' && u.coverImage.startsWith('data:image/')) {
      updates.coverImage = await storeUserMediaIfDataUri(u._id, 'cover', u.coverImage);
    }
    if (Object.keys(updates).length > 0) {
      await User.updateOne({ _id: u._id }, { $set: updates });
      migratedUsers += 1;
      console.log(`Migrated user media for ${u.email}:`, updates);
    }
  }

  const notifs = await Notification.find({
    senderAvatar: { $regex: /^data:/ },
  })
    .select('_id sender senderAvatar')
    .lean();

  let migratedNotifs = 0;
  for (const n of notifs) {
    if (n.senderAvatar && n.senderAvatar.length > 4096) {
      const safeRef = toSafeAvatarRef(n.sender, n.senderAvatar);
      await Notification.updateOne({ _id: n._id }, { $set: { senderAvatar: safeRef } });
      migratedNotifs += 1;
    }
  }

  console.log(`Migration complete: ${migratedUsers} user(s), ${migratedNotifs} notification(s) cleaned.`);
}

if (require.main === module) {
  mongoose
    .connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 })
    .then(async () => {
      await migrateExistingMedia();
      await mongoose.disconnect();
    })
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}

module.exports = { migrateExistingMedia };
