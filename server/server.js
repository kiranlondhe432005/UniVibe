const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const dotenv = require('dotenv');
const { createServer } = require('http');
const { Server } = require('socket.io');
const path = require('path');
const fs = require('fs');
const setupSocketServer = require('./socket/socketHandler');
const dns = require("node:dns");

dns.setServers(["8.8.8.8", "8.8.4.4"]);

dotenv.config({ path: path.join(__dirname, '.env') });

const allowedOrigin = (origin, callback) => {
  if (!origin) return callback(null, true);
  const configured = process.env.CLIENT_URL;
  if (
    origin === configured ||
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin) ||
    /^https?:\/\/(192\.168\.|10\.|172\.(1[6-9]|2\d|3[0-1])\.)[\d.]+(:\d+)?$/i.test(origin)
  ) {
    return callback(null, true);
  }
  return callback(null, origin === configured);
};

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: allowedOrigin,
    credentials: true,
  },
});

// Ensure uploads folder exists
const uploadsDir = path.join(__dirname, 'uploads', 'notes');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Middleware
app.use(cors({ origin: allowedOrigin, credentials: true }));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Fallback: serve /uploads/notes/:filename from MongoDB GridFS when uploaded from another laptop
app.get('/uploads/notes/:filename', async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
      return res.status(404).json({ message: 'File not found' });
    }
    const safeFile = path.basename(req.params.filename);
    const fileDoc = await mongoose.connection.db
      .collection('noteFiles.files')
      .findOne({ filename: safeFile });
    if (!fileDoc?._id) {
      return res.status(404).json({ message: 'File not found' });
    }
    const bucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'noteFiles' });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${safeFile}"`);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    bucket
      .openDownloadStream(fileDoc._id)
      .on('error', () => {
        if (!res.headersSent) res.status(404).end();
      })
      .pipe(res);
  } catch {
    if (!res.headersSent) res.status(404).end();
  }
});

// Health check
app.get('/api/health', (req, res) => res.json({ status: 'UniVibe API running 🎓' }));

// MongoDB connect (non-blocking port bind so Vite proxy never gets ECONNREFUSED on startup/restart)
const PORT = process.env.PORT || 5000;
const dbReadyPromise = mongoose
  .connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/univibe', {
    maxPoolSize: 10,
    minPoolSize: 2,
    serverSelectionTimeoutMS: 8000,
    socketTimeoutMS: 45000,
  })
  .then(() => {
    console.log('✅ MongoDB connected');
  })
  .catch((err) => {
    console.error('❌ MongoDB connection error:', err.message);
    console.log('⚠️  Running server without DB (demo mode)...');
  });

// Ensure API routes wait for initial MongoDB connection attempt instead of returning premature demo-mode 401s
app.use('/api', async (req, res, next) => {
  if (req.path === '/health') return next();
  await dbReadyPromise;
  next();
});

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/notes', require('./routes/notes'));
app.use('/api/events', require('./routes/events'));
app.use('/api/feed', require('./routes/feed'));
app.use('/api/discussions', require('./routes/discussions'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/code', require('./routes/code'));
app.use('/api/chat', require('./routes/chat'));

// Socket.IO (authenticated chat, presence, follow notifications & WebRTC signaling)
setupSocketServer(io, app);

app.set('io', io);

httpServer.listen(PORT, () => console.log(`🚀 UniVibe server running on port ${PORT}`));

module.exports = { app, io };
