const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const mongoose = require('mongoose');
const Note = require('../models/Note');
const User = require('../models/User');
const Notification = require('../models/Notification');
const { authentication, protect, teacherOnly } = require('../middleware/auth');
const { findFallbackById } = require('../utils/fallbackUsers');
const { toSafeAvatarRef } = require('../utils/userMedia');

function sanitizeNoteAuthor(note) {
  if (!note || typeof note !== 'object') return note;
  if (note.author && typeof note.author === 'object' && note.author._id) {
    const safePic = toSafeAvatarRef(note.author._id, note.author.profilePicture || note.author.avatar || '');
    note.author.profilePicture = safePic;
    note.author.avatar = safePic;
  }
  return note;
}

// Ensure uploads/notes directory exists
const uploadDir = path.join(__dirname, '..', 'uploads', 'notes');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Local JSON fallback store when MongoDB is unavailable
const fallbackNotesPath = path.join(__dirname, '..', 'data', 'notes.json');

function readFallbackNotes() {
  try {
    if (fs.existsSync(fallbackNotesPath)) {
      const data = JSON.parse(fs.readFileSync(fallbackNotesPath, 'utf8'));
      if (Array.isArray(data)) return data;
    }
  } catch (e) {}
  return [];
}

function writeFallbackNotes(notes) {
  try {
    const dir = path.dirname(fallbackNotesPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(fallbackNotesPath, JSON.stringify(notes, null, 2), 'utf8');
  } catch (e) {}
}

function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

function getNoteBucket() {
  if (!isDbConnected() || !mongoose.connection.db) return null;
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'noteFiles' });
}

function uploadDiskFileToGridFS(filePath, filename, contentType = 'application/pdf') {
  return new Promise((resolve, reject) => {
    const bucket = getNoteBucket();
    if (!bucket || !filePath || !fs.existsSync(filePath)) {
      return resolve(null);
    }
    const uploadStream = bucket.openUploadStream(filename, { contentType });
    fs.createReadStream(filePath)
      .on('error', reject)
      .pipe(uploadStream)
      .on('error', reject)
      .on('finish', () => resolve(uploadStream.id));
  });
}

// Multer storage configuration for PDF files
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname) || '.pdf';
    cb(null, 'note-' + uniqueSuffix + ext);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB max
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf' || file.originalname.toLowerCase().endsWith('.pdf')) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files are allowed!'), false);
    }
  },
});

// GET all notes with role-based filtering:
// - Teachers can view all notes
// - Regular students can view all verified notes + their own uploaded pending/rejected notes
router.get('/', authentication, async (req, res) => {
  try {
    const { course, verified, search, page: rawPage = 1, limit: rawLimit = 30 } = req.query;
    const page = Math.max(1, Number(rawPage) || 1);
    const limit = Math.min(100, Math.max(1, Number(rawLimit) || 30));
    const user = req.user;
    const isTeacher = user && user.role === 'teacher';

    if (!isDbConnected()) {
      let notes = readFallbackNotes();
      if (course && course !== 'all') {
        notes = notes.filter((n) => n.course === course);
      }
      if (search) {
        const q = String(search).toLowerCase();
        notes = notes.filter(
          (n) =>
            (n.title || '').toLowerCase().includes(q) ||
            (n.subject || '').toLowerCase().includes(q) ||
            (n.professor || '').toLowerCase().includes(q)
        );
      }
      if (!isTeacher) {
        const uid = String(user?._id || '');
        notes = notes.filter((n) => n.verified || String(n.author?._id || n.author || '') === uid);
      } else {
        if (verified === 'true') notes = notes.filter((n) => n.verified);
        if (verified === 'false') notes = notes.filter((n) => !n.verified);
      }
      return res.json({ notes, total: notes.length, pages: 1 });
    }

    const query = {};
    if (course && course !== 'all') query.course = course;
    if (search) query.title = { $regex: search, $options: 'i' };

    if (!isTeacher) {
      if (user) {
        query.$or = [{ verified: true }, { author: user._id }];
      } else {
        query.verified = true;
      }
    } else {
      if (verified === 'true') {
        query.verified = true;
      } else if (verified === 'false') {
        query.verified = false;
        query.assignedTeacher = user._id;
      } else {
        query.$or = [{ verified: true }, { author: user._id }, { assignedTeacher: user._id }];
      }
    }

    const [notes, total] = await Promise.all([
      Note.find(query)
        .select('-annotatedPreview')
        .populate('author', 'name username university role email profilePicture avatar')
        .populate('assignedTeacher', 'name username department university')
        .sort({ createdAt: -1 })
        .limit(limit)
        .skip((page - 1) * limit)
        .lean(),
      Note.countDocuments(query),
    ]);
    const pages = Math.ceil(total / limit);
    res.json({
      notes: notes.map(sanitizeNoteAuthor),
      total,
      page,
      pages,
      hasMore: page < pages,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET audit queue for the logged-in teacher ONLY (only pending/rejected notes assigned to this teacher)
router.get('/audit-queue', protect, teacherOnly, async (req, res) => {
  try {
    const teacherId = String(req.user._id);
    if (!isDbConnected()) {
      const all = readFallbackNotes();
      const pendingNotes = all.filter(
        (n) => !n.verified && String(n.assignedTeacher?._id || n.assignedTeacher || '') === teacherId
      );
      const verifiedCount = all.filter((n) => n.verified).length;
      return res.json({ pendingNotes, verifiedCount });
    }

    const [pendingNotes, verifiedCount] = await Promise.all([
      Note.find({ verified: false, assignedTeacher: req.user._id })
        .select('-annotatedPreview')
        .populate('author', 'name username university role email profilePicture avatar')
        .sort({ createdAt: -1 })
        .lean(),
      Note.countDocuments({ verified: true }),
    ]);

    res.json({ pendingNotes: pendingNotes.map(sanitizeNoteAuthor), verifiedCount });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST new note (defaults to verified: false for students; sent to teacher for verification)
router.post('/', protect, upload.single('file'), async (req, res) => {
  try {
    const {
      title,
      description,
      course,
      subject,
      university,
      professor,
      assignedTeacher,
      tags,
      pages,
      fileUrl: customUrl,
      fileName: customName,
      fileSize: customSize,
    } = req.body;

    if (!req.file && !customUrl) {
      return res.status(400).json({ message: 'Please attach a valid PDF file.' });
    }

    let fileUrl = customUrl || '';
    let fileName = customName || '';
    let fileSize = customSize || '';

    if (req.file) {
      fileUrl = `/uploads/notes/${req.file.filename}`;
      fileName = req.file.originalname;
      const sizeMb = (req.file.size / (1024 * 1024)).toFixed(2);
      fileSize = `${sizeMb} MB`;
    }

    const parsedTags = Array.isArray(tags)
      ? tags
      : typeof tags === 'string'
      ? tags.split(',').map((t) => t.trim()).filter(Boolean)
      : [];

    const isTeacher = req.user.role === 'teacher';

    if (!isDbConnected()) {
      const notes = readFallbackNotes();
      const newNote = {
        _id: 'note-' + Date.now(),
        title: title || 'Untitled Study Guide',
        description: description || '',
        course: course || 'General',
        subject: subject || '',
        university: university || req.user.university || 'University',
        professor: professor || '',
        assignedTeacher: !isTeacher && assignedTeacher ? String(assignedTeacher) : null,
        author: {
          _id: req.user._id,
          name: req.user.name,
          university: req.user.university,
          role: req.user.role,
          email: req.user.email,
        },
        fileUrl,
        fileName,
        fileSize,
        downloads: 0,
        rating: 5.0,
        ratingCount: 1,
        tags: parsedTags,
        pages: Number(pages) || 1,
        verified: isTeacher,
        xpAwarded: false,
        status: isTeacher ? 'approved' : 'pending',
        reviewFeedback: '',
        annotations: [],
        createdAt: new Date().toISOString(),
      };
      notes.unshift(newNote);
      writeFallbackNotes(notes);
      const fbAuthor = findFallbackById(req.user._id);
      if (fbAuthor) {
        fbAuthor.notesUploaded = (fbAuthor.notesUploaded || 0) + 1;
        fbAuthor.vaultCount = (fbAuthor.vaultCount || 0) + 1;
      }
      return res.status(201).json(newNote);
    }

    let targetTeacher = null;
    if (!isTeacher) {
      if (assignedTeacher && mongoose.Types.ObjectId.isValid(assignedTeacher)) {
        targetTeacher = await User.findOne({ _id: assignedTeacher, role: 'teacher' })
          .select('_id name username')
          .lean();
      } else if (professor && String(professor).trim()) {
        const escaped = String(professor).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        targetTeacher = await User.findOne({
          role: 'teacher',
          $or: [{ name: new RegExp(`^${escaped}$`, 'i') }, { username: new RegExp(`^${escaped}$`, 'i') }],
        })
          .select('_id name username')
          .lean();
      }

      if (!targetTeacher) {
        return res.status(400).json({
          message: 'Please select a registered Course Professor from the list so your note reaches that teacher.',
        });
      }
    }

    let fileGridFsId = null;
    if (req.file && isDbConnected()) {
      fileGridFsId = await uploadDiskFileToGridFS(
        req.file.path,
        req.file.filename,
        req.file.mimetype || 'application/pdf'
      ).catch(() => null);
    }

    const note = await Note.create({
      title: title || 'Untitled Study Guide',
      description: description || '',
      course: course || 'General',
      subject: subject || '',
      university: university || req.user.university || 'University',
      professor: targetTeacher ? targetTeacher.name : (professor || req.user.name || ''),
      assignedTeacher: targetTeacher ? targetTeacher._id : null,
      author: req.user._id,
      fileUrl,
      fileName,
      fileSize,
      fileGridFsId,
      tags: parsedTags,
      pages: Number(pages) || 1,
      verified: isTeacher,
      xpAwarded: false,
      status: isTeacher ? 'approved' : 'pending',
    });

    await Promise.all([
      User.findByIdAndUpdate(req.user._id, {
        $inc: { notesUploaded: 1, vaultCount: 1 },
      }),
      note.populate('author', 'name username university role email profilePicture avatar'),
    ]);

    const noteObj = note.toObject();
    const io = req.app.get('io');
    const emitUser =
      io &&
      (typeof io.emitToUser === 'function' ? io.emitToUser : (uid, ev, d) => io.to(`user:${uid}`).emit(ev, d));
    const emitAll =
      io &&
      (typeof io.emitBroadcast === 'function' ? io.emitBroadcast : (ev, d) => io.emit(ev, d));

    // Notify ONLY the selected teacher when a student submits notes for verification
    if (!isTeacher && targetTeacher) {
      const targetTeacherId = String(targetTeacher._id);
      const notifId = new mongoose.Types.ObjectId();
      const notifData = {
        _id: notifId,
        user: targetTeacher._id,
        sender: req.user._id,
        senderName: req.user.name,
        senderUsername: req.user.username || '',
        senderAvatar: toSafeAvatarRef(req.user._id, req.user.profilePicture || req.user.avatar || ''),
        title: 'New Student Note Awaiting Audit 📄',
        message: `${req.user.name} submitted "${note.title}" (${note.course}) to you for verification.`,
        type: 'note',
        read: false,
        link: '/notes-verification',
        createdAt: new Date(),
      };

      if (emitUser) {
        emitUser(targetTeacherId, 'notification:new', {
          ...notifData,
          sender: {
            _id: req.user._id,
            name: req.user.name,
            username: req.user.username,
            profilePicture: req.user.profilePicture || req.user.avatar || '',
            avatar: req.user.profilePicture || req.user.avatar || '',
            role: req.user.role,
          },
        });
        emitUser(targetTeacherId, 'note:audit_updated', { action: 'created', note: noteObj });
      }

      Notification.create(notifData).catch(() => {});
    } else if (isTeacher && emitAll) {
      emitAll('note:published', { action: 'created', note: noteObj });
    }

    res.status(201).json(noteObj);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PUT update note (teacher editing or student resubmitting with optional new PDF)
router.put('/:id', protect, upload.single('file'), async (req, res) => {
  try {
    const { title, description, course, subject, professor, assignedTeacher, pages, tags, resubmit } = req.body;
    const isTeacher = req.user.role === 'teacher';

    if (!isDbConnected()) {
      const notes = readFallbackNotes();
      const idx = notes.findIndex((n) => String(n._id) === String(req.params.id));
      if (idx === -1) return res.status(404).json({ message: 'Note not found' });
      const note = notes[idx];
      const isAuthor = String(note.author?._id || note.author || '') === String(req.user._id);
      if (!isAuthor && !isTeacher) {
        return res.status(403).json({ message: 'Not authorized to edit this note' });
      }
      if (title) note.title = title;
      if (description !== undefined) note.description = description;
      if (course) note.course = course;
      if (subject !== undefined) note.subject = subject;
      if (professor !== undefined) note.professor = professor;
      if (pages) note.pages = Number(pages);
      if (tags !== undefined) {
        note.tags = Array.isArray(tags)
          ? tags
          : String(tags).split(',').map((t) => t.trim()).filter(Boolean);
      }
      if (req.file) {
        note.fileUrl = `/uploads/notes/${req.file.filename}`;
        note.fileName = req.file.originalname;
        note.fileSize = `${(req.file.size / (1024 * 1024)).toFixed(2)} MB`;
      }
      if (resubmit === 'true' || resubmit === true || (!isTeacher && note.status === 'rejected')) {
        note.status = 'pending';
        note.verified = false;
        note.reviewFeedback = '';
      }
      notes[idx] = note;
      writeFallbackNotes(notes);
      return res.json(note);
    }

    const note = await Note.findById(req.params.id);
    if (!note) return res.status(404).json({ message: 'Note not found' });

    const isAuthor = note.author && note.author.toString() === req.user._id.toString();
    if (!isAuthor && !isTeacher) {
      return res.status(403).json({ message: 'Not authorized to edit this note' });
    }

    if (title) note.title = title;
    if (description !== undefined) note.description = description;
    if (course) note.course = course;
    if (subject !== undefined) note.subject = subject;
    if (assignedTeacher && mongoose.Types.ObjectId.isValid(assignedTeacher)) {
      const teacherDoc = await User.findOne({ _id: assignedTeacher, role: 'teacher' }).select('_id name').lean();
      if (teacherDoc) {
        note.assignedTeacher = teacherDoc._id;
        note.professor = teacherDoc.name;
      }
    } else if (professor !== undefined) {
      note.professor = professor;
    }
    if (pages) note.pages = Number(pages);
    if (tags !== undefined) {
      note.tags = Array.isArray(tags)
        ? tags
        : String(tags).split(',').map((t) => t.trim()).filter(Boolean);
    }

    if (req.file) {
      note.fileUrl = `/uploads/notes/${req.file.filename}`;
      note.fileName = req.file.originalname;
      note.fileSize = `${(req.file.size / (1024 * 1024)).toFixed(2)} MB`;
      const prevGridFsId = note.fileGridFsId;
      const newGridFsId = await uploadDiskFileToGridFS(
        req.file.path,
        req.file.filename,
        req.file.mimetype || 'application/pdf'
      ).catch(() => null);
      if (newGridFsId) {
        note.fileGridFsId = newGridFsId;
        if (prevGridFsId) {
          getNoteBucket()?.delete(prevGridFsId).catch(() => {});
        }
      }
    }

    const isResubmitting =
      resubmit === 'true' || resubmit === true || (!isTeacher && note.status === 'rejected');
    if (isResubmitting) {
      note.status = 'pending';
      note.verified = false;
      note.reviewFeedback = '';
    }

    await note.save();
    await note.populate('author', 'name username university role email profilePicture avatar');
    const noteObj = note.toObject();

    const io = req.app.get('io');
    const emitUser =
      io &&
      (typeof io.emitToUser === 'function' ? io.emitToUser : (uid, ev, d) => io.to(`user:${uid}`).emit(ev, d));

    if (!isTeacher && note.assignedTeacher && emitUser) {
      const teacherIdStr = String(note.assignedTeacher);
      emitUser(teacherIdStr, 'note:audit_updated', { action: 'updated', note: noteObj });
      if (isResubmitting) {
        const notifId = new mongoose.Types.ObjectId();
        const notifData = {
          _id: notifId,
          user: note.assignedTeacher,
          sender: req.user._id,
          senderName: req.user.name,
          senderUsername: req.user.username || '',
          senderAvatar: toSafeAvatarRef(req.user._id, req.user.profilePicture || req.user.avatar || ''),
          title: 'Revised Student Note Resubmitted 📄',
          message: `${req.user.name} resubmitted "${note.title}" (${note.course}) for your verification.`,
          type: 'note',
          read: false,
          link: '/notes-verification',
          createdAt: new Date(),
        };
        emitUser(teacherIdStr, 'notification:new', {
          ...notifData,
          sender: {
            _id: req.user._id,
            name: req.user.name,
            username: req.user.username,
            profilePicture: req.user.profilePicture || req.user.avatar || '',
            avatar: req.user.profilePicture || req.user.avatar || '',
            role: req.user.role,
          },
        });
        Notification.create(notifData).catch(() => {});
      }
    }

    res.json(noteObj);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST verify note (Accept - Teachers only, awards +10 XP to note author once)
router.post('/:id/verify', protect, teacherOnly, async (req, res) => {
  try {
    if (!isDbConnected()) {
      const notes = readFallbackNotes();
      const idx = notes.findIndex((n) => String(n._id) === String(req.params.id));
      if (idx === -1) return res.status(404).json({ message: 'Note not found' });
      const prevNote = notes[idx];
      const shouldAwardXp = !prevNote.verified && !prevNote.xpAwarded;
      notes[idx] = {
        ...prevNote,
        verified: true,
        status: 'approved',
        verifiedBy: req.user._id,
        reviewFeedback: '',
        xpAwarded: Boolean(prevNote.xpAwarded || shouldAwardXp),
      };
      writeFallbackNotes(notes);

      if (shouldAwardXp) {
        const authorId = prevNote.author?._id || prevNote.author;
        const fbAuthor = authorId ? findFallbackById(authorId) : null;
        if (fbAuthor) {
          fbAuthor.xp = (fbAuthor.xp || 0) + 10;
        }
      }

      return res.json({
        ...notes[idx],
        xpRewarded: shouldAwardXp ? 10 : 0,
      });
    }

    const existingNote = await Note.findById(req.params.id);
    if (!existingNote) return res.status(404).json({ message: 'Note not found' });
    if (existingNote.assignedTeacher && String(existingNote.assignedTeacher) !== String(req.user._id)) {
      return res.status(403).json({ message: 'Only the assigned professor can verify this note.' });
    }

    const shouldAwardXp = !existingNote.verified && !existingNote.xpAwarded && Boolean(existingNote.author);

    const note = await Note.findByIdAndUpdate(
      req.params.id,
      {
        verified: true,
        status: 'approved',
        verifiedBy: req.user._id,
        reviewFeedback: '',
        xpAwarded: Boolean(existingNote.xpAwarded || shouldAwardXp),
      },
      { new: true }
    )
      .select('-annotatedPreview')
      .populate('author', 'name email university role');

    if (shouldAwardXp) {
      User.findByIdAndUpdate(existingNote.author, { $inc: { xp: 10 } }).catch(() => {});
    }

    const noteObj = note.toObject();
    const io = req.app.get('io');
    const emitUser =
      io &&
      (typeof io.emitToUser === 'function' ? io.emitToUser : (uid, ev, d) => io.to(`user:${uid}`).emit(ev, d));
    const emitAll =
      io &&
      (typeof io.emitBroadcast === 'function' ? io.emitBroadcast : (ev, d) => io.emit(ev, d));

    if (note.author) {
      const notifId = new mongoose.Types.ObjectId();
      const notifData = {
        _id: notifId,
        user: note.author._id,
        sender: req.user._id,
        senderName: req.user.name,
        senderUsername: req.user.username || '',
        senderAvatar: toSafeAvatarRef(req.user._id, req.user.profilePicture || req.user.avatar || ''),
        title: 'Note Verified by Faculty! 🎓',
        message: `Your study guide "${note.title}" has been verified by ${req.user.name} and published to the campus vault${shouldAwardXp ? ' (+10 XP awarded!)' : ''}.`,
        type: 'note',
        read: false,
        link: '/notes',
        createdAt: new Date(),
      };
      if (emitUser) {
        emitUser(String(note.author._id), 'notification:new', notifData);
        emitUser(String(note.author._id), 'note:audit_updated', { action: 'verified', note: noteObj });
      }
      Notification.create(notifData).catch(() => {});
    }

    if (emitUser && existingNote.assignedTeacher) {
      emitUser(String(existingNote.assignedTeacher), 'note:audit_updated', { action: 'verified', note: noteObj });
    }
    if (emitAll) {
      emitAll('note:published', { action: 'verified', note: noteObj });
    }

    res.json({
      ...noteObj,
      xpRewarded: shouldAwardXp ? 10 : 0,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST reject / request revision with markup (Teachers only)
router.post('/:id/reject', protect, teacherOnly, async (req, res) => {
  try {
    const {
      reason = 'Please review annotated mistakes and resubmit.',
      annotations = [],
      annotatedPreview = '',
    } = req.body;

    if (!isDbConnected()) {
      const notes = readFallbackNotes();
      const idx = notes.findIndex((n) => String(n._id) === String(req.params.id));
      if (idx === -1) return res.status(404).json({ message: 'Note not found' });
      notes[idx] = {
        ...notes[idx],
        verified: false,
        status: 'rejected',
        reviewFeedback: reason,
        annotations: Array.isArray(annotations) ? annotations : [],
        annotatedPreview: annotatedPreview || '',
      };
      writeFallbackNotes(notes);
      return res.json(notes[idx]);
    }

    const existing = await Note.findById(req.params.id).select('assignedTeacher');
    if (!existing) return res.status(404).json({ message: 'Note not found' });
    if (existing.assignedTeacher && String(existing.assignedTeacher) !== String(req.user._id)) {
      return res.status(403).json({ message: 'Only the assigned professor can review this note.' });
    }

    const note = await Note.findByIdAndUpdate(
      req.params.id,
      {
        verified: false,
        status: 'rejected',
        reviewFeedback: reason,
        annotations: Array.isArray(annotations) ? annotations : [],
        annotatedPreview: annotatedPreview || '',
      },
      { new: true }
    )
      .select('-annotatedPreview')
      .populate('author', 'name email university role');

    if (!note) return res.status(404).json({ message: 'Note not found' });
    const noteObj = note.toObject();

    const io = req.app.get('io');
    const emitUser =
      io &&
      (typeof io.emitToUser === 'function' ? io.emitToUser : (uid, ev, d) => io.to(`user:${uid}`).emit(ev, d));

    if (note.author) {
      const notifId = new mongoose.Types.ObjectId();
      const notifData = {
        _id: notifId,
        user: note.author._id,
        sender: req.user._id,
        senderName: req.user.name,
        senderUsername: req.user.username || '',
        senderAvatar: toSafeAvatarRef(req.user._id, req.user.profilePicture || req.user.avatar || ''),
        title: 'Faculty PDF Markup & Revision Requested ✏️',
        message: `Faculty feedback on "${note.title}": "${reason}". Direct PDF annotations with circles & notes have been attached. Please review and resubmit.`,
        type: 'note',
        read: false,
        link: '/notes',
        createdAt: new Date(),
      };
      if (emitUser) {
        emitUser(String(note.author._id), 'notification:new', notifData);
        emitUser(String(note.author._id), 'note:audit_updated', { action: 'rejected', note: noteObj });
      }
      Notification.create(notifData).catch(() => {});
    }

    if (emitUser && existing.assignedTeacher) {
      emitUser(String(existing.assignedTeacher), 'note:audit_updated', { action: 'rejected', note: noteObj });
    }

    res.json(noteObj);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// DELETE note by ID
router.delete('/:id', protect, async (req, res) => {
  try {
    if (!isDbConnected()) {
      const notes = readFallbackNotes();
      const note = notes.find((n) => String(n._id) === String(req.params.id));
      if (!note) return res.status(404).json({ message: 'Note not found' });
      const isAuthor = String(note.author?._id || note.author || '') === String(req.user._id);
      const isTeacher = req.user.role === 'teacher';
      if (!isAuthor && !isTeacher) {
        return res.status(403).json({ message: 'Not authorized to delete this note' });
      }
      if (note.fileUrl && note.fileUrl.startsWith('/uploads/notes/')) {
        const diskPath = path.join(__dirname, '..', note.fileUrl);
        if (fs.existsSync(diskPath)) {
          try { fs.unlinkSync(diskPath); } catch (e) {}
        }
      }
      writeFallbackNotes(notes.filter((n) => String(n._id) !== String(req.params.id)));
      return res.json({ success: true, message: 'Note deleted successfully', id: req.params.id });
    }

    const note = await Note.findById(req.params.id);
    if (!note) {
      return res.status(404).json({ message: 'Note not found' });
    }

    const isAuthor = note.author && note.author.toString() === req.user._id.toString();
    const isTeacher = req.user.role === 'teacher';
    if (!isAuthor && !isTeacher) {
      return res.status(403).json({ message: 'Not authorized to delete this note' });
    }

    if (note.fileUrl && note.fileUrl.startsWith('/uploads/notes/')) {
      const diskPath = path.join(__dirname, '..', note.fileUrl);
      if (fs.existsSync(diskPath)) {
        try {
          fs.unlinkSync(diskPath);
        } catch (e) {}
      }
    }

    if (note.fileGridFsId) {
      getNoteBucket()?.delete(note.fileGridFsId).catch(() => {});
    }

    await Note.findByIdAndDelete(req.params.id);

    if (note.author) {
      await User.findByIdAndUpdate(note.author, {
        $inc: { notesUploaded: -1, vaultCount: -1 },
      });
    }

    const io = req.app.get('io');
    if (io) {
      const emitAll =
        typeof io.emitBroadcast === 'function' ? io.emitBroadcast : (ev, d) => io.emit(ev, d);
      emitAll('note:deleted', { id: String(req.params.id) });
    }

    res.json({ success: true, message: 'Note deleted successfully', id: req.params.id });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Increment download counter
router.post('/:id/download', authentication, async (req, res) => {
  try {
    if (!isDbConnected()) {
      const notes = readFallbackNotes();
      const idx = notes.findIndex((n) => String(n._id) === String(req.params.id));
      if (idx === -1) return res.status(404).json({ message: 'Note not found' });
      notes[idx].downloads = (notes[idx].downloads || 0) + 1;
      writeFallbackNotes(notes);
      return res.json({ downloads: notes[idx].downloads, fileUrl: notes[idx].fileUrl });
    }

    const note = await Note.findByIdAndUpdate(
      req.params.id,
      { $inc: { downloads: 1 } },
      { new: true }
    ).select('downloads fileUrl');
    if (!note) return res.status(404).json({ message: 'Note not found' });

    const io = req.app.get('io');
    if (io) {
      const emitAll =
        typeof io.emitBroadcast === 'function' ? io.emitBroadcast : (ev, d) => io.emit(ev, d);
      emitAll('note:downloaded', { noteId: String(note._id), downloads: note.downloads });
    }

    res.json({ downloads: note.downloads, fileUrl: note.fileUrl });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Serve the exact uploaded PDF file (local disk cache first, then MongoDB GridFS across laptops)
router.get('/:id/file', async (req, res) => {
  try {
    let note = null;
    if (!isDbConnected()) {
      note = readFallbackNotes().find((n) => String(n._id) === String(req.params.id));
    } else if (mongoose.Types.ObjectId.isValid(req.params.id)) {
      note = await Note.findById(req.params.id).select('fileUrl fileName fileGridFsId').lean();
    }

    if (!note || (!note.fileGridFsId && (!note.fileUrl || !note.fileUrl.startsWith('/uploads/notes/')))) {
      return res.status(404).json({ message: 'Uploaded PDF file not found' });
    }

    const safeFile = note.fileUrl ? path.basename(note.fileUrl) : `note-${req.params.id}.pdf`;
    const diskPath = path.join(uploadDir, safeFile);
    const downloadName = (note.fileName || safeFile).replace(/"/g, '');
    const isDownload = req.query.download === '1' || req.query.download === 'true';

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${isDownload ? 'attachment' : 'inline'}; filename="${downloadName}"`
    );
    res.setHeader('Cache-Control', 'public, max-age=3600');

    if (fs.existsSync(diskPath)) {
      return res.sendFile(diskPath);
    }

    const bucket = getNoteBucket();
    if (!bucket) {
      return res.status(404).json({ message: 'PDF file is missing on server disk' });
    }

    let gridId = note.fileGridFsId || null;
    if (!gridId && safeFile) {
      const files = await mongoose.connection.db
        .collection('noteFiles.files')
        .findOne({ filename: safeFile }, { projection: { _id: 1 } });
      if (files?._id) gridId = files._id;
    }

    if (!gridId) {
      return res.status(404).json({ message: 'PDF file not found in database storage' });
    }

    const downloadStream = bucket.openDownloadStream(new mongoose.Types.ObjectId(gridId));
    const cacheTempPath = `${diskPath}.tmp-${Date.now()}`;
    const cacheWriter = fs.createWriteStream(cacheTempPath);
    cacheWriter.on('error', () => {});

    downloadStream.on('data', (chunk) => {
      cacheWriter.write(chunk);
    });
    downloadStream.on('end', () => {
      cacheWriter.end(() => {
        fs.rename(cacheTempPath, diskPath, () => {});
      });
    });
    downloadStream.on('error', () => {
      cacheWriter.destroy();
      fs.unlink(cacheTempPath, () => {});
      if (!res.headersSent) {
        res.status(404).json({ message: 'Unable to stream PDF from database' });
      } else {
        res.end();
      }
    });

    downloadStream.pipe(res);
  } catch (err) {
    if (!res.headersSent) {
      res.status(500).json({ message: err.message });
    }
  }
});

// GET single note
router.get('/:id', authentication, async (req, res) => {
  try {
    if (!isDbConnected()) {
      const note = readFallbackNotes().find((n) => String(n._id) === String(req.params.id));
      if (!note) return res.status(404).json({ message: 'Note not found' });
      return res.json(note);
    }

    const query = Note.findById(req.params.id);
    if (req.query.includePreview !== '1') {
      query.select('-annotatedPreview');
    }
    const note = await query
      .populate('author', 'name username university role profilePicture avatar')
      .lean();
    if (!note) return res.status(404).json({ message: 'Note not found' });
    res.json(sanitizeNoteAuthor(note));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
