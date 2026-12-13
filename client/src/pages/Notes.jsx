import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import Topbar from '../components/Topbar';
import SharePostModal from '../components/SharePostModal';
import { useAuth, API } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { resolveBackendUrl } from '../config/api';
import axios from 'axios';
import {
  getStoredNotes,
  getCachedServerNotes,
  saveStoredNotes,
  filterNotesForUser,
  mergeServerAndLocalNotes,
} from '../data/notesStore';
import { getSessionNotes, setSessionNotes } from '../utils/sessionCache';
import { savePdfBlob, getPdfBlob, deletePdfBlob, resolveExactPdfUrl } from '../utils/pdfStorage';
import PdfAnnotationStudio from '../components/PdfAnnotationStudio';

export default function Notes() {
  const { user, incrementStat, awardVerifiedNoteXp } = useAuth();
  const { socket, openProfileModal } = useSocket();
  const [searchParams] = useSearchParams();
  const highlightedNoteId = searchParams.get('noteId');
  const initialSessNotes = getSessionNotes(user?._id);
  const initialNotes = initialSessNotes?.notes || getCachedServerNotes();
  const [allNotes, setAllNotes] = useState(initialNotes);
  const [notesPage, setNotesPage] = useState(initialSessNotes?.page || 1);
  const [notesHasMore, setNotesHasMore] = useState(Boolean(initialSessNotes?.hasMore));
  const [loadingMoreNotes, setLoadingMoreNotes] = useState(false);
  const [loadingNotes, setLoadingNotes] = useState(() => initialNotes.length === 0);
  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const [shareNoteTarget, setShareNoteTarget] = useState(null);

  useEffect(() => {
    const q = searchParams.get('search');
    if (q !== null) setSearch(q);
  }, [searchParams]);

  useEffect(() => {
    if (!highlightedNoteId) return;
    setActiveCourse('all');
    setFilterMode('all');
    const timer = setTimeout(() => {
      const el = document.getElementById(`note-card-${highlightedNoteId}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 250);
    return () => clearTimeout(timer);
  }, [highlightedNoteId, allNotes.length]);
  const [activeCourse, setActiveCourse] = useState('all');
  const [filterMode, setFilterMode] = useState('all'); // 'all', 'verified', 'pending', 'mine'
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [editNoteModal, setEditNoteModal] = useState(null); // Note object to edit
  const [viewAnnotationNote, setViewAnnotationNote] = useState(null); // For student to view teacher's markup
  const [teacherAnnotateNote, setTeacherAnnotateNote] = useState(null); // For teacher markup studio
  const [viewPdfModal, setViewPdfModal] = useState(null); // { note, url } for opening exact uploaded PDF
  const [toastMessage, setToastMessage] = useState('');
  const [uploading, setUploading] = useState(false);

  // Upload Form
  const [newNote, setNewNote] = useState({
    title: '',
    description: '',
    course: 'CS204',
    subject: 'Algorithms',
    professor: '',
    assignedTeacher: '',
    tags: '',
  });

  const [teachersList, setTeachersList] = useState([]);
  const [showProfDropdown, setShowProfDropdown] = useState(false);
  const [showEditProfDropdown, setShowEditProfDropdown] = useState(false);
  const [professorError, setProfessorError] = useState('');

  const [selectedFile, setSelectedFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const fileInputRef = useRef(null);
  const editFileInputRef = useRef(null);

  // Fetch registered professors/teachers for Course Professor autocomplete
  const loadTeachers = async () => {
    try {
      const { data } = await axios.get(`${API}/users/teachers`);
      if (Array.isArray(data)) {
        setTeachersList(data);
      }
    } catch {}
  };

  useEffect(() => {
    if (user?.role && user.role !== 'teacher') {
      loadTeachers();
    }
  }, [user?._id, user?.role]);

  const persistNotesState = (nextNotes, meta = {}) => {
    setAllNotes(nextNotes);
    saveStoredNotes(nextNotes);
    setSessionNotes(user?._id, nextNotes, {
      hasMore: meta.hasMore !== undefined ? meta.hasMore : notesHasMore,
      page: meta.page !== undefined ? meta.page : notesPage,
      total: meta.total !== undefined ? meta.total : nextNotes.length,
    });
  };

  // Fetch uploaded notes from MongoDB (instant session cache on repeat visits, paginated for scale)
  const loadNotesFromServer = async (pageNum = 1, append = false) => {
    try {
      if (append) setLoadingMoreNotes(true);
      const r = await axios.get(`${API}/notes`, { params: { page: pageNum, limit: 30 } });
      if (Array.isArray(r.data?.notes)) {
        const hasMore = Boolean(r.data.hasMore);
        const total = Number(r.data.total) || r.data.notes.length;
        setNotesPage(pageNum);
        setNotesHasMore(hasMore);

        let nextNotes;
        if (append) {
          const seen = new Set(allNotes.map((n) => String(n._id)));
          nextNotes = [...allNotes, ...r.data.notes.filter((n) => !seen.has(String(n._id)))];
        } else {
          nextNotes = mergeServerAndLocalNotes(r.data.notes, getStoredNotes());
        }
        localStorage.setItem('uvNotesSource', 'server');
        persistNotesState(nextNotes, { hasMore, page: pageNum, total });
      }
    } catch (err) {
      if (!err?.response && !append) {
        const localOnly = getStoredNotes();
        setAllNotes(localOnly);
      }
    } finally {
      setLoadingNotes(false);
      setLoadingMoreNotes(false);
    }
  };

  useEffect(() => {
    const sess = getSessionNotes(user?._id);
    if (sess?.notes?.length) {
      setAllNotes(sess.notes);
      setNotesPage(sess.page || 1);
      setNotesHasMore(Boolean(sess.hasMore));
      setLoadingNotes(false);
    }
    loadNotesFromServer(1, false);
  }, [user?._id]);

  // Real-time note status updates (verified / revision / published)
  useEffect(() => {
    if (!socket) return;
    const handleNoteSync = ({ note } = {}) => {
      if (note && note._id) {
        setAllNotes((prev) => {
          const exists = prev.some((n) => String(n._id) === String(note._id));
          const next = exists
            ? prev.map((n) => (String(n._id) === String(note._id) ? note : n))
            : [note, ...prev];
          saveStoredNotes(next);
          setSessionNotes(user?._id, next, { hasMore: notesHasMore, page: notesPage });
          return next;
        });
      } else {
        loadNotesFromServer(1, false);
      }
    };
    const handleNoteDeleted = ({ id } = {}) => {
      if (!id) return;
      setAllNotes((prev) => {
        const next = prev.filter((n) => String(n._id) !== String(id));
        saveStoredNotes(next);
        setSessionNotes(user?._id, next, { hasMore: notesHasMore, page: notesPage });
        return next;
      });
    };
    const handleNoteDownloaded = ({ noteId, downloads } = {}) => {
      if (!noteId || typeof downloads !== 'number') return;
      setAllNotes((prev) => {
        const next = prev.map((n) => (String(n._id) === String(noteId) ? { ...n, downloads } : n));
        saveStoredNotes(next);
        setSessionNotes(user?._id, next, { hasMore: notesHasMore, page: notesPage });
        return next;
      });
    };
    socket.on('note:audit_updated', handleNoteSync);
    socket.on('note:published', handleNoteSync);
    socket.on('note:deleted', handleNoteDeleted);
    socket.on('note:downloaded', handleNoteDownloaded);
    return () => {
      socket.off('note:audit_updated', handleNoteSync);
      socket.off('note:published', handleNoteSync);
      socket.off('note:deleted', handleNoteDeleted);
      socket.off('note:downloaded', handleNoteDownloaded);
    };
  }, [socket]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3500);
  };

  const handleFileChange = (e, isEdit = false) => {
    const file = e.target.files[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setFileError('Please select a valid PDF document (.pdf)');
      return;
    }

    if (file.size > 25 * 1024 * 1024) {
      setFileError('File size exceeds 25 MB limit.');
      return;
    }

    setFileError('');
    if (isEdit && editNoteModal) {
      setEditNoteModal({
        ...editNoteModal,
        newFile: file,
        fileName: file.name,
        fileSize: (file.size / (1024 * 1024)).toFixed(2) + ' MB',
      });
    } else {
      setSelectedFile(file);
      if (!newNote.title.trim()) {
        const cleanName = file.name.replace(/\.pdf$/i, '').replace(/[-_]/g, ' ');
        setNewNote((prev) => ({ ...prev, title: cleanName }));
      }
    }
  };

  const handleOpenPdf = async (note) => {
    if (Array.isArray(note?.annotations) && note.annotations.length > 0) {
      setViewAnnotationNote(note);
      return;
    }
    const url = await resolveExactPdfUrl(note);
    if (url) {
      setViewPdfModal({ note, url });
      return;
    }
    // Fallback for seeded demo notes without attached binary PDF
    setViewAnnotationNote(note);
  };

  const triggerBlobDownload = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownload = async (note) => {
    try {
      await axios.post(`${API}/notes/${note._id}/download`).catch(() => {});
    } catch (e) {}

    const updated = allNotes.map((n) =>
      n._id === note._id ? { ...n, downloads: (n.downloads || 0) + 1 } : n
    );
    persistNotesState(updated);

    const downloadName = note.fileName || `${note.title || 'notes'}.pdf`;

    // 1. Download exact PDF from backend server
    if (note.fileUrl && note.fileUrl.startsWith('/uploads')) {
      try {
        const resp = await fetch(`${API}/notes/${note._id}/file?download=1`);
        if (!resp.ok) {
          const directResp = await fetch(resolveBackendUrl(note.fileUrl));
          if (directResp.ok) {
            const blob = await directResp.blob();
            triggerBlobDownload(blob, downloadName);
            showToast(`📥 Downloaded "${downloadName}"`);
            return;
          }
        } else {
          const blob = await resp.blob();
          triggerBlobDownload(blob, downloadName);
          showToast(`📥 Downloaded "${downloadName}"`);
          return;
        }
      } catch (e) {}
    }

    // 2. Download exact PDF from IndexedDB (if uploaded offline)
    const idbBlob = await getPdfBlob(note._id);
    if (idbBlob) {
      triggerBlobDownload(idbBlob, downloadName);
      showToast(`📥 Downloaded "${downloadName}"`);
      return;
    }

    // 3. Direct external URL if present
    if (note.fileUrl && note.fileUrl !== '#' && !note.fileUrl.startsWith('blob:')) {
      const a = document.createElement('a');
      a.href = note.fileUrl;
      a.download = downloadName;
      a.target = '_blank';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast(`📥 Downloading "${downloadName}"`);
      return;
    }

    // 4. Seeded demo notes without attached binary file
    const sampleContent = `%PDF-1.4\n% UniVibe Sample Study Guide\nTitle: ${note.title}\nCourse: ${note.course} - ${note.subject}\nUniversity: ${note.university}\nVerified: ${note.verified ? 'Yes' : 'Pending Audit'}\n\n[Summary]\n${note.description}`;
    const blob = new Blob([sampleContent], { type: 'application/pdf' });
    triggerBlobDownload(blob, downloadName.replace(/[^a-zA-Z0-9._-]/g, '_'));
    showToast(`📥 Downloaded sample "${downloadName}"`);
  };

  const handleDeleteNote = async (id, title) => {
    if (!window.confirm(`Are you sure you want to delete "${title}"?`)) {
      return;
    }

    try {
      await axios.delete(`${API}/notes/${id}`).catch(() => {});
    } catch (e) {}

    await deletePdfBlob(id);
    const updated = allNotes.filter((n) => n._id !== id);
    persistNotesState(updated);
    incrementStat('notesUploaded', -1);
    showToast(`🗑️ Note "${title}" removed from Vault.`);
  };

  // Upload new study guide
  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (!selectedFile) {
      setFileError('Please attach a PDF file for your study guide.');
      return;
    }

    const isTeacher = user?.role === 'teacher';
    let resolvedTeacherId = newNote.assignedTeacher;
    let resolvedProfessorName = newNote.professor;

    if (!isTeacher && !resolvedTeacherId && teachersList.length > 0) {
      const q = (newNote.professor || '').trim().toLowerCase();
      const exact = teachersList.find(
        (t) =>
          (t.name || '').toLowerCase() === q ||
          (t.username || '').toLowerCase() === q
      );
      if (exact) {
        resolvedTeacherId = exact._id;
        resolvedProfessorName = exact.name;
      } else {
        setProfessorError('Please select a registered Course Professor from the dropdown list.');
        setShowProfDropdown(true);
        return;
      }
    }

    setProfessorError('');
    setUploading(true);

    try {
      let createdNote = null;
      const fileName = selectedFile.name;
      const fileSize = (selectedFile.size / (1024 * 1024)).toFixed(2) + ' MB';

      try {
        const formData = new FormData();
        formData.append('file', selectedFile);
        formData.append('title', newNote.title);
        formData.append('description', newNote.description);
        formData.append('course', newNote.course);
        formData.append('subject', newNote.subject);
        formData.append('professor', resolvedProfessorName || '');
        if (resolvedTeacherId) {
          formData.append('assignedTeacher', resolvedTeacherId);
        }
        formData.append('tags', newNote.tags);
        formData.append('university', user?.university || 'SPPU');

        const res = await axios.post(`${API}/notes`, formData);
        if (res?.data?._id) {
          createdNote = res.data;
          await savePdfBlob(createdNote._id, selectedFile);
        }
      } catch (uploadErr) {
        if (uploadErr?.response) {
          const msg = uploadErr.response.data?.message || 'Failed to upload PDF study guide.';
          setProfessorError(msg);
          showToast(msg);
          setUploading(false);
          return;
        }
        // Offline fallback: store actual PDF binary in IndexedDB only when server is unreachable
      }

      if (!createdNote) {
        const offlineId = 'n-' + Date.now();
        await savePdfBlob(offlineId, selectedFile);
        createdNote = {
          _id: offlineId,
          title: newNote.title,
          description: newNote.description,
          course: newNote.course,
          subject: newNote.subject,
          professor: resolvedProfessorName,
          assignedTeacher: resolvedTeacherId || null,
          tags: newNote.tags.split(',').map((t) => t.trim()).filter(Boolean),
          university: user?.university || 'SPPU',
          downloads: 0,
          rating: 5.0,
          ratingCount: 1,
          verified: isTeacher,
          status: isTeacher ? 'approved' : 'pending',
          author: {
            _id: user?._id || 'user-curr',
            name: user?.name || (isTeacher ? 'Prof. Faculty Member' : 'Campus Scholar'),
            role: user?.role || 'student',
            university: user?.university || 'Savitribai Phule Pune University (SPPU)',
          },
          fileUrl: '',
          fileName,
          fileSize,
          offlineOnly: true,
          createdAt: new Date().toISOString(),
        };
      }

      const updated = [createdNote, ...allNotes.filter((n) => String(n._id) !== String(createdNote._id))];
      setAllNotes(updated);
      saveStoredNotes(updated);

      incrementStat('notesUploaded', 1);

      setShowUploadModal(false);
      setShowProfDropdown(false);
      showToast(
        isTeacher
          ? 'Vault PDF published & faculty verified!'
          : `PDF sent to ${resolvedProfessorName || 'your selected professor'} for verification! You will earn +10 XP once verified.`
      );

      setNewNote({ title: '', description: '', course: 'CS204', subject: 'Algorithms', professor: '', assignedTeacher: '', tags: '' });
      setSelectedFile(null);
      setFileError('');
    } catch (err) {
      showToast('Error uploading note.');
    } finally {
      setUploading(false);
    }
  };

  // Student resubmit or Teacher edit note
  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editNoteModal) return;

    const isTeacher = user?.role === 'teacher';
    const isResubmit = !isTeacher && editNoteModal.status === 'rejected';

    try {
      if (editNoteModal.newFile) {
        await savePdfBlob(editNoteModal._id, editNoteModal.newFile);
      }

      let serverUpdated = null;
      try {
        const formData = new FormData();
        formData.append('title', editNoteModal.title);
        formData.append('course', editNoteModal.course);
        formData.append('subject', editNoteModal.subject);
        formData.append('professor', editNoteModal.professor || '');
        if (editNoteModal.assignedTeacher) {
          formData.append('assignedTeacher', typeof editNoteModal.assignedTeacher === 'object' ? editNoteModal.assignedTeacher._id : editNoteModal.assignedTeacher);
        }
        formData.append('description', editNoteModal.description || '');
        formData.append('tags', editNoteModal.tags || '');
        formData.append('resubmit', String(isResubmit));
        if (editNoteModal.newFile) {
          formData.append('file', editNoteModal.newFile);
        }
        const res = await axios.put(`${API}/notes/${editNoteModal._id}`, formData);
        if (res?.data?._id) {
          serverUpdated = res.data;
        }
      } catch (e) {}

      const updatedList = allNotes.map((n) => {
        if (n._id === editNoteModal._id) {
          if (serverUpdated) return serverUpdated;
          return {
            ...n,
            title: editNoteModal.title,
            course: editNoteModal.course,
            subject: editNoteModal.subject,
            professor: editNoteModal.professor,
            description: editNoteModal.description,
            pages: Number(editNoteModal.pages) || n.pages,
            tags: typeof editNoteModal.tags === 'string'
              ? editNoteModal.tags.split(',').map((t) => t.trim()).filter(Boolean)
              : editNoteModal.tags,
            fileName: editNoteModal.fileName || n.fileName,
            fileSize: editNoteModal.fileSize || n.fileSize,
            status: isResubmit ? 'pending' : n.status,
            verified: isResubmit ? false : n.verified,
            reviewFeedback: isResubmit ? '' : n.reviewFeedback,
          };
        }
        return n;
      });

      persistNotesState(updatedList);

      if (isResubmit) {
        showToast('📝 Note updated & resubmitted for faculty audit!');
      } else {
        showToast('✨ Note updated successfully!');
      }

      setEditNoteModal(null);
    } catch (err) {
      showToast('Error updating note.');
    }
  };

  // Faculty Verify from notes page
  const handleVerifyNote = (id, title) => {
    const targetNote = allNotes.find((n) => n._id === id);
    const shouldAwardXp = Boolean(targetNote && !targetNote.verified && !targetNote.xpAwarded);

    const updated = allNotes.map((n) => {
      if (n._id === id) {
        return {
          ...n,
          verified: true,
          status: 'approved',
          reviewFeedback: '',
          xpAwarded: Boolean(n.xpAwarded || shouldAwardXp),
        };
      }
      return n;
    });
    persistNotesState(updated);
    if (shouldAwardXp && targetNote?.author) {
      awardVerifiedNoteXp(targetNote.author, 10);
    }
    axios.post(`${API}/notes/${id}/verify`).catch(() => {});
    if (teacherAnnotateNote && teacherAnnotateNote._id === id) {
      setTeacherAnnotateNote(null);
    }
    showToast(`✅ "${title}" verified & granted faculty seal${shouldAwardXp ? ' (+10 XP awarded to author)' : ''}!`);
  };

  // Faculty Save Revision with PDF Markup
  const handleTeacherSaveRevision = async ({ reason, annotations, annotatedPreview }) => {
    if (!teacherAnnotateNote) return;

    const id = teacherAnnotateNote._id;
    const title = teacherAnnotateNote.title;
    const feedbackText = reason.trim() || 'Please correct the circled mistakes and resubmit.';

    const updated = allNotes.map((item) =>
      item._id === id
        ? {
            ...item,
            verified: false,
            status: 'rejected',
            reviewFeedback: feedbackText,
            annotations: annotations || [],
            annotatedPreview: annotatedPreview || '',
          }
        : item
    );

    persistNotesState(updated);

    try {
      await axios.post(`${API}/notes/${id}/reject`, {
        reason: feedbackText,
        annotations,
        annotatedPreview,
      }).catch(() => {});
    } catch (e) {}

    showToast(`⚠️ Revision with markup dispatched to student for "${title}".`);
    setTeacherAnnotateNote(null);
  };

  // Filter notes for the current user
  const visibleNotes = filterNotesForUser(allNotes, user);

  const baseCourses = ['CS204', 'CS301', 'CS210', 'AI102', 'MATH201'];
  const dynamicCourses = Array.from(
    new Set(visibleNotes.map((n) => n.course).filter(Boolean))
  );
  const courses = ['all', ...Array.from(new Set([...baseCourses, ...dynamicCourses]))];

  const filtered = visibleNotes.filter((n) => {
    const matchesSearch =
      n.title.toLowerCase().includes(search.toLowerCase()) ||
      n.subject?.toLowerCase().includes(search.toLowerCase()) ||
      n.professor?.toLowerCase().includes(search.toLowerCase());
    const matchesCourse = activeCourse === 'all' || n.course === activeCourse;

    let matchesMode = true;
    if (filterMode === 'verified') matchesMode = n.verified;
    if (filterMode === 'pending') matchesMode = !n.verified;
    if (filterMode === 'mine') {
      const uid = String(user?._id || '');
      matchesMode = uid !== '' && String(n.author?._id || n.author || '') === uid;
    }

    return matchesSearch && matchesCourse && matchesMode;
  });

  return (
    <div className="sidebar-layout">
      <Sidebar />
      <div className="main-content">
        <Topbar onSearch={(q) => setSearch(q)} />
        <main className="uv-main">
          <div className="uv-page-inner" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            
            {/* Page Header */}
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: '1rem' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                  <span className="material-symbols-outlined" style={{ fontSize: 26, color: '#16A34A' }}>
                    menu_book
                  </span>
                  <h1 style={{ fontSize: '1.875rem', fontWeight: 800, color: '#111827', letterSpacing: '-0.02em' }}>
                    Semester Notes Vaults
                  </h1>
                </div>
                <p style={{ fontSize: '0.875rem', color: '#6B7280' }}>
                  Peer-reviewed lecture recaps, PDF guides, and professor-endorsed exams.
                </p>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  onClick={() => setShowUploadModal(true)}
                  className="btn btn-primary btn-press"
                  style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 18 }}>upload_file</span>
                  <span>Upload PDF Study Guide</span>
                </button>
              </div>
            </div>

            {/* Filter controls */}
            <div className="card" style={{ padding: '1rem 1.25rem', backgroundColor: '#FFFFFF', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                {courses.map((c) => (
                  <button
                    key={c}
                    onClick={() => setActiveCourse(c)}
                    style={{
                      padding: '0.375rem 0.875rem',
                      borderRadius: '0.5rem',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      border: '1px solid',
                      backgroundColor: activeCourse === c ? '#111827' : '#F9FAFB',
                      color: activeCourse === c ? '#FFFFFF' : '#4B5563',
                      borderColor: activeCourse === c ? '#111827' : '#E5E7EB',
                      textTransform: c === 'all' ? 'capitalize' : 'uppercase',
                    }}
                  >
                    {c === 'all' ? 'All Courses' : c}
                  </button>
                ))}
              </div>

              {/* Status Filter Tabs */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                {[
                  { id: 'all', label: 'All Visible' },
                  { id: 'verified', label: 'Verified Only' },
                  { id: 'pending', label: user?.role === 'teacher' ? 'Audit Queue' : 'My Pending Audits' },
                  { id: 'mine', label: 'My Uploads' },
                ].map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setFilterMode(f.id)}
                    style={{
                      padding: '0.375rem 0.75rem',
                      borderRadius: '0.5rem',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      border: '1px solid',
                      backgroundColor: filterMode === f.id ? '#16A34A' : '#F9FAFB',
                      color: filterMode === f.id ? '#FFFFFF' : '#4B5563',
                      borderColor: filterMode === f.id ? '#16A34A' : '#E5E7EB',
                    }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Notes Grid */}
            <div className="uv-grid-cards">
              {loadingNotes ? (
                <div className="card" style={{ gridColumn: '1 / -1', padding: '3.5rem', backgroundColor: '#FFFFFF', textAlign: 'center' }}>
                  <div className="spinner" style={{ margin: '0 auto 0.75rem' }} />
                  <div style={{ fontSize: '0.875rem', fontWeight: 600, color: '#6B7280' }}>Loading study guides...</div>
                </div>
              ) : filtered.length === 0 ? (
                <div className="card" style={{ gridColumn: '1 / -1', padding: '3.5rem', backgroundColor: '#FFFFFF', textAlign: 'center' }}>
                  <span className="material-symbols-outlined" style={{ fontSize: 48, color: '#9CA3AF', marginBottom: '0.5rem' }}>
                    menu_book
                  </span>
                  <h3 style={{ fontSize: '1.125rem', fontWeight: 700, color: '#111827' }}>No study guides found</h3>
                  <p style={{ fontSize: '0.8125rem', color: '#6B7280' }}>Try adjusting your search filters or upload a new PDF guide!</p>
                </div>
              ) : (
                filtered.map((note) => {
                  const uid = String(user?._id || '');
                  const isAuthor = uid !== '' && String(note.author?._id || note.author || '') === uid;
                  const isTeacher = user?.role === 'teacher';
                  const isRejected = note.status === 'rejected';
                  const isPending = !note.verified && note.status !== 'rejected';
                  const isHighlightedNote = highlightedNoteId && String(note._id) === String(highlightedNoteId);

                  return (
                    <div
                      key={note._id}
                      id={`note-card-${note._id}`}
                      className="card hover-lift anim-fade-in-up"
                      style={{
                        padding: '1.5rem',
                        backgroundColor: '#FFFFFF',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        border: isHighlightedNote
                          ? '2px solid #2563EB'
                          : isRejected
                          ? '2px solid #F59E0B'
                          : isPending
                          ? '2px dashed #93C5FD'
                          : '1px solid #E5E7EB',
                        boxShadow: isHighlightedNote ? '0 0 0 4px rgba(37, 99, 235, 0.14)' : undefined,
                      }}
                    >
                      <div>
                        {/* Status Badges & Delete */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: 4 }}>
                          <span className="badge badge-gray" style={{ textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                            {note.course} • {note.subject}
                          </span>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                            {note.verified ? (
                              <span className="badge badge-green">
                                <span className="material-symbols-outlined" style={{ fontSize: 12 }}>verified</span>
                                Verified Seal
                              </span>
                            ) : isRejected ? (
                              <span className="badge badge-amber" style={{ backgroundColor: '#FEF3C7', color: '#B45309', border: '1px solid #FDE68A' }}>
                                ⚠️ Revision Requested
                              </span>
                            ) : (
                              <span className="badge badge-blue" style={{ backgroundColor: '#EFF6FF', color: '#2563EB', border: '1px solid #BFDBFE' }}>
                                ⏳ Under Faculty Audit
                              </span>
                            )}

                            {(isAuthor || isTeacher) && (
                              <button
                                onClick={() => handleDeleteNote(note._id, note.title)}
                                title="Delete note"
                                style={{
                                  border: 'none',
                                  background: 'transparent',
                                  color: '#EF4444',
                                  cursor: 'pointer',
                                  padding: '2px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  borderRadius: '4px',
                                }}
                              >
                                <span className="material-symbols-outlined" style={{ fontSize: 18 }}>delete</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Title */}
                        <h3 style={{ fontSize: '1.0625rem', fontWeight: 700, color: '#111827', lineHeight: 1.4, marginBottom: '0.5rem' }}>
                          {note.title}
                        </h3>

                        {/* Description */}
                        <p style={{ fontSize: '0.8125rem', color: '#6B7280', lineHeight: 1.5, marginBottom: '0.75rem' }}>
                          {note.description}
                        </p>

                        {/* Review Feedback Alert & PDF Markup if Rejected */}
                        {isRejected && (
                          <div style={{ padding: '0.75rem 1rem', borderRadius: '0.5rem', backgroundColor: '#FFFBEB', border: '1px solid #FDE68A', marginBottom: '0.75rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', color: '#B45309', fontWeight: 700, fontSize: '0.75rem', marginBottom: 3 }}>
                              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>draw</span>
                              Faculty Revision Notice & PDF Markup:
                            </div>
                            <div style={{ fontSize: '0.8125rem', color: '#92400E', lineHeight: 1.4, marginBottom: '0.5rem' }}>
                              &ldquo;{note.reviewFeedback || 'Please address the highlighted mistakes and resubmit your revised study guide.'}&rdquo;
                            </div>
                            <button
                              type="button"
                              onClick={() => setViewAnnotationNote(note)}
                              className="btn btn-secondary btn-press"
                              style={{
                                fontSize: '0.75rem',
                                padding: '0.35rem 0.75rem',
                                backgroundColor: '#FFFFFF',
                                borderColor: '#F59E0B',
                                color: '#B45309',
                                fontWeight: 700,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.375rem',
                              }}
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>visibility</span>
                              View Faculty PDF Markup & Corrections {note.annotations?.length ? `(${note.annotations.length} items)` : ''}
                            </button>
                          </div>
                        )}

                        {/* PDF Attachment Badge */}
                        <div
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.375rem',
                            padding: '0.25rem 0.625rem',
                            borderRadius: '0.375rem',
                            backgroundColor: '#FEE2E2',
                            color: '#DC2626',
                            fontSize: '0.6875rem',
                            fontWeight: 700,
                            marginBottom: '0.75rem',
                          }}
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: 14 }}>picture_as_pdf</span>
                          <span>{note.fileName || 'Course_Notes.pdf'}</span>
                          {note.fileSize && <span style={{ color: '#991B1B' }}>({note.fileSize})</span>}
                        </div>

                        <div style={{ fontSize: '0.75rem', color: '#6B7280', marginBottom: '0.75rem' }}>
                          {note.university} • {note.professor || 'Course Staff'}
                          {note.author?.name && (
                            <span>
                              {' '}• By{' '}
                              <button
                                type="button"
                                onClick={() => openProfileModal(note.author)}
                                style={{
                                  color: '#111827',
                                  fontWeight: 700,
                                  textDecoration: 'underline',
                                  textUnderlineOffset: 2,
                                  cursor: 'pointer',
                                }}
                                title="View author profile"
                              >
                                {note.author.name}
                              </button>
                            </span>
                          )}
                        </div>

                        {note.tags && note.tags.length > 0 && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.375rem', marginBottom: '1rem' }}>
                            {note.tags.map((t) => (
                              <span key={t} style={{ fontSize: '0.6875rem', color: '#6B7280', backgroundColor: '#F3F4F6', padding: '2px 6px', borderRadius: 4 }}>
                                #{t}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Card Footer Actions */}
                      <div style={{ borderTop: '1px solid #F3F4F6', paddingTop: '0.875rem', display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', fontSize: '0.75rem', color: '#6B7280', whiteSpace: 'nowrap' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>download</span>
                              <span>{note.downloads?.toLocaleString() || 0}</span>
                            </span>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#D97706', fontWeight: 600 }}>
                              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>star</span>
                              <span>{note.rating || 4.9} ({note.ratingCount || 120})</span>
                            </span>
                          </div>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.5rem' }}>
                          <button
                            type="button"
                            onClick={() => setShareNoteTarget(note)}
                            className="btn btn-secondary btn-press"
                            style={{ height: 34, fontSize: '0.75rem', padding: '0 0.5rem', justifyContent: 'center', whiteSpace: 'nowrap' }}
                            title="Share this note via UniVibe Chat"
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: 15, color: '#2563EB' }}>send</span>
                            <span>Share</span>
                          </button>
                          <button
                            onClick={() => handleOpenPdf(note)}
                            className="btn btn-secondary btn-press"
                            style={{ height: 34, fontSize: '0.75rem', padding: '0 0.5rem', justifyContent: 'center', whiteSpace: 'nowrap' }}
                            title="Open exact PDF document"
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: 15 }}>visibility</span>
                            <span>Open PDF</span>
                          </button>
                          <button
                            onClick={() => handleDownload(note)}
                            className="btn btn-primary btn-press"
                            style={{ height: 34, fontSize: '0.75rem', padding: '0 0.5rem', justifyContent: 'center', whiteSpace: 'nowrap' }}
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: 15 }}>download</span>
                            <span>Download</span>
                          </button>
                        </div>

                        {/* Student Edit / Resubmit button if rejected or pending */}
                        {isAuthor && (
                          <div style={{ display: 'flex', gap: '0.5rem', marginTop: 2 }}>
                            <button
                              onClick={() =>
                                setEditNoteModal({
                                  ...note,
                                  tags: Array.isArray(note.tags) ? note.tags.join(', ') : note.tags,
                                })
                              }
                              className="btn btn-secondary btn-press"
                              style={{ width: '100%', height: 30, fontSize: '0.75rem', padding: '0 0.5rem' }}
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: 15 }}>edit</span>
                              {isRejected ? 'Edit & Resubmit Note' : 'Edit Study Guide'}
                            </button>
                          </div>
                        )}

                        {/* Faculty Review Actions if Teacher (Notice: Old metadata Edit button removed!) */}
                        {isTeacher && !note.verified && (
                          <div style={{ display: 'flex', gap: '0.5rem', marginTop: 2 }}>
                            <button
                              onClick={() => setTeacherAnnotateNote(note)}
                              className="btn btn-secondary btn-press"
                              style={{ flex: 1.5, height: 32, fontSize: '0.75rem', borderColor: '#FCA5A5', color: '#DC2626', fontWeight: 700 }}
                              title="Open fully-fledged PDF view and mark mistakes with circles, squares, underlines"
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: 15 }}>draw</span>
                              Audit & Markup PDF
                            </button>
                            <button
                              onClick={() => handleVerifyNote(note._id, note.title)}
                              className="btn btn-primary btn-press"
                              style={{ flex: 1, height: 32, fontSize: '0.75rem', backgroundColor: '#15803D' }}
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: 15 }}>verified</span>
                              Approve
                            </button>
                          </div>
                        )}

                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {notesHasMore && !loadingNotes && (
              <div style={{ display: 'flex', justifyContent: 'center', marginTop: '0.25rem' }}>
                <button
                  type="button"
                  disabled={loadingMoreNotes}
                  onClick={() => loadNotesFromServer(notesPage + 1, true)}
                  className="btn btn-secondary btn-press"
                  style={{ fontSize: '0.8125rem', padding: '0.6rem 1.25rem' }}
                >
                  {loadingMoreNotes ? 'Loading more notes...' : 'Load More Study Guides'}
                </button>
              </div>
            )}

          </div>
        </main>
      </div>

      {/* Upload Modal with PDF Attachment */}
      {showUploadModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.45)', backdropFilter: 'blur(4px)', zIndex: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card anim-fade-in-up" style={{ width: '100%', maxWidth: 540, maxHeight: '90vh', overflowY: 'auto', padding: '2rem', backgroundColor: '#FFFFFF' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span className="material-symbols-outlined" style={{ color: '#16A34A', fontSize: 26 }}>upload_file</span>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 800 }}>Upload PDF Study Guide</h3>
              </div>
              <button onClick={() => setShowUploadModal(false)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
              
              {/* PDF File Input Drop Area */}
              <div>
                <label className="form-label" style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>PDF Document File *</span>
                  <span style={{ fontSize: '0.6875rem', color: '#6B7280' }}>Max 25 MB</span>
                </label>
                
                <input
                  type="file"
                  ref={fileInputRef}
                  accept=".pdf,application/pdf"
                  onChange={(e) => handleFileChange(e, false)}
                  style={{ display: 'none' }}
                />

                <div
                  onClick={() => fileInputRef.current?.click()}
                  style={{
                    border: selectedFile ? '2px solid #16A34A' : '2px dashed #D1D5DB',
                    borderRadius: '0.75rem',
                    padding: '1.25rem',
                    textAlign: 'center',
                    backgroundColor: selectedFile ? '#F0FDF4' : '#F9FAFB',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  {selectedFile ? (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.75rem' }}>
                      <div style={{ width: 42, height: 42, borderRadius: '0.5rem', backgroundColor: '#DC2626', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <span className="material-symbols-outlined" style={{ fontSize: 24 }}>picture_as_pdf</span>
                      </div>
                      <div style={{ textAlign: 'left' }}>
                        <div style={{ fontSize: '0.875rem', fontWeight: 700, color: '#111827', wordBreak: 'break-all' }}>
                          {selectedFile.name}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#16A34A', fontWeight: 600 }}>
                          {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB • Ready to Upload (Click to change)
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <span className="material-symbols-outlined" style={{ fontSize: 36, color: '#9CA3AF', marginBottom: 4 }}>
                        cloud_upload
                      </span>
                      <p style={{ fontSize: '0.875rem', fontWeight: 600, color: '#374151', margin: 0 }}>
                        Click to browse and choose your PDF file
                      </p>
                      <p style={{ fontSize: '0.75rem', color: '#9CA3AF', marginTop: 2 }}>
                        Supports lecture notes, cheatsheets, and exam recaps (.pdf)
                      </p>
                    </div>
                  )}
                </div>

                {fileError && (
                  <p style={{ color: '#DC2626', fontSize: '0.75rem', marginTop: 4, fontWeight: 500 }}>
                    {fileError}
                  </p>
                )}
              </div>

              <div>
                <label className="form-label">Note Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. CS204 Midterm Dynamic Programming Trees & Recaps"
                  value={newNote.title}
                  onChange={(e) => setNewNote({ ...newNote, title: e.target.value })}
                  className="form-input"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">Course Code *</label>
                  <input
                    type="text"
                    required
                    placeholder="CS204"
                    value={newNote.course}
                    onChange={(e) => setNewNote({ ...newNote, course: e.target.value })}
                    className="form-input"
                  />
                </div>
                <div>
                  <label className="form-label">Subject *</label>
                  <input
                    type="text"
                    required
                    placeholder="Algorithms"
                    value={newNote.subject}
                    onChange={(e) => setNewNote({ ...newNote, subject: e.target.value })}
                    className="form-input"
                  />
                </div>
              </div>

              <div style={{ position: 'relative' }}>
                <label className="form-label">
                  Course Professor {user?.role !== 'teacher' ? '*' : ''}
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    type="text"
                    placeholder="Type professor name (e.g. RN Chaudhari)..."
                    value={newNote.professor}
                    onFocus={() => {
                      if (teachersList.length === 0) loadTeachers();
                      setShowProfDropdown(true);
                    }}
                    onBlur={() => setTimeout(() => setShowProfDropdown(false), 180)}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewNote({ ...newNote, professor: val, assignedTeacher: '' });
                      setProfessorError('');
                      setShowProfDropdown(true);
                    }}
                    className="form-input"
                    autoComplete="off"
                    style={{ paddingRight: newNote.professor ? '2rem' : undefined }}
                  />
                  {newNote.professor && (
                    <button
                      type="button"
                      onClick={() => {
                        setNewNote({ ...newNote, professor: '', assignedTeacher: '' });
                        setProfessorError('');
                        setShowProfDropdown(true);
                      }}
                      style={{
                        position: 'absolute',
                        right: 8,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        color: '#9CA3AF',
                        display: 'flex',
                        cursor: 'pointer',
                      }}
                      title="Clear professor"
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 17 }}>close</span>
                    </button>
                  )}
                </div>

                {newNote.assignedTeacher ? (
                  <div style={{ fontSize: '0.75rem', color: '#16A34A', fontWeight: 600, marginTop: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span className="material-symbols-outlined" style={{ fontSize: 15 }}>verified_user</span>
                    Will be sent directly to {newNote.professor} for verification
                  </div>
                ) : user?.role !== 'teacher' && (
                  <div style={{ fontSize: '0.6875rem', color: professorError ? '#DC2626' : '#6B7280', marginTop: 4, fontWeight: professorError ? 600 : 400 }}>
                    {professorError || 'Select a registered faculty member from the list so only they receive your note.'}
                  </div>
                )}

                {showProfDropdown && (
                  <div
                    style={{
                      position: 'absolute',
                      top: '100%',
                      left: 0,
                      right: 0,
                      marginTop: 4,
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E5E7EB',
                      borderRadius: '0.75rem',
                      boxShadow: '0 14px 32px rgba(0,0,0,0.14)',
                      maxHeight: 220,
                      overflowY: 'auto',
                      zIndex: 80,
                      padding: '0.35rem',
                    }}
                  >
                    {(() => {
                      const q = (newNote.professor || '').trim().replace(/^@/, '').toLowerCase();
                      const matched = teachersList.filter(
                        (t) =>
                          !q ||
                          (t.name || '').toLowerCase().includes(q) ||
                          (t.username || '').toLowerCase().includes(q) ||
                          (t.department || '').toLowerCase().includes(q) ||
                          (t.university || '').toLowerCase().includes(q)
                      );
                      if (matched.length === 0) {
                        return (
                          <div style={{ padding: '0.75rem', fontSize: '0.75rem', color: '#6B7280', textAlign: 'center' }}>
                            No registered professor matching &ldquo;{newNote.professor}&rdquo;.
                          </div>
                        );
                      }
                      return matched.map((t) => (
                        <button
                          key={t._id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setNewNote({ ...newNote, professor: t.name, assignedTeacher: t._id });
                            setProfessorError('');
                            setShowProfDropdown(false);
                          }}
                          style={{
                            width: '100%',
                            textAlign: 'left',
                            padding: '0.5rem 0.625rem',
                            borderRadius: '0.5rem',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.625rem',
                            cursor: 'pointer',
                            backgroundColor: String(newNote.assignedTeacher) === String(t._id) ? '#F0FDF4' : 'transparent',
                          }}
                        >
                          {t.profilePicture || t.avatar ? (
                            <img
                              src={t.profilePicture || t.avatar}
                              alt={t.name}
                              style={{ width: 30, height: 30, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                            />
                          ) : (
                            <div
                              style={{
                                width: 30,
                                height: 30,
                                borderRadius: '50%',
                                backgroundColor: '#FEF3C7',
                                color: '#B45309',
                                fontWeight: 800,
                                fontSize: '0.75rem',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                              }}
                            >
                              {(t.name || 'P').slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#111827', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {t.name}{' '}
                              {t.username && <span style={{ fontWeight: 500, color: '#6B7280', fontSize: '0.75rem' }}>@{t.username}</span>}
                            </div>
                            <div style={{ fontSize: '0.6875rem', color: '#6B7280', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {t.department || 'Faculty'} • {t.university || 'UniVibe'}
                            </div>
                          </div>
                        </button>
                      ));
                    })()}
                  </div>
                )}
              </div>

              <div>
                <label className="form-label">Description / Topics Covered</label>
                <textarea
                  rows="2"
                  placeholder="Annotated proofs, DAG cycle detection, and past exam recaps."
                  value={newNote.description}
                  onChange={(e) => setNewNote({ ...newNote, description: e.target.value })}
                  className="form-input"
                  style={{ resize: 'vertical' }}
                />
              </div>

              <div>
                <label className="form-label">Tags (comma separated)</label>
                <input
                  type="text"
                  placeholder="graphs, DP, midterm"
                  value={newNote.tags}
                  onChange={(e) => setNewNote({ ...newNote, tags: e.target.value })}
                  className="form-input"
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setShowUploadModal(false)}
                  className="btn btn-secondary"
                  disabled={uploading}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={uploading}
                >
                  {uploading ? 'Uploading PDF...' : 'Publish PDF to Vault'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit / Resubmit Note Modal */}
      {editNoteModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.45)', backdropFilter: 'blur(4px)', zIndex: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card anim-fade-in-up" style={{ width: '100%', maxWidth: 540, maxHeight: '90vh', overflowY: 'auto', padding: '2rem', backgroundColor: '#FFFFFF' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span className="material-symbols-outlined" style={{ color: '#2563EB', fontSize: 26 }}>edit_document</span>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 800 }}>
                  Edit & Resubmit Study Guide
                </h3>
              </div>
              <button onClick={() => setEditNoteModal(null)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            {editNoteModal.status === 'rejected' && editNoteModal.reviewFeedback && (
              <div style={{ padding: '0.75rem', borderRadius: '0.5rem', backgroundColor: '#FEF3C7', border: '1px solid #FDE68A', marginBottom: '1rem', fontSize: '0.75rem', color: '#B45309' }}>
                <strong>Revision Feedback from Faculty:</strong> {editNoteModal.reviewFeedback}
              </div>
            )}

            <form onSubmit={handleEditSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
              <div>
                <label className="form-label">Note Title</label>
                <input
                  type="text"
                  required
                  value={editNoteModal.title}
                  onChange={(e) => setEditNoteModal({ ...editNoteModal, title: e.target.value })}
                  className="form-input"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">Course Code</label>
                  <input
                    type="text"
                    required
                    value={editNoteModal.course}
                    onChange={(e) => setEditNoteModal({ ...editNoteModal, course: e.target.value })}
                    className="form-input"
                  />
                </div>
                <div>
                  <label className="form-label">Subject</label>
                  <input
                    type="text"
                    required
                    value={editNoteModal.subject}
                    onChange={(e) => setEditNoteModal({ ...editNoteModal, subject: e.target.value })}
                    className="form-input"
                  />
                </div>
              </div>

              <div style={{ position: 'relative' }}>
                <label className="form-label">Course Professor</label>
                <input
                  type="text"
                  value={editNoteModal.professor || ''}
                  onFocus={() => {
                    if (teachersList.length === 0) loadTeachers();
                    setShowEditProfDropdown(true);
                  }}
                  onBlur={() => setTimeout(() => setShowEditProfDropdown(false), 180)}
                  onChange={(e) =>
                    setEditNoteModal({ ...editNoteModal, professor: e.target.value, assignedTeacher: '' })
                  }
                  className="form-input"
                  autoComplete="off"
                />
                {showEditProfDropdown && teachersList.length > 0 && (
                  <div
                    style={{
                      position: 'absolute',
                      top: '100%',
                      left: 0,
                      right: 0,
                      marginTop: 4,
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E5E7EB',
                      borderRadius: '0.75rem',
                      boxShadow: '0 14px 32px rgba(0,0,0,0.14)',
                      maxHeight: 200,
                      overflowY: 'auto',
                      zIndex: 80,
                      padding: '0.35rem',
                    }}
                  >
                    {teachersList
                      .filter((t) => {
                        const q = (editNoteModal.professor || '').trim().replace(/^@/, '').toLowerCase();
                        return (
                          !q ||
                          (t.name || '').toLowerCase().includes(q) ||
                          (t.username || '').toLowerCase().includes(q) ||
                          (t.department || '').toLowerCase().includes(q)
                        );
                      })
                      .map((t) => (
                        <button
                          key={t._id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setEditNoteModal({
                              ...editNoteModal,
                              professor: t.name,
                              assignedTeacher: t._id,
                            });
                            setShowEditProfDropdown(false);
                          }}
                          style={{
                            width: '100%',
                            textAlign: 'left',
                            padding: '0.45rem 0.625rem',
                            borderRadius: '0.5rem',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.5rem',
                            cursor: 'pointer',
                          }}
                        >
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#111827' }}>
                              {t.name} {t.username ? <span style={{ color: '#6B7280', fontWeight: 500 }}>@{t.username}</span> : null}
                            </div>
                            <div style={{ fontSize: '0.6875rem', color: '#6B7280' }}>
                              {t.department || 'Faculty'} • {t.university || 'UniVibe'}
                            </div>
                          </div>
                        </button>
                      ))}
                  </div>
                )}
              </div>

              <div>
                <label className="form-label">Description / Abstract</label>
                <textarea
                  rows="3"
                  value={editNoteModal.description || ''}
                  onChange={(e) => setEditNoteModal({ ...editNoteModal, description: e.target.value })}
                  className="form-input"
                  style={{ resize: 'vertical' }}
                />
              </div>

              <div>
                <label className="form-label">Tags (comma separated)</label>
                <input
                  type="text"
                  value={editNoteModal.tags || ''}
                  onChange={(e) => setEditNoteModal({ ...editNoteModal, tags: e.target.value })}
                  className="form-input"
                />
              </div>

              {/* Replace PDF option */}
              <div>
                <label className="form-label">PDF File Document</label>
                <input
                  type="file"
                  ref={editFileInputRef}
                  accept=".pdf,application/pdf"
                  onChange={(e) => handleFileChange(e, true)}
                  style={{ display: 'none' }}
                />
                <button
                  type="button"
                  onClick={() => editFileInputRef.current?.click()}
                  className="btn btn-secondary"
                  style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: '0.8125rem' }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 18, color: '#DC2626' }}>picture_as_pdf</span>
                  <span>{editNoteModal.fileName || 'Replace PDF File (Optional)'}</span>
                </button>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setEditNoteModal(null)}
                  className="btn btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Update & Resubmit for Audit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Student View Faculty PDF Annotations Modal */}
      {viewAnnotationNote && (
        <PdfAnnotationStudio
          note={viewAnnotationNote}
          onClose={() => setViewAnnotationNote(null)}
          readOnly={true}
          onOpenResubmit={
            String(viewAnnotationNote.author?._id || viewAnnotationNote.author || '') === String(user?._id || '') &&
            !viewAnnotationNote.verified
              ? (n) => {
                  setViewAnnotationNote(null);
                  setEditNoteModal({
                    ...n,
                    tags: Array.isArray(n.tags) ? n.tags.join(', ') : n.tags,
                  });
                }
              : undefined
          }
        />
      )}

      {/* Teacher PDF Markup & Review Studio Modal */}
      {teacherAnnotateNote && (
        <PdfAnnotationStudio
          note={teacherAnnotateNote}
          onClose={() => setTeacherAnnotateNote(null)}
          onSaveRevision={handleTeacherSaveRevision}
          onApprove={(n) => handleVerifyNote(n._id, n.title)}
          readOnly={false}
        />
      )}

      {/* Exact Uploaded PDF Viewer Modal */}
      {viewPdfModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.75)', backdropFilter: 'blur(6px)', zIndex: 999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div className="card anim-fade-in-up" style={{ width: '100%', maxWidth: 1120, height: 'calc(100vh - 32px)', display: 'flex', flexDirection: 'column', backgroundColor: '#FFFFFF', borderRadius: '16px', overflow: 'hidden', padding: 0 }}>
            <div style={{ padding: '0.875rem 1.5rem', backgroundColor: '#0F172A', color: '#FFFFFF', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', minWidth: 0 }}>
                <span className="material-symbols-outlined" style={{ color: '#EF4444', fontSize: 24 }}>picture_as_pdf</span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '1rem', fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {viewPdfModal.note.title}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#94A3B8' }}>
                    {viewPdfModal.note.fileName || 'Study Guide.pdf'} • {viewPdfModal.note.course}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => handleDownload(viewPdfModal.note)}
                  className="btn btn-primary"
                  style={{ fontSize: '0.75rem', padding: '0.35rem 0.75rem' }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 16 }}>download</span>
                  Download PDF
                </button>
                <a
                  href={viewPdfModal.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary"
                  style={{ fontSize: '0.75rem', padding: '0.35rem 0.75rem' }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 16 }}>open_in_new</span>
                  New Tab
                </a>
                <button
                  type="button"
                  onClick={() => {
                    if (viewPdfModal.url?.startsWith('blob:')) URL.revokeObjectURL(viewPdfModal.url);
                    setViewPdfModal(null);
                  }}
                  style={{ background: 'rgba(255,255,255,0.12)', border: 'none', color: '#FFFFFF', borderRadius: 8, padding: 6, cursor: 'pointer', display: 'flex' }}
                >
                  <span className="material-symbols-outlined">close</span>
                </button>
              </div>
            </div>
            <div style={{ flex: 1, backgroundColor: '#475569' }}>
              <iframe
                src={viewPdfModal.url}
                title={viewPdfModal.note.fileName || viewPdfModal.note.title}
                style={{ width: '100%', height: '100%', border: 'none', backgroundColor: '#FFFFFF' }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Share Study Note to Chat Modal */}
      {shareNoteTarget && (
        <SharePostModal
          post={shareNoteTarget}
          postType="note"
          onClose={() => setShareNoteTarget(null)}
          onShared={(person) => showToast(`Shared note with ${person.name} (@${person.username})!`)}
        />
      )}

      {/* Toast */}
      {toastMessage && (
        <div className="toast-container">
          <div className="toast">
            <span className="material-symbols-outlined" style={{ color: '#10B981' }}>check_circle</span>
            <span>{toastMessage}</span>
          </div>
        </div>
      )}
    </div>
  );
}
