import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import Topbar from '../components/Topbar';
import { useAuth, API } from '../context/AuthContext';
import axios from 'axios';

const initialQueue = [
  {
    _id: 'q1',
    title: 'Computer Networks: TCP/IP Stack, Routing Protocols & Socket Programming',
    author: { name: 'Kevin Lin', university: 'MIT' },
    course: 'CS305',
    subject: 'Networks',
    pages: 56,
    submittedAt: 'Today, 2:15 PM',
    status: 'pending',
  },
  {
    _id: 'q2',
    title: 'Distributed Consensus: Raft, Paxos & Byzantine Fault Tolerance',
    author: { name: 'Aarav Sharma', university: 'Stanford University' },
    course: 'CS244B',
    subject: 'Distributed Systems',
    pages: 42,
    submittedAt: 'Yesterday, 6:40 PM',
    status: 'pending',
  },
  {
    _id: 'q3',
    title: 'Compiler Design: LLVM IR, Lexical Parsing & AST Optimization Rules',
    author: { name: 'Devon Ray', university: 'UC Berkeley' },
    course: 'CS164',
    subject: 'Compilers',
    pages: 68,
    submittedAt: '2 days ago',
    status: 'pending',
  },
];

export default function TeacherDashboard() {
  const { user } = useAuth();
  const [queue, setQueue] = useState(initialQueue);
  const [toastMessage, setToastMessage] = useState('');

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const handleVerify = async (id, title) => {
    try {
      await axios.post(`${API}/notes/${id}/verify`).catch(() => {});
    } catch (e) {}
    setQueue(queue.filter((item) => item._id !== id));
    showToast(`✅ "${title}" verified & granted faculty seal!`);
  };

  const handleReject = (id, title) => {
    setQueue(queue.filter((item) => item._id !== id));
    showToast(`Revision requested for "${title}"`);
  };

  return (
    <div className="sidebar-layout">
      <Sidebar />
      <div className="main-content">
        <Topbar />
        <main style={{ paddingTop: '5rem', paddingLeft: '2rem', paddingRight: '2rem', paddingBottom: '3rem', minHeight: '100vh', backgroundColor: '#F3F4F6' }}>
          <div style={{ maxWidth: 1280, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            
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
                    Audit Full Queue ({queue.length})
                  </Link>
                </div>
              </div>

              {/* Stats overview */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
                {[
                  { label: 'Pending Audit', val: queue.length, icon: 'pending_actions', color: '#B45309', bg: '#FEF3C7' },
                  { label: 'Verified Vaults', val: '128', icon: 'verified', color: '#15803D', bg: '#DCFCE7' },
                  { label: 'Student Inquiries', val: '42', icon: 'forum', color: '#2563EB', bg: '#EFF6FF' },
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

            {/* Verification Queue Section */}
            <div className="card anim-fade-in-up delay-1" style={{ padding: '1.5rem', backgroundColor: '#FFFFFF' }}>
              <div className="section-header">
                <div>
                  <h2 className="section-title">Pending Student Submissions Awaiting Audit</h2>
                  <p style={{ fontSize: '0.8125rem', color: '#6B7280' }}>
                    Verify academic accuracy, completeness, and adherence to collegiate course syllabi.
                  </p>
                </div>
                <span className="badge badge-amber">{queue.length} in queue</span>
              </div>

              {queue.length === 0 ? (
                <div className="empty-state">
                  <span className="material-symbols-outlined" style={{ fontSize: 48, color: '#10B981' }}>check_circle</span>
                  <div style={{ fontWeight: 700, color: '#111827' }}>Queue is completely up to date!</div>
                  <div style={{ fontSize: '0.8125rem' }}>All submitted student notes have been reviewed.</div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
                  {queue.map((item) => (
                    <div
                      key={item._id}
                      style={{
                        padding: '1.25rem',
                        borderRadius: '0.75rem',
                        border: '1px solid #E5E7EB',
                        backgroundColor: '#F9FAFB',
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '1rem',
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 280 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.375rem' }}>
                          <span className="badge badge-gray">{item.course}</span>
                          <span style={{ fontSize: '0.75rem', color: '#6B7280' }}>
                            by <strong>{item.author.name}</strong> ({item.author.university}) • {item.pages} pages • {item.submittedAt}
                          </span>
                        </div>
                        <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#111827', marginBottom: '0.25rem' }}>
                          {item.title}
                        </h3>
                        <span style={{ fontSize: '0.75rem', color: '#6B7280' }}>Subject Area: {item.subject}</span>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <button
                          onClick={() => handleReject(item._id, item.title)}
                          className="btn btn-secondary btn-press"
                          style={{ fontSize: '0.8125rem' }}
                        >
                          Request Revision
                        </button>
                        <button
                          onClick={() => handleVerify(item._id, item.title)}
                          className="btn btn-primary btn-press"
                          style={{ fontSize: '0.8125rem', backgroundColor: '#15803D' }}
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: 18 }}>verified</span>
                          Approve & Issue Seal
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Faculty Quick Shortcuts */}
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
