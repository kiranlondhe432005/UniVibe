const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const Note = require('../models/Note');
const User = require('../models/User');
const Notification = require('../models/Notification');
const { authentication, protect, teacherOnly } = require('../middleware/auth');
const jwt = require('jsonwebtoken');

// Ensure uploads/notes directory exists
const uploadDir = path.join(__dirname, '..', 'uploads', 'notes');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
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

// Helper to check user from token optionally
const getOptionalUser = async (req) => {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      if (token && token !== 'demo-token') {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        return await User.findById(decoded.id);
      }
    }
  } catch (e) {}
  return null;
};

// GET all notes with role-based filtering:
// - Teachers can view all notes
// - Regular students can view all verified notes + their own uploaded pending/rejected notes
router.get('/', authentication, async (req, res) => {
  try {
    const { course, verified, search, page = 1, limit = 50 } = req.query;
    const user = req.user;
    const isTeacher = user && user.role === 'teacher';

    const query = {};
    if (course && course !== 'all') query.course = course;
    if (search) query.title = { $regex: search, $options: 'i' };

    if (!isTeacher) {
      if (user) {
        // Verified notes OR notes uploaded by this student
        query.$or = [{ verified: true }, { author: user._id }];
      } else {
        query.verified = true;
      }
    } else {
      if (verified === 'true') query.verified = true;
      if (verified === 'false') query.verified = false;
    }

    const notes = await Note.find(query)
      .populate('author', 'name university role email')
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
    const notes = await Note.find({ verified: false })
      .populate('author', 'name university email')
      .sort({ createdAt: -1 });
    res.json(notes);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST new note (defaults to verified: false for students)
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
      status: isTeacher ? 'approved' : 'pending',
    });

    // Increment author's uploaded notes count and award XP (+20 XP)
    await User.findByIdAndUpdate(req.user._id, {
      $inc: { notesUploaded: 1, xp: 20 },
    });

    await note.populate('author', 'name university role');
    res.status(201).json(note);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PUT update note (teacher editing or student resubmitting)
router.put('/:id', protect, upload.single('file'), async (req, res) => {
  try {
    const note = await Note.findById(req.params.id);
    if (!note) return res.status(404).json({ message: 'Note not found' });

    const isAuthor = note.author && note.author.toString() === req.user._id.toString();
    const isTeacher = req.user.role === 'teacher';
    if (!isAuthor && !isTeacher) {
      return res.status(403).json({ message: 'Not authorized to edit this note' });
    }

    const { title, description, course, subject, professor, pages, tags, resubmit } = req.body;

    if (title) note.title = title;
    if (description !== undefined) note.description = description;
    if (course) note.course = course;
    if (subject) note.subject = subject;
    if (professor !== undefined) note.professor = professor;
    if (pages) note.pages = Number(pages);
    if (tags) {
      note.tags = Array.isArray(tags)
        ? tags
        : tags.split(',').map((t) => t.trim()).filter(Boolean);
    }

    if (req.file) {
      note.fileUrl = `/uploads/notes/${req.file.filename}`;
      note.fileName = req.file.originalname;
      note.fileSize = `${(req.file.size / (1024 * 1024)).toFixed(2)} MB`;
    }

    // If student is resubmitting a rejected note
    if (resubmit || (!isTeacher && note.status === 'rejected')) {
      note.status = 'pending';
      note.verified = false;
      note.reviewFeedback = '';
    }

    await note.save();
    await note.populate('author', 'name university role');
    res.json(note);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST verify note (Accept - Teachers only)
router.post('/:id/verify', protect, teacherOnly, async (req, res) => {
  try {
    const note = await Note.findByIdAndUpdate(
      req.params.id,
      {
        verified: true,
        status: 'approved',
        verifiedBy: req.user._id,
        reviewFeedback: '',
      },
      { new: true }
    ).populate('author', 'name email');

    if (!note) return res.status(404).json({ message: 'Note not found' });

    // Send notification to author student
    if (note.author) {
      await Notification.create({
        user: note.author._id,
        title: 'Note Verified by Faculty! 🎓',
        message: `Your study guide "${note.title}" has been verified by ${req.user.name} and published to the campus vault.`,
        type: 'note',
        link: '/notes',
      }).catch(() => {});
    }

    res.json(note);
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
    ).populate('author', 'name email');

    if (!note) return res.status(404).json({ message: 'Note not found' });

    // Send notification to author student so they can see teacher markup and resubmit
    if (note.author) {
      await Notification.create({
        user: note.author._id,
        title: 'Faculty PDF Markup & Revision Requested ✏️',
        message: `Faculty feedback on "${note.title}": "${reason}". Direct PDF annotations with circles & notes have been attached. Please review and resubmit.`,
        type: 'note',
        link: '/notes',
      }).catch(() => {});
    }

    res.json(note);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// DELETE note by ID
router.delete('/:id', protect, async (req, res) => {
  try {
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
        $inc: { notesUploaded: -1 },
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

// GET single note
router.get('/:id', authentication, async (req, res) => {
  try {
    const note = await Note.findById(req.params.id).populate('author', 'name university role');
    if (!note) return res.status(404).json({ message: 'Note not found' });
    res.json(note);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
