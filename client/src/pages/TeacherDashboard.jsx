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

export default function TeacherDashboard() {
  const { user, awardVerifiedNoteXp } = useAuth();
  const { socket, connected } = useSocket();
  const initialQueue = user?._id ? getCachedAuditQueue(user._id) : null;
  const [pendingQueue, setPendingQueue] = useState(() => initialQueue?.pendingNotes || []);
  const [verifiedCount, setVerifiedCount] = useState(() => initialQueue?.verifiedCount || 0);
  const [loadingQueue, setLoadingQueue] = useState(() => !initialQueue);
  const [annotateNote, setAnnotateNote] = useState(null); // Active note for PDF Annotation Studio
  const [toastMessage, setToastMessage] = useState('');

  const refreshQueue = useCallback(async (force = false) => {
    const uid = user?._id;
    if (!uid || !isAuthorizedForUser(uid)) {
      setLoadingQueue(false);
      return;
    }

    const cached = getCachedAuditQueue(uid);
    if (cached) {
      setPendingQueue(cached.pendingNotes);
      setVerifiedCount(cached.verifiedCount);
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
        return null;
      });
      if (payload) {
        setPendingQueue(payload.pendingNotes);
        setVerifiedCount(payload.verifiedCount);
        setCachedAuditQueue(uid, payload, { markSessionSynced: true });
      }
    } catch (err) {
      if (!err?.response && !cached) {
        const local = getStoredNotes();
        setPendingQueue(getPendingAuditNotes(local, user?._id));
        setVerifiedCount(local.filter((n) => n.verified).length);
      }
    } finally {
      setLoadingQueue(false);
    }
  }, [user?._id, connected]);

  useEffect(() => {
    refreshQueue(false);
  }, [refreshQueue]);

  // Real-time queue updates when a student submits or updates a note assigned to this teacher
  useEffect(() => {
    if (!socket) return;
    const handleAuditUpdate = ({ action, note } = {}) => {
      if (!note?._id) {
        refreshQueue();
        return;
      }
      if (action === 'verified') {
        setPendingQueue((prev) => prev.filter((n) => String(n._id) !== String(note._id)));
        setVerifiedCount((c) => c + 1);
      } else {
        setPendingQueue((prev) => {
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

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3500);
  };

  // Teacher Approve (Accept)
  const handleVerify = async (noteOrId, maybeTitle) => {
    const id = typeof noteOrId === 'object' ? noteOrId._id : noteOrId;
    const targetNote = pendingQueue.find((n) => String(n._id) === String(id)) || (typeof noteOrId === 'object' ? noteOrId : null);
    const title = targetNote?.title || maybeTitle || 'Document';
    const shouldAwardXp = Boolean(targetNote && !targetNote.verified && !targetNote.xpAwarded);

    setPendingQueue((prev) => {
      const next = prev.filter((item) => String(item._id) !== String(id));
      if (user?._id) {
        const cur = getCachedAuditQueue(user._id);
        setCachedAuditQueue(
          user._id,
          { pendingNotes: next, verifiedCount: (cur?.verifiedCount ?? verifiedCount) + 1 },
          { markSessionSynced: true }
        );
      }
      return next;
    });
    setVerifiedCount((c) => c + 1);
    if (user?._id && targetNote) {
      upsertCachedNote(user._id, {
        ...targetNote,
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

    if (shouldAwardXp && targetNote?.author) {
      awardVerifiedNoteXp(targetNote.author, 10);
    }

    await axios.post(`${API}/notes/${id}/verify`).catch(() => {});

    if (annotateNote && String(annotateNote._id) === String(id)) {
      setAnnotateNote(null);
    }

    showToast(`✅ "${title}" verified & granted faculty seal${shouldAwardXp ? ' (+10 XP awarded to author)' : ''}!`);
  };

  // Teacher Save Revision with PDF Markup & Annotations
  const handleSaveRevisionMarkup = async ({ reason, annotations, annotatedPreview }) => {
    if (!annotateNote) return;

    const id = annotateNote._id;
    const title = annotateNote.title;
    const feedbackText = reason.trim() || 'Please correct the circled mistakes and resubmit.';

    setPendingQueue((prev) =>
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

    showToast(`⚠️ Revision with PDF markup dispatched to student for "${title}".`);
    setAnnotateNote(null);
  };

  return (
    <div className="sidebar-layout">
      <Sidebar />
      <div className="main-content">
        <Topbar />
        <main className="uv-main">
          <div className="uv-page-inner" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            
            {/* Header banner */}
            <div className="card anim-fade-in-up" style={{ padding: '2rem', backgroundColor: '#FFFFFF' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', marginBottom: '1.25rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <div style={{ width: 44, height: 44, borderRadius: '0.75rem', backgroundColor: '#FEF3C7', color: '#B45309', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <span className="material-symbols-outlined" style={{ fontSize: 26, fontVariationSettings: "'FILL' 1" }}>
                      history_edu
                    </span>
                  </div>
                  <div>
                    <span className="badge badge-amber" style={{ marginBottom: 4 }}>
                      FACULTY PORTAL • {user?.university || 'MIT'}
                    </span>
                    <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: '#111827', letterSpacing: '-0.02em' }}>
                      Welcome, {user?.name || 'Prof. Arjun Mehta'} 🏛️
                    </h1>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <Link to="/notes-verification" className="btn btn-primary btn-press">
                    <span className="material-symbols-outlined" style={{ fontSize: 18 }}>checklist</span>
                    Audit Full Desk ({pendingQueue.length})
                  </Link>
                </div>
              </div>

              {/* Stats overview */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
                {[
                  { label: 'Pending Audit', val: pendingQueue.length, icon: 'pending_actions', color: '#B45309', bg: '#FEF3C7' },
                  { label: 'Verified Vaults', val: verifiedCount, icon: 'verified', color: '#15803D', bg: '#DCFCE7' },
                  { label: 'Student Inquiries', val: user?.discussionsCount || '12', icon: 'forum', color: '#2563EB', bg: '#EFF6FF' },
                  { label: 'Active Courses', val: '4', icon: 'auto_stories', color: '#7C3AED', bg: '#EDE9FE' },
                ].map((s) => (
                  <div key={s.label} style={{ padding: '1rem', borderRadius: '0.75rem', backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB', display: 'flex', alignItems: 'center', gap: '0.875rem' }}>
                    <div style={{ width: 42, height: 42, borderRadius: '0.625rem', backgroundColor: s.bg, color: s.color, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <span className="material-symbols-outlined">{s.icon}</span>
                    </div>
                    <div>
                      <div style={{ fontSize: '1.375rem', fontWeight: 800, color: '#111827', lineHeight: 1.1 }}>{s.val}</div>
                      <div style={{ fontSize: '0.75rem', color: '#6B7280' }}>{s.label}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Verification Queue - Fully-fledged PDF Preview & Annotation */}
            <div className="card anim-fade-in-up delay-1" style={{ padding: '2rem', backgroundColor: '#FFFFFF' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', marginBottom: '1.25rem' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span className="material-symbols-outlined" style={{ color: '#D97706', fontSize: 24 }}>draw</span>
                    <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#111827' }}>
                      Student Study Guides Pending Audit & PDF Markup
                    </h2>
                  </div>
                  <p style={{ fontSize: '0.8125rem', color: '#6B7280', margin: '2px 0 0' }}>
                    Fully-fledged preview: Click &ldquo;Audit & Markup PDF&rdquo; to open the document, circle/box mistakes with annotation tools, and return marked revisions to students.
                  </p>
                </div>
                <span className="badge badge-amber">{pendingQueue.length} Awaiting Faculty Review</span>
              </div>

              {loadingQueue ? (
                <div style={{ padding: '3rem 1rem', textAlign: 'center', backgroundColor: '#F9FAFB', borderRadius: '0.75rem', border: '1px dashed #E5E7EB' }}>
                  <div className="spinner" style={{ margin: '0 auto 0.75rem' }} />
                  <div style={{ fontSize: '0.875rem', fontWeight: 600, color: '#6B7280' }}>Loading assigned verification queue...</div>
                </div>
              ) : pendingQueue.length === 0 ? (
                <div style={{ padding: '3rem 1rem', textAlign: 'center', backgroundColor: '#F9FAFB', borderRadius: '0.75rem', border: '1px dashed #E5E7EB' }}>
                  <span className="material-symbols-outlined" style={{ fontSize: 44, color: '#10B981', marginBottom: '0.5rem' }}>
                    task_alt
                  </span>
                  <div style={{ fontSize: '1.125rem', fontWeight: 700, color: '#111827' }}>All Student Notes Verified!</div>
                  <p style={{ fontSize: '0.8125rem', color: '#6B7280', maxWidth: 420, margin: '0.25rem auto 1rem' }}>
                    No pending student uploads. Any new submissions will appear here for PDF preview, annotation, and verification.
                  </p>
                  <Link to="/notes" className="btn btn-secondary">
                    View Published Notes Vault
                  </Link>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  {pendingQueue.map((item) => (
                    <div
                      key={item._id}
                      style={{
                        padding: '1.25rem',
                        borderRadius: '0.75rem',
                        border: '1px solid #E5E7EB',
                        backgroundColor: '#FFFFFF',
                        display: 'flex',
                        flexWrap: 'wrap',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '1rem',
                        transition: 'box-shadow 0.15s ease',
                      }}
                      className="hover-lift"
                    >
                      <div style={{ flex: 1, minWidth: 280 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: 4 }}>
                          <span className="badge badge-gray">{item.course}</span>
                          <span className="badge badge-amber">
                            {item.status === 'rejected' ? 'Revision Pending' : 'Pending Review'}
                          </span>
                          {item.annotations && item.annotations.length > 0 && (
                            <span className="badge badge-blue">
                              {item.annotations.length} Markup Annotations
                            </span>
                          )}
                        </div>

                        <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#111827', margin: '0 0 0.25rem', lineHeight: 1.3 }}>
                          {item.title}
                        </h3>

                        <div style={{ fontSize: '0.75rem', color: '#6B7280', display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                          <span>By <strong>{item.author?.name || item.author || 'Student'}</strong> ({item.author?.university || item.university || 'Campus'})</span>
                          {item.fileSize && <span>• Size: {item.fileSize}</span>}
                        </div>

                        {/* PDF attachment indicator */}
                        <div
                          onClick={() => setAnnotateNote(item)}
                          style={{
                            marginTop: '0.5rem',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.375rem',
                            padding: '0.2rem 0.5rem',
                            borderRadius: '4px',
                            backgroundColor: '#EFF6FF',
                            color: '#2563EB',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                          title="Click to open full PDF preview and markup studio"
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: 15, color: '#DC2626' }}>picture_as_pdf</span>
                          <span>{item.fileName || 'Attached_Study_Guide.pdf'}</span>
                          <span style={{ textDecoration: 'underline', marginLeft: 4 }}>Open PDF Studio →</span>
                        </div>
                      </div>

                      {/* Action buttons (Notice: Old metadata Edit button removed!) */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        
                        {/* Audit & PDF Markup Studio button */}
                        <button
                          onClick={() => setAnnotateNote(item)}
                          className="btn btn-secondary btn-press"
                          style={{ fontSize: '0.75rem', height: 36, padding: '0 0.875rem', borderColor: '#FCA5A5', color: '#DC2626', fontWeight: 700 }}
                          title="Open fully-fledged PDF view and mark mistakes with circle, square, or underline"
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: 16 }}>draw</span>
                          Audit & Markup PDF
                        </button>

                        {/* Approve button */}
                        <button
                          onClick={() => handleVerify(item._id, item.title, item.author)}
                          className="btn btn-primary btn-press"
                          style={{ fontSize: '0.75rem', height: 36, padding: '0 0.875rem', backgroundColor: '#15803D' }}
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: 16 }}>verified</span>
                          Accept & Verify
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Syllabi and Q&A desk */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem' }}>
              <div className="card anim-fade-in-up delay-2" style={{ padding: '1.5rem', backgroundColor: '#FFFFFF' }}>
                <h3 style={{ fontSize: '1.0625rem', fontWeight: 700, marginBottom: '0.5rem' }}>Department Course Syllabi</h3>
                <p style={{ fontSize: '0.8125rem', color: '#6B7280', marginBottom: '1rem' }}>
                  Manage reference materials and sample exam archives for your active courses.
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {['CS204: Algorithms & Dynamic Programming', 'CS301: Database Management Systems', 'CS210: Operating Systems & Virtual Memory'].map((c) => (
                    <div key={c} style={{ padding: '0.75rem', borderRadius: '0.5rem', backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8125rem', fontWeight: 600 }}>
                      <span>{c}</span>
                      <span className="badge badge-green">Live</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="card anim-fade-in-up delay-3" style={{ padding: '1.5rem', backgroundColor: '#FFFFFF' }}>
                <h3 style={{ fontSize: '1.0625rem', fontWeight: 700, marginBottom: '0.5rem' }}>Student Discussion Spotlight</h3>
                <p style={{ fontSize: '0.8125rem', color: '#6B7280', marginBottom: '1rem' }}>
                  Questions tagged with your department that have reached top upvotes this week.
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <div style={{ padding: '0.75rem', borderRadius: '0.5rem', backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB' }}>
                    <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#111827', marginBottom: 2 }}>
                      Does Dijkstra handle negative edge weights with cycle constraints?
                    </div>
                    <span style={{ fontSize: '0.6875rem', color: '#6B7280' }}>CS204 • 8 student replies</span>
                  </div>
                  <Link to="/discussions" className="btn btn-secondary btn-press" style={{ width: '100%', marginTop: '0.5rem', fontSize: '0.8125rem' }}>
                    Open Faculty Q&A Desk →
                  </Link>
                </div>
              </div>
            </div>

          </div>
        </main>
      </div>

      {/* PDF Full-Fledged Preview & Annotation Studio Modal */}
      {annotateNote && (
        <PdfAnnotationStudio
          note={annotateNote}
          onClose={() => setAnnotateNote(null)}
          onSaveRevision={handleSaveRevisionMarkup}
          onApprove={handleVerify}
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
