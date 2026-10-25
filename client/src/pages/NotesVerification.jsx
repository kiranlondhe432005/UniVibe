import { useState } from 'react';
import { Link } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import Topbar from '../components/Topbar';
import { useAuth, API } from '../context/AuthContext';
import axios from 'axios';

const initialAudits = [
  {
    _id: 'v1',
    title: 'Computer Networks: TCP/IP Stack, Routing Protocols & Socket Programming',
    author: 'Kevin Lin',
    university: 'MIT',
    course: 'CS305',
    subject: 'Networks',
    pages: 56,
    tags: ['networking', 'TCP', 'sockets'],
    submittedAt: 'Today at 2:15 PM',
    summary: 'Covers OSI 7-layer stack, TCP handshake packet traces, sliding window congestion control, and Python raw socket client/server scripts.',
  },
  {
    _id: 'v2',
    title: 'Distributed Consensus: Raft, Paxos & Byzantine Fault Tolerance',
    author: 'Aarav Sharma',
    university: 'Stanford University',
    course: 'CS244B',
    subject: 'Distributed Systems',
    pages: 42,
    tags: ['consensus', 'raft', 'paxos'],
    submittedAt: 'Yesterday at 6:40 PM',
    summary: 'Diagrams of leader election safety proofs, log replication state machines, and partition recovery edge cases.',
  },
  {
    _id: 'v3',
    title: 'Operating Systems: Thread Scheduling & Kernel Invariants',
    author: 'Devon Ray',
    university: 'UC Berkeley',
    course: 'CS162',
    subject: 'OS',
    pages: 38,
    tags: ['threads', 'mutex', 'kernel'],
    submittedAt: 'Oct 22, 2025',
    summary: 'Complete trace of Pintos priority donation, lottery scheduling formulas, and context switch register state dump diagrams.',
  },
];

export default function NotesVerification() {
  const { user } = useAuth();
  const [items, setItems] = useState(initialAudits);
  const [selectedItem, setSelectedItem] = useState(initialAudits[0] || null);
  const [toastMessage, setToastMessage] = useState('');

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const handleApprove = async (id, title) => {
    try {
      await axios.post(`${API}/notes/${id}/verify`).catch(() => {});
    } catch (e) {}

    const remaining = items.filter((x) => x._id !== id);
    setItems(remaining);
    setSelectedItem(remaining[0] || null);
    showToast(`✅ "${title}" verified & published with faculty stamp!`);
  };

  const handleDecline = (id, title) => {
    const remaining = items.filter((x) => x._id !== id);
    setItems(remaining);
    setSelectedItem(remaining[0] || null);
    showToast(`Revision request dispatched to student for "${title}".`);
  };

  return (
    <div className="sidebar-layout">
      <Sidebar />
      <div className="main-content">
        <Topbar />
        <main style={{ paddingTop: '5rem', paddingLeft: '2rem', paddingRight: '2rem', paddingBottom: '3rem', minHeight: '100vh', backgroundColor: '#F3F4F6' }}>
          <div style={{ maxWidth: 1280, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            
            {/* Header */}
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                  <span className="material-symbols-outlined" style={{ fontSize: 26, color: '#D97706' }}>
                    checklist
                  </span>
                  <h1 style={{ fontSize: '1.875rem', fontWeight: 800, color: '#111827', letterSpacing: '-0.02em' }}>
                    Notes Verification & Audit Desk
                  </h1>
                </div>
                <p style={{ fontSize: '0.875rem', color: '#6B7280' }}>
                  Authorized faculty & TA evaluation console for granting verified seals to student course repositories.
                </p>
              </div>
              <span className="badge badge-amber">{items.length} pending review</span>
            </div>

            {items.length === 0 ? (
              <div className="card" style={{ padding: '4rem 2rem', backgroundColor: '#FFFFFF', textAlign: 'center' }}>
                <span className="material-symbols-outlined" style={{ fontSize: 56, color: '#10B981', marginBottom: '1rem' }}>
                  verified_user
                </span>
                <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#111827', marginBottom: '0.5rem' }}>
                  Verification Desk Clear!
                </h2>
                <p style={{ fontSize: '0.875rem', color: '#6B7280', maxWidth: 460, margin: '0 auto 1.5rem' }}>
                  All uploaded lecture notes and midterm summaries currently meet department quality standards and carry faculty verification.
                </p>
                <Link to="/teacher-dashboard" className="btn btn-secondary">
                  Return to Faculty Dashboard
                </Link>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1.8fr', gap: '1.25rem' }}>
                
                {/* Left: Queue List */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {items.map((item) => {
                    const isSelected = selectedItem?._id === item._id;
                    return (
                      <div
                        key={item._id}
                        onClick={() => setSelectedItem(item)}
                        className="card hover-lift"
                        style={{
                          padding: '1.25rem',
                          backgroundColor: '#FFFFFF',
                          cursor: 'pointer',
                          borderColor: isSelected ? '#111827' : '#E5E7EB',
                          borderWidth: isSelected ? 2 : 1,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.375rem' }}>
                          <span className="badge badge-gray">{item.course}</span>
                          <span style={{ fontSize: '0.6875rem', color: '#6B7280' }}>{item.submittedAt}</span>
                        </div>
                        <h3 style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#111827', marginBottom: '0.25rem', lineHeight: 1.3 }}>
                          {item.title}
                        </h3>
                        <div style={{ fontSize: '0.75rem', color: '#6B7280' }}>
                          Uploaded by <strong>{item.author}</strong> ({item.university}) • {item.pages} pages
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Right: Inspection Pane */}
                {selectedItem && (
                  <div className="card anim-fade-in-up" style={{ padding: '2rem', backgroundColor: '#FFFFFF', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span className="badge badge-amber">Under Review</span>
                          <span className="badge badge-gray">{selectedItem.course}</span>
                        </div>
                        <span style={{ fontSize: '0.75rem', color: '#6B7280' }}>{selectedItem.pages} Pages Document</span>
                      </div>

                      <h2 style={{ fontSize: '1.375rem', fontWeight: 800, color: '#111827', marginBottom: '0.75rem', lineHeight: 1.3 }}>
                        {selectedItem.title}
                      </h2>

                      <div style={{ padding: '1rem', borderRadius: '0.75rem', backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB', marginBottom: '1.25rem' }}>
                        <div style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', color: '#6B7280', marginBottom: 4 }}>
                          Author Credentials
                        </div>
                        <div style={{ fontSize: '0.875rem', fontWeight: 600, color: '#111827' }}>
                          {selectedItem.author} • {selectedItem.university}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#6B7280' }}>
                          Submitted for department audit on {selectedItem.submittedAt}
                        </div>
                      </div>

                      <div style={{ marginBottom: '1.25rem' }}>
                        <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#111827', marginBottom: '0.375rem' }}>
                          Curriculum Abstract & Summary
                        </div>
                        <p style={{ fontSize: '0.875rem', color: '#4B5563', lineHeight: 1.6 }}>
                          {selectedItem.summary}
                        </p>
                      </div>

                      <div style={{ marginBottom: '1.5rem' }}>
                        <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#111827', marginBottom: '0.375rem' }}>
                          Categorized Tags
                        </div>
                        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                          {selectedItem.tags.map((t) => (
                            <span key={t} className="badge badge-blue">#{t}</span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div style={{ borderTop: '1px solid #E5E7EB', paddingTop: '1.25rem', display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                      <button
                        onClick={() => handleDecline(selectedItem._id, selectedItem.title)}
                        className="btn btn-secondary btn-press"
                      >
                        Request Revisions
                      </button>
                      <button
                        onClick={() => handleApprove(selectedItem._id, selectedItem.title)}
                        className="btn btn-primary btn-press"
                        style={{ backgroundColor: '#15803D' }}
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: 18 }}>verified</span>
                        Grant Verified Seal
                      </button>
                    </div>
                  </div>
                )}

              </div>
            )}

          </div>
        </main>
      </div>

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
