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
    const { course, verified, search, page = 1, limit = 100 } = req.query;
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
      if (verified === 'true') query.verified = true;
      if (verified === 'false') query.verified = false;
    }

    const notes = await Note.find(query)
      .populate('author', 'name username university role email profilePicture avatar')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);
    const total = await Note.countDocuments(query);
    res.json({ notes, total, pages: Math.ceil(total / limit) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET audit queue for teachers (pending/non-verified notes)
router.get('/audit-queue', protect, teacherOnly, async (req, res) => {
  try {
    if (!isDbConnected()) {
      const notes = readFallbackNotes().filter((n) => !n.verified || n.status === 'pending');
      return res.json(notes);
    }

    const notes = await Note.find({ verified: false })
      .populate('author', 'name university email')
      .sort({ createdAt: -1 });
    res.json(notes);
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

    const note = await Note.create({
      title: title || 'Untitled Study Guide',
      description: description || '',
      course: course || 'General',
      subject: subject || '',
      university: university || req.user.university || 'University',
      professor: professor || '',
      author: req.user._id,
      fileUrl,
      fileName,
      fileSize,
      tags: parsedTags,
      pages: Number(pages) || 1,
      verified: isTeacher,
      xpAwarded: false,
      status: isTeacher ? 'approved' : 'pending',
    });

    await User.findByIdAndUpdate(req.user._id, {
      $inc: { notesUploaded: 1, vaultCount: 1 },
    });

    // Notify teachers when a student submits notes for verification
    if (!isTeacher) {
      const teachers = await User.find({ role: 'teacher' }).select('_id').limit(20);
      const io = req.app.get('io');
      const emitUser = io && (typeof io.emitToUser === 'function' ? io.emitToUser : (uid, ev, d) => io.to(`user:${uid}`).emit(ev, d));
      await Promise.all(
        teachers.map(async (t) => {
          const notifDoc = await Notification.create({
            user: t._id,
            title: 'New Student Note Awaiting Audit 📄',
            message: `${req.user.name} submitted "${note.title}" (${note.course}) for verification.`,
            type: 'note',
            link: '/notes-verification',
          }).catch(() => null);
          if (notifDoc && emitUser) {
            emitUser(String(t._id), 'notification:new', notifDoc.toObject());
          }
        })
      );
    }

    await note.populate('author', 'name username university role email profilePicture avatar');
    res.status(201).json(note);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PUT update note (teacher editing or student resubmitting with optional new PDF)
router.put('/:id', protect, upload.single('file'), async (req, res) => {
  try {
    const { title, description, course, subject, professor, pages, tags, resubmit } = req.body;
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

    await note.save();
    await note.populate('author', 'name username university role email profilePicture avatar');
    res.json(note);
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
    ).populate('author', 'name email university role');

    if (shouldAwardXp) {
      await User.findByIdAndUpdate(existingNote.author, {
        $inc: { xp: 10 },
      });
    }

    if (note.author) {
      const notifDoc = await Notification.create({
        user: note.author._id,
        title: 'Note Verified by Faculty! 🎓',
        message: `Your study guide "${note.title}" has been verified by ${req.user.name} and published to the campus vault${shouldAwardXp ? ' (+10 XP awarded!)' : ''}.`,
        type: 'note',
        link: '/notes',
      }).catch(() => null);
      const io = req.app.get('io');
      if (notifDoc && io) {
        const emitUser = typeof io.emitToUser === 'function' ? io.emitToUser : (uid, ev, d) => io.to(`user:${uid}`).emit(ev, d);
        emitUser(String(note.author._id), 'notification:new', notifDoc.toObject());
      }
    }

    res.json({
      ...note.toObject(),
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
    ).populate('author', 'name email university role');

    if (!note) return res.status(404).json({ message: 'Note not found' });

    if (note.author) {
      const notifDoc = await Notification.create({
        user: note.author._id,
        title: 'Faculty PDF Markup & Revision Requested ✏️',
        message: `Faculty feedback on "${note.title}": "${reason}". Direct PDF annotations with circles & notes have been attached. Please review and resubmit.`,
        type: 'note',
        link: '/notes',
      }).catch(() => null);
      const io = req.app.get('io');
      if (notifDoc && io) {
        const emitUser = typeof io.emitToUser === 'function' ? io.emitToUser : (uid, ev, d) => io.to(`user:${uid}`).emit(ev, d);
        emitUser(String(note.author._id), 'notification:new', notifDoc.toObject());
      }
    }

    res.json(note);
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

    await Note.findByIdAndDelete(req.params.id);

    if (note.author) {
      await User.findByIdAndUpdate(note.author, {
        $inc: { notesUploaded: -1, vaultCount: -1 },
      });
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
    );
    if (!note) return res.status(404).json({ message: 'Note not found' });
    res.json({ downloads: note.downloads, fileUrl: note.fileUrl });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Serve the exact uploaded PDF file (inline view or download attachment)
router.get('/:id/file', async (req, res) => {
  try {
    let note = null;
    if (!isDbConnected()) {
      note = readFallbackNotes().find((n) => String(n._id) === String(req.params.id));
    } else if (mongoose.Types.ObjectId.isValid(req.params.id)) {
      note = await Note.findById(req.params.id);
    }

    if (!note || !note.fileUrl || !note.fileUrl.startsWith('/uploads/notes/')) {
      return res.status(404).json({ message: 'Uploaded PDF file not found' });
    }

    const safeFile = path.basename(note.fileUrl);
    const diskPath = path.join(uploadDir, safeFile);
    if (!fs.existsSync(diskPath)) {
      return res.status(404).json({ message: 'PDF file is missing on server disk' });
    }

    const downloadName = (note.fileName || safeFile).replace(/"/g, '');
    const isDownload = req.query.download === '1' || req.query.download === 'true';

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${isDownload ? 'attachment' : 'inline'}; filename="${downloadName}"`
    );
    res.sendFile(diskPath);
  } catch (err) {
    res.status(500).json({ message: err.message });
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

    const note = await Note.findById(req.params.id).populate('author', 'name username university role profilePicture avatar');
    if (!note) return res.status(404).json({ message: 'Note not found' });
    res.json(note);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
