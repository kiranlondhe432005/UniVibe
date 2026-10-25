import { useState, useEffect } from 'react';
import Sidebar from '../components/Sidebar';
import Topbar from '../components/Topbar';
import { useAuth, API } from '../context/AuthContext';
import axios from 'axios';

const defaultNotes = [
  {
    _id: 'n1',
    title: 'Data Structures & Algorithms Vault: Graph Algorithms & Dynamic Programming',
    description: 'Complete set of annotated dynamic programming trees, BFS/DFS proofs, and Midterm review recaps.',
    course: 'CS204',
    subject: 'Algorithms',
    university: 'Stanford University',
    professor: 'Prof. Leiserson',
    downloads: 4210,
    rating: 4.9,
    ratingCount: 342,
    verified: true,
    pages: 64,
    tags: ['algorithms', 'graphs', 'DP'],
  },
  {
    _id: 'n2',
    title: 'Database Management Systems: B+ Trees, Indexing & Normalization Cheatsheet',
    description: 'Stanford DB systems condensed notes with SQL optimization rules and query planning diagrams.',
    course: 'CS301',
    subject: 'Databases',
    university: 'Stanford University',
    professor: 'Dr. Widom',
    downloads: 2940,
    rating: 4.8,
    ratingCount: 218,
    verified: true,
    pages: 48,
    tags: ['databases', 'SQL', 'B-trees'],
  },
  {
    _id: 'n3',
    title: 'Operating Systems: Concurrency, Semaphores & Virtual Memory Illustrated',
    description: 'UC Berkeley complete diagrammatic memory paging breakdowns with annotated diagrams.',
    course: 'CS210',
    subject: 'Operating Systems',
    university: 'UC Berkeley',
    professor: 'Prof. Patterson',
    downloads: 3820,
    rating: 4.95,
    ratingCount: 401,
    verified: true,
    pages: 72,
    tags: ['OS', 'memory', 'concurrency'],
  },
  {
    _id: 'n4',
    title: 'Machine Learning Fundamentals: Neural Networks, Backprop & Loss Functions',
    description: 'Visual walkthrough of gradient descent, activation functions and CNN architecture diagrams.',
    course: 'AI102',
    subject: 'Machine Learning',
    university: 'Stanford University',
    professor: 'Prof. Ng',
    downloads: 5100,
    rating: 4.92,
    ratingCount: 512,
    verified: true,
    pages: 90,
    tags: ['ML', 'neural networks', 'AI'],
  },
  {
    _id: 'n5',
    title: 'Computer Networks: TCP/IP Stack, Routing Protocols & Socket Programming',
    description: 'Layer-by-layer breakdown of network protocols with coding examples in Python.',
    course: 'CS305',
    subject: 'Networks',
    university: 'MIT',
    professor: 'Prof. Balakrishnan',
    downloads: 1820,
    rating: 4.7,
    ratingCount: 156,
    verified: false,
    pages: 56,
    tags: ['networking', 'TCP', 'sockets'],
  },
  {
    _id: 'n6',
    title: 'Linear Algebra for ML: Eigenvalues, SVD & Matrix Decomposition',
    description: 'MIT OCW-style notes condensed into clear derivations with visual intuition for key concepts.',
    course: 'MATH201',
    subject: 'Linear Algebra',
    university: 'MIT',
    professor: 'Prof. Strang',
    downloads: 3100,
    rating: 4.85,
    ratingCount: 289,
    verified: true,
    pages: 44,
    tags: ['math', 'linear algebra', 'ML'],
  },
];

export default function Notes() {
  const { user } = useAuth();
  const [notes, setNotes] = useState(defaultNotes);
  const [search, setSearch] = useState('');
  const [activeCourse, setActiveCourse] = useState('all');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  // Upload Form
  const [newNote, setNewNote] = useState({
    title: '',
    description: '',
    course: 'CS204',
    subject: 'Algorithms',
    professor: '',
    tags: '',
    pages: 12,
  });

  useEffect(() => {
    axios
      .get(`${API}/notes`)
      .then((r) => {
        if (r.data?.notes?.length) setNotes(r.data.notes);
      })
      .catch(() => {});
  }, []);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const handleDownload = async (id, title) => {
    try {
      await axios.post(`${API}/notes/${id}/download`).catch(() => {});
    } catch (e) {}

    setNotes((prev) =>
      prev.map((n) => (n._id === id ? { ...n, downloads: (n.downloads || 0) + 1 } : n))
    );
    showToast(`📥 Downloading "${title}" (PDF)`);
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...newNote,
        tags: newNote.tags.split(',').map((t) => t.trim()).filter(Boolean),
      };
      const res = await axios.post(`${API}/notes`, payload).catch(() => null);
      const added = res?.data || {
        _id: 'n-' + Date.now(),
        ...payload,
        university: user?.university || 'Stanford University',
        downloads: 0,
        rating: 5.0,
        ratingCount: 1,
        verified: user?.role === 'teacher',
      };
      setNotes([added, ...notes]);
      setShowUploadModal(false);
      showToast(user?.role === 'teacher' ? 'Vault published & verified!' : 'Note submitted for faculty audit!');
      setNewNote({ title: '', description: '', course: 'CS204', subject: '', professor: '', tags: '', pages: 10 });
    } catch (err) {
      showToast('Error uploading note');
    }
  };

  const courses = ['all', 'CS204', 'CS301', 'CS210', 'AI102', 'MATH201'];

  const filtered = notes.filter((n) => {
    const matchesSearch =
      n.title.toLowerCase().includes(search.toLowerCase()) ||
      n.subject?.toLowerCase().includes(search.toLowerCase()) ||
      n.professor?.toLowerCase().includes(search.toLowerCase());
    const matchesCourse = activeCourse === 'all' || n.course === activeCourse;
    const matchesVerified = !verifiedOnly || n.verified;
    return matchesSearch && matchesCourse && matchesVerified;
  });

  return (
    <div className="sidebar-layout">
      <Sidebar />
      <div className="main-content">
        <Topbar onSearch={(q) => setSearch(q)} />
        <main style={{ paddingTop: '5rem', paddingLeft: '2rem', paddingRight: '2rem', paddingBottom: '3rem', minHeight: '100vh', backgroundColor: '#F3F4F6' }}>
          <div style={{ maxWidth: 1280, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            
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
                  Peer-reviewed lecture recaps, problem set cheatsheets, and professor-endorsed exams.
                </p>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  onClick={() => setShowUploadModal(true)}
                  className="btn btn-primary btn-press"
                  style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 18 }}>add</span>
                  <span>Upload Study Guide</span>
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

              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8125rem', fontWeight: 600, color: '#111827', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={verifiedOnly}
                    onChange={(e) => setVerifiedOnly(e.target.checked)}
                    style={{ borderRadius: 4 }}
                  />
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span className="material-symbols-outlined" style={{ fontSize: 16, color: '#16A34A' }}>verified</span>
                    TA / Faculty Verified Only
                  </span>
                </label>
              </div>
            </div>

            {/* Notes Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '1.25rem' }}>
              {filtered.map((note) => (
                <div
                  key={note._id}
                  className="card hover-lift anim-fade-in-up"
                  style={{
                    padding: '1.5rem',
                    backgroundColor: '#FFFFFF',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                      <span className="badge badge-gray" style={{ textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                        {note.course} • {note.subject}
                      </span>
                      {note.verified ? (
                        <span className="badge badge-green">
                          <span className="material-symbols-outlined" style={{ fontSize: 12 }}>verified</span>
                          Verified Seal
                        </span>
                      ) : (
                        <span className="badge badge-amber">Under TA Audit</span>
                      )}
                    </div>

                    <h3 style={{ fontSize: '1.0625rem', fontWeight: 700, color: '#111827', lineHeight: 1.4, marginBottom: '0.5rem' }}>
                      {note.title}
                    </h3>
                    <p style={{ fontSize: '0.8125rem', color: '#6B7280', lineHeight: 1.5, marginBottom: '1rem' }}>
                      {note.description}
                    </p>

                    <div style={{ fontSize: '0.75rem', color: '#6B7280', marginBottom: '0.75rem' }}>
                      {note.university} • {note.professor || 'Course Staff'} • {note.pages || 32} pages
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

                  <div style={{ borderTop: '1px solid #F3F4F6', paddingTop: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', gap: '0.875rem', fontSize: '0.75rem', color: '#6B7280' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                        <span className="material-symbols-outlined" style={{ fontSize: 16 }}>download</span>
                        {note.downloads?.toLocaleString() || 0}
                      </span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 3, color: '#D97706', fontWeight: 600 }}>
                        <span className="material-symbols-outlined" style={{ fontSize: 16 }}>star</span>
                        {note.rating || 4.9} ({note.ratingCount || 120})
                      </span>
                    </div>

                    <button
                      onClick={() => handleDownload(note._id, note.title)}
                      className="btn btn-primary btn-press"
                      style={{ height: 34, fontSize: '0.8125rem', padding: '0 0.875rem' }}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 16 }}>download</span>
                      Download
                    </button>
                  </div>
                </div>
              ))}
            </div>

          </div>
        </main>
      </div>

      {/* Upload Modal */}
      {showUploadModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(4px)', zIndex: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card anim-fade-in-up" style={{ width: '100%', maxWidth: 520, padding: '2rem', backgroundColor: '#FFFFFF' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span className="material-symbols-outlined" style={{ color: '#16A34A', fontSize: 24 }}>upload_file</span>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 700 }}>Upload Course Study Guide</h3>
              </div>
              <button onClick={() => setShowUploadModal(false)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
              <div>
                <label className="form-label">Note Title</label>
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
                  <label className="form-label">Course Code</label>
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
                  <label className="form-label">Subject</label>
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

              <div>
                <label className="form-label">Course Professor</label>
                <input
                  type="text"
                  placeholder="Prof. Leiserson"
                  value={newNote.professor}
                  onChange={(e) => setNewNote({ ...newNote, professor: e.target.value })}
                  className="form-input"
                />
              </div>

              <div>
                <label className="form-label">Description / Topics Covered</label>
                <textarea
                  rows="3"
                  placeholder="Annotated proofs, DAG cycle detection, and past exam recaps."
                  value={newNote.description}
                  onChange={(e) => setNewNote({ ...newNote, description: e.target.value })}
                  className="form-input"
                  style={{ resize: 'vertical' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0.75rem' }}>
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
                <div>
                  <label className="form-label">Page Count</label>
                  <input
                    type="number"
                    value={newNote.pages}
                    onChange={(e) => setNewNote({ ...newNote, pages: Number(e.target.value) })}
                    className="form-input"
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setShowUploadModal(false)} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Publish to Vault
                </button>
              </div>
            </form>
          </div>
        </div>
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
