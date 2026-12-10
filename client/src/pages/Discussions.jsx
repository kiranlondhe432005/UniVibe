import { useState, useEffect } from 'react';
import Sidebar from '../components/Sidebar';
import Topbar from '../components/Topbar';
import { useAuth, API } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import axios from 'axios';

const defaultDiscussions = [
  {
    _id: 'd1',
    title: 'CS 2810: Midterm DP Trees revision tips & cheat sheets',
    body: 'Compiled recursive memoization patterns and DAG visualization notes for the Friday midterm. What are the best resources for dynamic programming proofs?',
    course: 'CS204',
    category: 'Academic',
    author: { name: 'Priya Singh', university: 'Stanford', role: 'student', verified: true },
    upvotes: ['1', '2', '3', '4', '5'],
    tags: ['DP', 'midterm', 'algorithms'],
    createdAt: new Date(Date.now() - 3600000 * 3),
    replies: [
      { author: { name: 'Liam Kim' }, text: 'Does this cover DAGs with negative cycle detection?' },
      { author: { name: 'Kiran Londhe' }, text: 'Check CLRS Chapter 15, page 362 has brilliant memoization breakdown.' },
    ],
  },
  {
    _id: 'd2',
    title: 'HackMIT 2025: Looking for 1 frontend dev with Three.js / React skills',
    body: 'We already have backend + ML infrastructure ready on GCP. Aiming for the Web3/Graphics track! Send a message if interested.',
    course: 'TEAM',
    category: 'Team Building',
    author: { name: 'Kevin Lin', university: 'MIT', role: 'student', verified: true },
    upvotes: ['1', '2', '3', '4', '5', '6'],
    tags: ['hackathon', 'React', 'Three.js'],
    createdAt: new Date(Date.now() - 3600000 * 6),
    replies: [
      { author: { name: 'Sofia Torres' }, text: 'Just sent my portfolio over DM! Have shipped 3 WebGL visualizers.' },
    ],
  },
  {
    _id: 'd3',
    title: 'Best study cafes around North Campus with reliable Wi-Fi & quiet corners',
    body: 'Need spot recommendations that are open past 11 PM with solid espresso and plenty of wall outlets.',
    course: 'CAMPUS',
    category: 'Campus Life',
    author: { name: 'Devon Ray', university: 'UC Berkeley', role: 'student', verified: false },
    upvotes: ['1', '2', '3', '4', '5', '6', '7'],
    tags: ['campus', 'study', 'cafes'],
    createdAt: new Date(Date.now() - 3600000 * 12),
    replies: [
      { author: { name: 'Priya Singh' }, text: 'The Foundry Cafe on 4th Ave has Gigabit fiber & quiet booths!' },
    ],
  },
  {
    _id: 'd4',
    title: 'Tips for applying to TA positions for CS204 next semester',
    body: 'I am a sophomore CS student with a 3.9 GPA. What is the application timeline and what do professors look for during TA interview rounds?',
    course: 'CS204',
    category: 'Career',
    author: { name: 'Liam Kim', university: 'MIT', role: 'student', verified: false },
    upvotes: ['1', '2', '3'],
    tags: ['TA', 'career', 'advice'],
    createdAt: new Date(Date.now() - 3600000 * 20),
    replies: [
      { author: { name: 'Prof. Arjun Mehta' }, text: 'We prioritize students who demonstrate clear explanations on office hour problems.' },
    ],
  },
];

export default function Discussions() {
  const { user, incrementStat } = useAuth();
  const { socket, openProfileModal } = useSocket();
  const [discussions, setDiscussions] = useState([]);
  const [loadingDiscussions, setLoadingDiscussions] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [expandedId, setExpandedId] = useState(null);
  const [replyText, setReplyText] = useState({});
  const [showNewModal, setShowNewModal] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const [newDisc, setNewDisc] = useState({
    title: '',
    body: '',
    category: 'Academic',
    course: 'CS204',
    tags: '',
  });

  useEffect(() => {
    let cancelled = false;
    axios
      .get(`${API}/discussions`)
      .then((r) => {
        if (!cancelled) {
          setDiscussions(Array.isArray(r.data) ? r.data : []);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDiscussions(defaultDiscussions);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingDiscussions(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Real-time Socket.IO sync for live replies, new discussions & upvotes
  useEffect(() => {
    if (!socket) return;

    const handleLiveReply = ({ discussionId, reply } = {}) => {
      if (!discussionId || !reply) return;
      setDiscussions((prev) =>
        prev.map((d) => {
          if (String(d._id) !== String(discussionId)) return d;
          const existingReplies = Array.isArray(d.replies) ? d.replies : [];
          if (reply._id && existingReplies.some((r) => String(r._id) === String(reply._id))) {
            return d;
          }
          return { ...d, replies: [...existingReplies, reply] };
        })
      );
    };

    const handleLiveCreated = (createdDisc) => {
      if (!createdDisc?._id) return;
      setDiscussions((prev) => {
        if (prev.some((d) => String(d._id) === String(createdDisc._id))) return prev;
        return [createdDisc, ...prev];
      });
    };

    const handleLiveUpvoted = ({ discussionId, upvotes } = {}) => {
      if (!discussionId || !Array.isArray(upvotes)) return;
      setDiscussions((prev) =>
        prev.map((d) => (String(d._id) === String(discussionId) ? { ...d, upvotes } : d))
      );
    };

    socket.on('discussion:reply', handleLiveReply);
    socket.on('discussion:created', handleLiveCreated);
    socket.on('discussion:upvoted', handleLiveUpvoted);

    return () => {
      socket.off('discussion:reply', handleLiveReply);
      socket.off('discussion:created', handleLiveCreated);
      socket.off('discussion:upvoted', handleLiveUpvoted);
    };
  }, [socket]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const handleUpvote = async (id) => {
    try {
      await axios.post(`${API}/discussions/${id}/upvote`).catch(() => {});
    } catch (e) {}

    setDiscussions((prev) =>
      prev.map((d) => {
        if (d._id === id) {
          const hasVoted = d.upvotes.includes(user?._id || 'me');
          const newVotes = hasVoted
            ? d.upvotes.filter((u) => u !== (user?._id || 'me'))
            : [...d.upvotes, user?._id || 'me'];
          return { ...d, upvotes: newVotes };
        }
        return d;
      })
    );
  };

  const handleSendReply = async (discId) => {
    const raw = replyText[discId];
    const trimmed = String(raw || '').trim();
    if (!trimmed) return;

    setReplyText((prev) => ({ ...prev, [discId]: '' }));

    let savedReply = null;
    try {
      const res = await axios.post(`${API}/discussions/${discId}/reply`, { text: trimmed });
      savedReply = res?.data;
    } catch {}

    const replyToInsert = savedReply || {
      _id: 'temp-' + Date.now(),
      author: {
        _id: user?._id,
        name: user?.name || user?.username || 'Campus Member',
        username: user?.username,
        profilePicture: user?.profilePicture,
        role: user?.role,
      },
      text: trimmed,
      createdAt: new Date().toISOString(),
    };

    setDiscussions((prev) =>
      prev.map((d) => {
        if (String(d._id) !== String(discId)) return d;
        const existingReplies = Array.isArray(d.replies) ? d.replies : [];
        if (replyToInsert._id && existingReplies.some((r) => String(r._id) === String(replyToInsert._id))) {
          return d;
        }
        return {
          ...d,
          replies: [...existingReplies, replyToInsert],
        };
      })
    );
    showToast('💬 Reply posted to discussion!');
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...newDisc,
        tags: newDisc.tags.split(',').map((t) => t.trim()).filter(Boolean),
      };
      const res = await axios.post(`${API}/discussions`, payload).catch(() => null);
      const added = res?.data || {
        _id: 'd-' + Date.now(),
        ...payload,
        author: { name: user?.name || (user?.role === 'teacher' ? 'Prof. Faculty' : 'Campus Scholar'), university: user?.university || 'SPPU', role: user?.role || 'student', verified: true },
        upvotes: [user?._id || 'me'],
        replies: [],
        createdAt: new Date(),
      };
      setDiscussions((prev) =>
        prev.some((d) => String(d._id) === String(added._id)) ? prev : [added, ...prev]
      );
      incrementStat('discussionsCount', 1);
      incrementStat('xp', 10);
      setShowNewModal(false);
      showToast('🎉 Discussion thread created (+10 XP)!');
      setNewDisc({ title: '', body: '', category: 'Academic', course: 'CS204', tags: '' });
    } catch (err) {
      showToast('Error creating discussion');
    }
  };

  const categories = ['All', 'Academic', 'Team Building', 'Campus Life', 'Career'];

  const filtered = discussions.filter((d) => {
    const matchesSearch =
      d.title.toLowerCase().includes(search.toLowerCase()) ||
      d.body.toLowerCase().includes(search.toLowerCase());
    const matchesCat =
      selectedCategory === 'All' || d.category === selectedCategory;
    return matchesSearch && matchesCat;
  });

  return (
    <div className="sidebar-layout">
      <Sidebar />
      <div className="main-content">
        <Topbar onSearch={(q) => setSearch(q)} />
        <main className="uv-main">
          <div className="uv-page-inner" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            
            {/* Header */}
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: '1rem' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                  <span className="material-symbols-outlined" style={{ fontSize: 26, color: '#8B5CF6' }}>
                    forum
                  </span>
                  <h1 style={{ fontSize: '1.875rem', fontWeight: 800, color: '#111827', letterSpacing: '-0.02em' }}>
                    Campus Discussions & Q&A
                  </h1>
                </div>
                <p style={{ fontSize: '0.875rem', color: '#6B7280' }}>
                  Ask homework questions, find hackathon teammates, share advice, and connect with faculty.
                </p>
              </div>

              <button
                onClick={() => setShowNewModal(true)}
                className="btn btn-primary btn-press"
                style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 18 }}>add</span>
                <span>Start Discussion</span>
              </button>
            </div>

            {/* Filter chips */}
            <div className="card" style={{ padding: '0.75rem 1.25rem', backgroundColor: '#FFFFFF', display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  style={{
                    padding: '0.375rem 0.875rem',
                    borderRadius: '0.5rem',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    border: '1px solid',
                    backgroundColor: selectedCategory === cat ? '#111827' : '#F9FAFB',
                    color: selectedCategory === cat ? '#FFFFFF' : '#4B5563',
                    borderColor: selectedCategory === cat ? '#111827' : '#E5E7EB',
                    transition: 'all 0.15s',
                  }}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Discussion Thread Cards */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {loadingDiscussions ? (
                <>
                  <div className="skeleton" style={{ height: 150, borderRadius: '1rem' }} />
                  <div className="skeleton" style={{ height: 150, borderRadius: '1rem' }} />
                </>
              ) : filtered.length === 0 ? (
                <div className="card" style={{ padding: '2.5rem', backgroundColor: '#FFFFFF', textAlign: 'center' }}>
                  <span className="material-symbols-outlined" style={{ fontSize: 42, color: '#9CA3AF', marginBottom: '0.5rem' }}>forum</span>
                  <h3 style={{ fontSize: '1.0625rem', fontWeight: 700, color: '#111827', marginBottom: '0.25rem' }}>No discussions found</h3>
                  <p style={{ fontSize: '0.8125rem', color: '#6B7280', marginBottom: '1rem' }}>Start a conversation with your campus peers.</p>
                  <button type="button" onClick={() => setShowNewModal(true)} className="btn btn-primary btn-press">Start Discussion</button>
                </div>
              ) : (
                filtered.map((disc) => {
                const isExpanded = expandedId === disc._id;
                const hasVoted = disc.upvotes.includes(user?._id || 'me');
                return (
                  <div
                    key={disc._id}
                    className="card anim-fade-in-up"
                    style={{ padding: '1.5rem', backgroundColor: '#FFFFFF' }}
                  >
                    <div style={{ display: 'flex', gap: '1rem' }}>
                      
                      {/* Like / Heart button */}
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                        <button
                          onClick={() => handleUpvote(disc._id)}
                          aria-label={hasVoted ? 'Unlike discussion' : 'Like discussion'}
                          style={{
                            width: 38,
                            height: 38,
                            borderRadius: '0.5rem',
                            border: '1px solid',
                            borderColor: hasVoted ? '#EF4444' : '#E5E7EB',
                            backgroundColor: hasVoted ? '#FEF2F2' : '#F9FAFB',
                            color: '#EF4444',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            transition: 'all 0.15s',
                          }}
                        >
                          <span
                            className="material-symbols-outlined"
                            style={{
                              fontSize: 20,
                              color: '#EF4444',
                              fontVariationSettings: hasVoted ? "'FILL' 1" : "'FILL' 0",
                            }}
                          >
                            favorite
                          </span>
                        </button>
                        <span style={{ fontSize: '0.8125rem', fontWeight: 700, color: hasVoted ? '#DC2626' : '#111827' }}>
                          {disc.upvotes.length}
                        </span>
                      </div>

                      {/* Content */}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.375rem' }}>
                          {disc.course && <span className="badge badge-gray">{disc.course}</span>}
                          <span className="badge badge-blue">{disc.category}</span>
                          <span style={{ fontSize: '0.75rem', color: '#6B7280' }}>
                            by{' '}
                            <button
                              type="button"
                              onClick={() => openProfileModal(disc.author)}
                              style={{ fontWeight: 700, color: '#111827', cursor: 'pointer', textDecoration: 'underline', textUnderlineOffset: 2 }}
                            >
                              {disc.author?.name}
                            </button>{' '}
                            ({disc.author?.university || 'Campus'}) • {new Date(disc.createdAt).toLocaleDateString()}
                          </span>
                        </div>

                        <h3 style={{ fontSize: '1.125rem', fontWeight: 700, color: '#111827', marginBottom: '0.5rem' }}>
                          {disc.title}
                        </h3>
                        <p style={{ fontSize: '0.875rem', color: '#4B5563', lineHeight: 1.6, marginBottom: '0.875rem' }}>
                          {disc.body}
                        </p>

                        {disc.tags && disc.tags.length > 0 && (
                          <div style={{ display: 'flex', gap: '0.375rem', marginBottom: '0.875rem', flexWrap: 'wrap' }}>
                            {disc.tags.map((t) => (
                              <span key={t} style={{ fontSize: '0.6875rem', color: '#6B7280', backgroundColor: '#F3F4F6', padding: '2px 6px', borderRadius: 4 }}>
                                #{t}
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Reply trigger */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                          <button
                            onClick={() => setExpandedId(isExpanded ? null : disc._id)}
                            style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.8125rem', fontWeight: 600, color: '#111827' }}
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>chat_bubble</span>
                            <span>{disc.replies?.length || 0} Replies</span>
                          </button>
                        </div>

                        {/* Expanded Replies section */}
                        {isExpanded && (
                          <div style={{ marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid #F3F4F6' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1rem' }}>
                              {disc.replies && disc.replies.length > 0 ? (
                                disc.replies.map((r, i) => {
                                  const authorObj = typeof r.author === 'object' && r.author !== null ? r.author : null;
                                  const authorName =
                                    authorObj?.name ||
                                    authorObj?.username ||
                                    r.authorName ||
                                    'Campus Member';
                                  return (
                                    <div key={r._id || i} style={{ padding: '0.75rem', borderRadius: '0.5rem', backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB' }}>
                                      <button
                                        type="button"
                                        onClick={() => authorObj && openProfileModal(authorObj)}
                                        style={{
                                          fontSize: '0.75rem',
                                          fontWeight: 700,
                                          color: '#111827',
                                          marginBottom: 2,
                                          cursor: authorObj ? 'pointer' : 'default',
                                          textDecoration: authorObj ? 'underline' : 'none',
                                          textUnderlineOffset: 2,
                                        }}
                                      >
                                        {authorName}
                                      </button>
                                      <p style={{ fontSize: '0.8125rem', color: '#4B5563', margin: 0 }}>{r.text}</p>
                                    </div>
                                  );
                                })
                              ) : (
                                <p style={{ fontSize: '0.75rem', color: '#9CA3AF' }}>No replies yet. Be the first to chime in!</p>
                              )}
                            </div>

                            {/* Reply Input */}
                            <div style={{ display: 'flex', gap: '0.5rem' }}>
                              <input
                                type="text"
                                placeholder="Add your answer or comment..."
                                value={replyText[disc._id] || ''}
                                onChange={(e) => setReplyText({ ...replyText, [disc._id]: e.target.value })}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleSendReply(disc._id);
                                }}
                                className="form-input"
                              />
                              <button
                                onClick={() => handleSendReply(disc._id)}
                                className="btn btn-primary"
                                style={{ flexShrink: 0 }}
                              >
                                Reply
                              </button>
                            </div>
                          </div>
                        )}

                      </div>
                    </div>
                  </div>
                );
              })
              )}
            </div>

          </div>
        </main>
      </div>

      {/* New Discussion Modal */}
      {showNewModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(4px)', zIndex: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card anim-fade-in-up" style={{ width: '100%', maxWidth: 520, padding: '2rem', backgroundColor: '#FFFFFF' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span className="material-symbols-outlined" style={{ color: '#8B5CF6', fontSize: 24 }}>forum</span>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 700 }}>Start Campus Discussion</h3>
              </div>
              <button onClick={() => setShowNewModal(false)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
              <div>
                <label className="form-label">Discussion Title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. CS204 Dynamic Programming vs Greedy Strategy"
                  value={newDisc.title}
                  onChange={(e) => setNewDisc({ ...newDisc, title: e.target.value })}
                  className="form-input"
                />
              </div>

              <div className="uv-grid-2">
                <div>
                  <label className="form-label">Category</label>
                  <select
                    value={newDisc.category}
                    onChange={(e) => setNewDisc({ ...newDisc, category: e.target.value })}
                    className="form-input"
                  >
                    <option value="Academic">Academic</option>
                    <option value="Team Building">Team Building</option>
                    <option value="Campus Life">Campus Life</option>
                    <option value="Career">Career</option>
                  </select>
                </div>
                <div>
                  <label className="form-label">Course Tag</label>
                  <input
                    type="text"
                    placeholder="e.g. CS204 or GENERAL"
                    value={newDisc.course}
                    onChange={(e) => setNewDisc({ ...newDisc, course: e.target.value })}
                    className="form-input"
                  />
                </div>
              </div>

              <div>
                <label className="form-label">Question / Details</label>
                <textarea
                  rows="4"
                  required
                  placeholder="Explain the context, what you've tried so far, or what teammates you need..."
                  value={newDisc.body}
                  onChange={(e) => setNewDisc({ ...newDisc, body: e.target.value })}
                  className="form-input"
                />
              </div>

              <div>
                <label className="form-label">Tags (comma separated)</label>
                <input
                  type="text"
                  placeholder="algorithms, homework, study"
                  value={newDisc.tags}
                  onChange={(e) => setNewDisc({ ...newDisc, tags: e.target.value })}
                  className="form-input"
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setShowNewModal(false)} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Post Thread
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
