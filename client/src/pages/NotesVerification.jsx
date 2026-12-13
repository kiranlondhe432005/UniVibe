import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import Topbar from '../components/Topbar';
import { useAuth, API } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import axios from 'axios';
import { getStoredNotes, saveStoredNotes, getPendingAuditNotes } from '../data/notesStore';
import {
  isAuthorizedForUser,
  isCacheFresh,
  dedupeRequest,
  getCachedAuditQueue,
  setCachedAuditQueue,
  upsertCachedNote,
} from '../utils/authCache';
import PdfAnnotationStudio from '../components/PdfAnnotationStudio';

export default function NotesVerification() {
  const { user, awardVerifiedNoteXp } = useAuth();
  const { socket, connected } = useSocket();
  const initialQueue = user?._id ? getCachedAuditQueue(user._id) : null;
  const [pendingNotes, setPendingNotes] = useState(() => initialQueue?.pendingNotes || []);
  const [loadingQueue, setLoadingQueue] = useState(() => !initialQueue);
  const [selectedId, setSelectedId] = useState(null);
  const [annotateNote, setAnnotateNote] = useState(null);
  const [toastMessage, setToastMessage] = useState('');

  const refreshQueue = useCallback(async (force = false) => {
    const uid = user?._id;
    if (!uid || !isAuthorizedForUser(uid)) {
      setLoadingQueue(false);
      return;
    }

    const cached = getCachedAuditQueue(uid);
    if (cached) {
      setPendingNotes(cached.pendingNotes);
      setLoadingQueue(false);
      if (!force && isCacheFresh(uid, 'auditQueue') && connected) {
        return;
      }
    }

    try {
      const payload = await dedupeRequest(`${uid}:auditQueue`, async () => {
        const r = await axios.get(`${API}/notes/audit-queue`);
        if (Array.isArray(r.data?.pendingNotes)) {
          return { pendingNotes: r.data.pendingNotes, verifiedCount: Number(r.data.verifiedCount || 0) };
        }
        if (Array.isArray(r.data)) {
          return { pendingNotes: r.data, verifiedCount: 0 };
        }
        return null;
      });
      if (payload) {
        setPendingNotes(payload.pendingNotes);
        setCachedAuditQueue(uid, payload, { markSessionSynced: true });
      }
    } catch (err) {
      if (!err?.response && !cached) {
        setPendingNotes(getPendingAuditNotes(getStoredNotes(), user?._id));
      }
    } finally {
      setLoadingQueue(false);
    }
  }, [user?._id, connected]);

  useEffect(() => {
    refreshQueue(false);
  }, [refreshQueue]);

  // Real-time updates when a student sends or updates a note assigned to this teacher
  useEffect(() => {
    if (!socket) return;
    const handleAuditUpdate = ({ action, note } = {}) => {
      if (!note?._id) {
        refreshQueue();
        return;
      }
      if (action === 'verified') {
        setPendingNotes((prev) => prev.filter((n) => String(n._id) !== String(note._id)));
      } else {
        setPendingNotes((prev) => {
          const exists = prev.some((n) => String(n._id) === String(note._id));
          return exists
            ? prev.map((n) => (String(n._id) === String(note._id) ? note : n))
            : [note, ...prev];
        });
      }
    };
    socket.on('note:audit_updated', handleAuditUpdate);
    return () => {
      socket.off('note:audit_updated', handleAuditUpdate);
    };
  }, [socket, refreshQueue]);

  const activeNote = pendingNotes.find((n) => n._id === selectedId) || pendingNotes[0] || null;

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3500);
  };

  // Approve & Verify
  const handleApprove = async (noteOrId) => {
    const id = typeof noteOrId === 'object' ? noteOrId._id : noteOrId;
    const note = pendingNotes.find((n) => String(n._id) === String(id));
    const title = note?.title || 'Document';
    const shouldAwardXp = Boolean(note && !note.verified && !note.xpAwarded);

    setPendingNotes((prev) => {
      const next = prev.filter((item) => String(item._id) !== String(id));
      if (user?._id) {
        const cur = getCachedAuditQueue(user._id);
        setCachedAuditQueue(
          user._id,
          { pendingNotes: next, verifiedCount: (cur?.verifiedCount || 0) + 1 },
          { markSessionSynced: true }
        );
      }
      return next;
    });

    if (user?._id && note) {
      upsertCachedNote(user._id, {
        ...note,
        verified: true,
        status: 'approved',
        reviewFeedback: '',
        xpAwarded: true,
      });
    }

    const cached = getStoredNotes().map((item) =>
      String(item._id) === String(id)
        ? { ...item, verified: true, status: 'approved', reviewFeedback: '', xpAwarded: true }
        : item
    );
    saveStoredNotes(cached);

    if (shouldAwardXp && note?.author) {
      awardVerifiedNoteXp(note.author, 10);
    }

    await axios.post(`${API}/notes/${id}/verify`).catch(() => {});

    if (annotateNote && String(annotateNote._id) === String(id)) {
      setAnnotateNote(null);
    }

    showToast(`✅ "${title}" verified${shouldAwardXp ? ' (+10 XP awarded to author)' : ''} and published to public vault!`);
  };

  // Save Revision with PDF Markup
  const handleSaveRevisionMarkup = async ({ reason, annotations, annotatedPreview }) => {
    if (!annotateNote) return;

    const id = annotateNote._id;
    const title = annotateNote.title;
    const feedbackText = reason.trim() || 'Please correct the circled mistakes and resubmit.';

    setPendingNotes((prev) =>
      prev.map((item) =>
        String(item._id) === String(id)
          ? {
              ...item,
              verified: false,
              status: 'rejected',
              reviewFeedback: feedbackText,
              annotations: annotations || [],
            }
          : item
      )
    );

    await axios
      .post(`${API}/notes/${id}/reject`, {
        reason: feedbackText,
        annotations,
        annotatedPreview,
      })
      .catch(() => {});

    showToast(`⚠️ Revision with markup dispatched to student for "${title}".`);
    setAnnotateNote(null);
  };

  return (
    <div className="sidebar-layout">
      <Sidebar />
      <div className="main-content">
        <Topbar />
        <main className="uv-main">
          <div className="uv-page-inner" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            
            {/* Header */}
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                  <span className="material-symbols-outlined" style={{ fontSize: 26, color: '#D97706' }}>
                    checklist
                  </span>
                  <h1 style={{ fontSize: '1.875rem', fontWeight: 800, color: '#111827', letterSpacing: '-0.02em' }}>
                    Notes Verification & PDF Annotation Desk
                  </h1>
                </div>
                <p style={{ fontSize: '0.875rem', color: '#6B7280' }}>
                  Fully-fledged faculty console: Inspect uploaded PDFs, mark mistakes with circle, square, underline, and send visual revisions.
                </p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <span className="badge badge-amber" style={{ fontSize: '0.8125rem', padding: '0.35rem 0.75rem' }}>
                  {pendingNotes.length} Pending Review
                </span>
                <Link to="/teacher-dashboard" className="btn btn-secondary btn-press" style={{ fontSize: '0.8125rem' }}>
                  <span className="material-symbols-outlined" style={{ fontSize: 16 }}>arrow_back</span>
                  Teacher Dashboard
                </Link>
              </div>
            </div>

            {loadingQueue ? (
              <div className="card" style={{ padding: '3.5rem 2rem', backgroundColor: '#FFFFFF', textAlign: 'center' }}>
                <div className="spinner" style={{ margin: '0 auto 0.75rem' }} />
                <div style={{ fontSize: '0.875rem', fontWeight: 600, color: '#6B7280' }}>
                  Loading your verification queue...
                </div>
              </div>
            ) : pendingNotes.length === 0 ? (
              <div className="card anim-fade-in-up" style={{ padding: '4rem 2rem', backgroundColor: '#FFFFFF', textAlign: 'center' }}>
                <span className="material-symbols-outlined" style={{ fontSize: 56, color: '#10B981', marginBottom: '1rem' }}>
                  verified_user
                </span>
                <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#111827', marginBottom: '0.5rem' }}>
                  Verification Desk Clear!
                </h2>
                <p style={{ fontSize: '0.875rem', color: '#6B7280', maxWidth: 460, margin: '0 auto 1.5rem' }}>
                  All uploaded lecture notes and midterm summaries currently meet department quality standards and carry faculty verification seals.
                </p>
                <div style={{ display: 'flex', justifyContent: 'center', gap: '1rem' }}>
                  <Link to="/notes" className="btn btn-primary">
                    View Public Notes Vault
                  </Link>
                  <Link to="/teacher-dashboard" className="btn btn-secondary">
                    Back to Dashboard
                  </Link>
                </div>
              </div>
            ) : (
              <div className="uv-grid-audit">
                
                {/* Left: Queue List */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#6B7280', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Submissions Awaiting Verification ({pendingNotes.length})
                  </div>
                  {pendingNotes.map((item) => {
                    const isSelected = activeNote?._id === item._id;
                    const authorName = item.author?.name || item.author || 'Anonymous Student';
                    const universityName = item.author?.university || item.university || 'UniVibe';
                    return (
                      <div
                        key={item._id}
                        onClick={() => setSelectedId(item._id)}
                        className="card hover-lift"
                        style={{
                          padding: '1.25rem',
                          backgroundColor: '#FFFFFF',
                          cursor: 'pointer',
                          borderColor: isSelected ? '#111827' : '#E5E7EB',
                          borderWidth: isSelected ? 2 : 1,
                          boxShadow: isSelected ? '0 4px 12px rgba(0,0,0,0.06)' : 'none',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.375rem' }}>
                          <span className="badge badge-amber" style={{ fontSize: '0.6875rem' }}>
                            {item.status === 'rejected' ? 'Revision Needed' : 'Under Review'}
                          </span>
                          <span style={{ fontSize: '0.6875rem', color: '#6B7280' }}>
                            {item.course || 'Elective'}
                          </span>
                        </div>
                        <h3 style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#111827', marginBottom: '0.25rem', lineHeight: 1.3 }}>
                          {item.title}
                        </h3>
                        <div style={{ fontSize: '0.75rem', color: '#6B7280', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span>By <strong>{authorName}</strong> ({universityName})</span>
                        </div>
                        {item.fileName && (
                          <div style={{ marginTop: '0.5rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.6875rem', color: '#2563EB', backgroundColor: '#EFF6FF', padding: '0.2rem 0.5rem', borderRadius: '4px' }}>
                            <span className="material-symbols-outlined" style={{ fontSize: 13, color: '#DC2626' }}>picture_as_pdf</span>
                            {item.fileName} ({item.fileSize || 'PDF'})
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Right: Inspection Pane */}
                {activeNote && (
                  <div className="card anim-fade-in-up" style={{ padding: '2rem', backgroundColor: '#FFFFFF', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span className="badge badge-amber">Awaiting Approval</span>
                          <span className="badge badge-gray">{activeNote.course}</span>
                          <span className="badge badge-gray">{activeNote.subject}</span>
                        </div>
                        <span style={{ fontSize: '0.75rem', color: '#6B7280' }}>
                          {activeNote.fileSize || 'PDF Document'}
                        </span>
                      </div>

                      <h2 style={{ fontSize: '1.375rem', fontWeight: 800, color: '#111827', marginBottom: '0.75rem', lineHeight: 1.3 }}>
                        {activeNote.title}
                      </h2>

                      {/* Author Card */}
                      <div style={{ padding: '1rem', borderRadius: '0.75rem', backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB', marginBottom: '1.25rem' }}>
                        <div style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', color: '#6B7280', marginBottom: 4 }}>
                          Author Credentials & University
                        </div>
                        <div style={{ fontSize: '0.875rem', fontWeight: 600, color: '#111827' }}>
                          {activeNote.author?.name || activeNote.author || 'Student'} • {activeNote.author?.university || activeNote.university || 'Campus'}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#6B7280', marginTop: 2 }}>
                          Professor: {activeNote.professor || 'Department Faculty'}
                        </div>
                      </div>

                      {/* Abstract */}
                      <div style={{ marginBottom: '1.25rem' }}>
                        <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#111827', marginBottom: '0.375rem' }}>
                          Curriculum Abstract & Summary
                        </div>
                        <p style={{ fontSize: '0.875rem', color: '#4B5563', lineHeight: 1.6 }}>
                          {activeNote.description || 'No description provided by the author.'}
                        </p>
                      </div>

                      {/* PDF Attachment preview banner */}
                      <div style={{ padding: '1rem', borderRadius: '0.75rem', backgroundColor: '#EFF6FF', border: '1px solid #BFDBFE', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                          <span className="material-symbols-outlined" style={{ fontSize: 32, color: '#DC2626' }}>
                            picture_as_pdf
                          </span>
                          <div>
                            <div style={{ fontSize: '0.875rem', fontWeight: 700, color: '#1E3A8A' }}>
                              {activeNote.fileName || `${activeNote.title.substring(0, 25)}.pdf`}
                            </div>
                            <div style={{ fontSize: '0.75rem', color: '#60A5FA' }}>
                              Size: {activeNote.fileSize || 'PDF Document'} • Attached for verification
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setAnnotateNote(activeNote)}
                          className="btn btn-secondary btn-press"
                          style={{ fontSize: '0.8125rem', borderColor: '#BFDBFE', color: '#1E40AF', fontWeight: 700 }}
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: 16 }}>draw</span>
                          Open in PDF Studio
                        </button>
                      </div>

                      {/* Categorized tags */}
                      {activeNote.tags && activeNote.tags.length > 0 && (
                        <div style={{ marginBottom: '1.5rem' }}>
                          <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#111827', marginBottom: '0.375rem' }}>
                            Categorized Tags
                          </div>
                          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                            {activeNote.tags.map((t) => (
                              <span key={t} className="badge badge-blue">#{t}</span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Actions toolbar (Notice: Old metadata Edit Details button removed!) */}
                    <div style={{ borderTop: '1px solid #E5E7EB', paddingTop: '1.25rem', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
                      <button
                        type="button"
                        onClick={() => setAnnotateNote(activeNote)}
                        className="btn btn-primary btn-press"
                        style={{ fontSize: '0.8125rem', backgroundColor: '#DC2626' }}
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: 16 }}>draw</span>
                        Audit & Markup PDF
                      </button>

                      <div style={{ display: 'flex', gap: '0.75rem' }}>
                        <button
                          type="button"
                          onClick={() => handleApprove(activeNote)}
                          className="btn btn-primary btn-press"
                          style={{ backgroundColor: '#15803D' }}
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: 18 }}>verified</span>
                          Accept & Verify
                        </button>
                      </div>
                    </div>
                  </div>
                )}

              </div>
            )}

          </div>
        </main>
      </div>

      {/* Full-Fledged PDF Review & Annotation Studio Modal */}
      {annotateNote && (
        <PdfAnnotationStudio
          note={annotateNote}
          onClose={() => setAnnotateNote(null)}
          onSaveRevision={handleSaveRevisionMarkup}
          onApprove={handleApprove}
          readOnly={false}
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
