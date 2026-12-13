import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import Topbar from '../components/Topbar';
import { useAuth, API } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { getEffectiveStreak } from '../utils/streak';
import { getCachedServerNotes } from '../data/notesStore';
import { getSessionNotes } from '../utils/sessionCache';
import axios from 'axios';

export default function Dashboard() {
  const { user } = useAuth();
  const { socket } = useSocket() || {};
  const [notes, setNotes] = useState(() => {
    const sess = getSessionNotes(user?._id);
    if (sess?.notes?.length) return sess.notes.slice(0, 4);
    return getCachedServerNotes().slice(0, 4);
  });
  const [events, setEvents] = useState([]);
  const [discussions, setDiscussions] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    Promise.all([
      axios.get(`${API}/notes?limit=4`).catch(() => null),
      axios.get(`${API}/events`).catch(() => null),
      axios.get(`${API}/discussions`).catch(() => null),
    ])
      .then(([n, e, d]) => {
        if (Array.isArray(n?.data?.notes)) setNotes(n.data.notes);
        if (Array.isArray(e?.data)) setEvents(e.data.slice(0, 3));
        if (Array.isArray(d?.data)) setDiscussions(d.data.slice(0, 3));
      })
      .catch(console.error);
  }, []);

  useEffect(() => {
    if (!socket) return;
    const onNotePublished = ({ note } = {}) => {
      if (!note?._id) return;
      setNotes((prev) => [note, ...prev.filter((x) => String(x._id) !== String(note._id))].slice(0, 4));
    };
    const onNoteDeleted = ({ id } = {}) => {
      if (!id) return;
      setNotes((prev) => prev.filter((x) => String(x._id) !== String(id)));
    };
    const onEventCreated = (ev) => {
      if (!ev?._id) return;
      setEvents((prev) => [ev, ...prev.filter((x) => String(x._id) !== String(ev._id))].slice(0, 3));
    };
    const onEventRsvp = ({ eventId, rsvps } = {}) => {
      if (!eventId || !Array.isArray(rsvps)) return;
      setEvents((prev) => prev.map((ev) => (String(ev._id) === String(eventId) ? { ...ev, rsvps } : ev)));
    };
    const onDiscussionCreated = (disc) => {
      if (!disc?._id) return;
      setDiscussions((prev) => [disc, ...prev.filter((x) => String(x._id) !== String(disc._id))].slice(0, 3));
    };
    const onDiscussionUpvoted = ({ discussionId, upvotes } = {}) => {
      if (!discussionId || !Array.isArray(upvotes)) return;
      setDiscussions((prev) => prev.map((d) => (String(d._id) === String(discussionId) ? { ...d, upvotes } : d)));
    };

    socket.on('note:published', onNotePublished);
    socket.on('note:deleted', onNoteDeleted);
    socket.on('event:created', onEventCreated);
    socket.on('event:rsvp', onEventRsvp);
    socket.on('discussion:created', onDiscussionCreated);
    socket.on('discussion:upvoted', onDiscussionUpvoted);
    return () => {
      socket.off('note:published', onNotePublished);
      socket.off('note:deleted', onNoteDeleted);
      socket.off('event:created', onEventCreated);
      socket.off('event:rsvp', onEventRsvp);
      socket.off('discussion:created', onDiscussionCreated);
      socket.off('discussion:upvoted', onDiscussionUpvoted);
    };
  }, [socket]);

  const days = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  const streak = getEffectiveStreak(user?.streak, user?.lastProblemSolvedDate);
  const xp = Number(user?.xp) || 0;
  const notesCount = Number(user?.notesUploaded) || 0;
  const problemsSolved = Number(user?.problemsSolved) || 0;
  const feedCount = Number(user?.feedCount) || 0;

  // Dynamic Solver Tier
  const solverTier =
    xp === 0
      ? 'Tier 0 Novice'
      : xp < 200
      ? 'Tier 1 Apprentice'
      : xp < 1000
      ? 'Tier 2 Intermediate'
      : xp < 2500
      ? 'Tier 3 Senior Solver'
      : 'Tier 4 Elite Solver';

  const xpProgressPercent = Math.min(100, Math.max(8, (xp % 1000) / 10));

  return (
    <div className="sidebar-layout">
      <Sidebar />
      <div className="main-content">
        <Topbar />
        <main className="uv-main">
          {loading ? (
            <div className="uv-page-inner" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 300 }}>
              <div className="spinner" style={{ width: 36, height: 36, borderWidth: 4 }} />
            </div>
          ) : (
            <div className="uv-page-inner" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              
              {/* Hero section */}
              <div className="uv-grid-hero">
                
                {/* Left: Greeting + Progress */}
                <div className="card hover-lift anim-fade-in-up" style={{ padding: '1.5rem', backgroundColor: '#FFFFFF', minWidth: 0 }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', backgroundColor: '#F3F4F6', padding: '0.375rem 0.875rem', borderRadius: 9999, fontSize: '0.75rem', color: '#6B7280', maxWidth: '100%', flexWrap: 'wrap' }}>
                      <span style={{ width: 7, height: 7, borderRadius: '50%', backgroundColor: '#16A34A', animation: 'beaconPulse 2s infinite', flexShrink: 0 }} />
                      <span>{user?.year || '1st Year'} • {user?.department || 'Computer Science'} • {user?.university || 'University'}</span>
                    </div>
                    <span className="badge badge-amber">
                      <span className="material-symbols-outlined" style={{ fontSize: '0.8125rem' }}>alarm</span>
                      Midterms in 12 Days
                    </span>
                  </div>
                  <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: '#111827', letterSpacing: '-0.02em', marginBottom: '0.5rem' }}>
                    Hey {user?.name?.split(' ')[0] || 'Scholar'}, ready to ace this semester? 👋
                  </h1>
                  <p style={{ fontSize: '0.875rem', color: '#6B7280', marginBottom: '1.25rem' }}>
                    Welcome to your collegiate dashboard. Upload notes, solve CodeArena challenges, and interact with your campus peers.
                  </p>

                  {/* Progress bar */}
                  <div style={{ backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: '0.75rem', padding: '1rem', marginBottom: '1.25rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.625rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <span className="material-symbols-outlined" style={{ color: '#16A34A', fontSize: '1.125rem' }}>calendar_view_week</span>
                        <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#111827' }}>Academic Semester</span>
                        <span style={{ color: '#6B7280', fontSize: '0.8125rem' }}>(In Progress)</span>
                      </div>
                      <Link to="/notes" style={{ fontSize: '0.75rem', fontWeight: 600, color: '#111827', display: 'flex', alignItems: 'center', gap: 3 }}>
                        View Notes Vault <span className="material-symbols-outlined" style={{ fontSize: '0.875rem' }}>arrow_forward</span>
                      </Link>
                    </div>
                    <div className="progress-bar-track">
                      <div className="progress-bar-fill bar-shimmer" style={{ width: '50%' }} />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.5rem', fontSize: '0.6875rem', color: '#6B7280' }}>
                      <span>Semester Start</span>
                      <span style={{ fontWeight: 600, color: '#16A34A' }}>● Midterm Checkpoint</span>
                      <span>Finals Week</span>
                    </div>
                  </div>

                  {/* Dynamic User Stats */}
                  <div className="uv-grid-3">
                    {[
                      { icon: 'grade', tint: '#FEF3C7', color: '#B45309', val: `${user?.cgpa || (user?.gpa ? Number(user.gpa).toFixed(2) : '0.00')} CGPA`, lbl: 'Cumulative CGPA' },
                      { icon: 'menu_book', tint: '#DCFCE7', color: '#15803D', val: `${user?.vaultCount !== undefined ? user.vaultCount : notesCount} Vaults`, lbl: 'Vaults & Notes' },
                      { icon: 'terminal', tint: '#EFF6FF', color: '#2563EB', val: `${problemsSolved} Solved`, lbl: 'Problems Solved' },
                    ].map((s) => (
                      <div key={s.lbl} style={{ backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: '0.75rem', padding: '0.875rem', display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
                        <div style={{ width: 40, height: 40, borderRadius: '0.625rem', backgroundColor: s.tint, color: s.color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <span className="material-symbols-outlined">{s.icon}</span>
                        </div>
                        <div>
                          <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#111827', lineHeight: 1.2 }}>{s.val}</div>
                          <div style={{ fontSize: '0.6875rem', color: '#6B7280' }}>{s.lbl}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Right: CodeArena XP */}
                <div className="card hover-lift anim-fade-in-up delay-1" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', backgroundColor: '#FFFFFF', minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span className="material-symbols-outlined" style={{ fontSize: '1.125rem' }}>terminal</span>
                      <span style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#6B7280' }}>CodeArena XP</span>
                    </div>
                    <span className="badge badge-green">
                      <span style={{ width: 5, height: 5, borderRadius: '50%', backgroundColor: '#15803D', animation: 'beaconPulse 2s infinite', display: 'inline-block' }} /> Live
                    </span>
                  </div>

                  {/* Daily Coding Streak */}
                  <div style={{ backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: '0.75rem', padding: '0.875rem', marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', fontWeight: 700, color: '#111827' }}>
                        <span style={{ fontSize: '1.125rem' }}>🔥</span> {streak} {streak === 1 ? 'Day' : 'Days'} Streak
                      </div>
                      <span className="badge badge-amber streak-halo">
                        {streak > 0 ? 'Active Daily Streak' : 'Solve today to start'}
                      </span>
                    </div>
                    <div className="progress-bar-track" style={{ height: 8, marginBottom: '0.5rem' }}>
                      <div className="progress-bar-fill" style={{ width: `${Math.min(100, streak * 10)}%`, backgroundColor: '#EA580C' }} />
                    </div>
                    <div style={{ fontSize: '0.6875rem', color: '#9A3412', textAlign: 'center' }}>
                      Solve at least 1 problem daily (+1/day). Skip a day = resets to 0.
                    </div>
                  </div>

                  {/* Dynamic XP bar */}
                  <div style={{ marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.375rem' }}>
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.25rem' }}>
                        <span style={{ fontSize: '1.5rem', fontWeight: 800, color: '#111827' }}>{xp.toLocaleString()}</span>
                        <span style={{ fontSize: '0.75rem', color: '#6B7280', fontWeight: 600 }}>XP</span>
                      </div>
                      <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#111827' }}>
                        {xp === 0 ? 'Unranked' : `#${Math.max(1, 100 - Math.floor(xp / 40))} Campus Rank`}
                      </span>
                    </div>
                    <div className="progress-bar-track">
                      <div className="progress-bar-fill bar-shimmer" style={{ width: `${xpProgressPercent}%`, backgroundColor: '#16A34A' }} />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.6875rem', color: '#6B7280', marginTop: '0.25rem' }}>
                      <span>{solverTier}</span>
                      <span style={{ fontWeight: 500, color: '#111827' }}>{problemsSolved} Solved</span>
                    </div>
                  </div>

                  <Link to="/codearena" className="btn btn-primary btn-press" style={{ width: '100%', padding: '0.625rem', borderRadius: '0.75rem', marginTop: 'auto' }}>
                    <span className="material-symbols-outlined" style={{ fontSize: '1rem' }}>swords</span>
                    Practice DSA Problems
                  </Link>
                </div>
              </div>

              {/* 2-col grid */}
              <div className="uv-grid-2-asym">
                
                {/* Discussions */}
                <div className="anim-fade-in-up delay-2">
                  <div className="section-header" style={{ marginBottom: '0.875rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
                      <div style={{ width: 32, height: 32, borderRadius: '0.5rem', backgroundColor: '#F3F4F6', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <span className="material-symbols-outlined" style={{ fontSize: '1.125rem' }}>forum</span>
                      </div>
                      <span className="section-title">Trending Discussions</span>
                    </div>
                    <Link to="/discussions" style={{ fontSize: '0.75rem', fontWeight: 700, color: '#111827', display: 'flex', alignItems: 'center', gap: 2 }}>
                      Explore All <span className="material-symbols-outlined" style={{ fontSize: '0.875rem' }}>chevron_right</span>
                    </Link>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
                    {discussions.length === 0 ? (
                      <div className="card card-sm" style={{ padding: '1.25rem', textAlign: 'center', backgroundColor: '#FFFFFF', color: '#6B7280', fontSize: '0.8125rem' }}>
                        No discussions yet. <Link to="/discussions" style={{ color: '#111827', fontWeight: 700, textDecoration: 'underline' }}>Start a topic</Link>.
                      </div>
                    ) : discussions.map((d) => (
                      <div key={d._id} className="card card-sm hover-lift" style={{ padding: '1rem', backgroundColor: '#FFFFFF' }}>
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem' }}>
                          <div style={{ width: 38, height: 38, borderRadius: '50%', backgroundColor: '#F3F4F6', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.75rem', flexShrink: 0, color: '#111827', border: '1px solid #E5E7EB' }}>
                            {d.author?.name?.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase() || 'UV'}
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: 'flex', gap: '0.375rem', marginBottom: '0.25rem', flexWrap: 'wrap' }}>
                              {d.course && <span className="badge badge-gray" style={{ textTransform: 'uppercase', letterSpacing: '0.06em' }}>{d.course}</span>}
                              <span style={{ fontSize: '0.6875rem', color: '#6B7280' }}>{d.author?.name || 'Peer'}</span>
                            </div>
                            <p style={{ fontSize: '0.875rem', fontWeight: 600, color: '#111827', marginBottom: '0.125rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.title}</p>
                            <p style={{ fontSize: '0.75rem', color: '#6B7280', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.body}</p>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', fontSize: '0.75rem', color: '#6B7280', flexShrink: 0 }}>
                            <span className="material-symbols-outlined" style={{ fontSize: '1rem', color: '#EF4444', fontVariationSettings: "'FILL' 1" }}>favorite</span>
                            <span style={{ fontWeight: 600, color: '#111827' }}>{d.upvotes?.length || 0}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Upcoming events */}
                <div className="anim-fade-in-up delay-3">
                  <div className="section-header" style={{ marginBottom: '0.875rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
                      <div style={{ width: 32, height: 32, borderRadius: '0.5rem', backgroundColor: '#FEF3C7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <span className="material-symbols-outlined" style={{ fontSize: '1.125rem', color: '#B45309' }}>calendar_month</span>
                      </div>
                      <span className="section-title">Upcoming Events</span>
                    </div>
                    <Link to="/events" style={{ fontSize: '0.75rem', fontWeight: 700, color: '#111827' }}>View All</Link>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
                    {events.length === 0 ? (
                      <div className="card card-sm" style={{ padding: '1.25rem', textAlign: 'center', backgroundColor: '#FFFFFF', color: '#6B7280', fontSize: '0.8125rem' }}>
                        No upcoming events yet. <Link to="/events" style={{ color: '#111827', fontWeight: 700, textDecoration: 'underline' }}>Host an event</Link>.
                      </div>
                    ) : events.map((ev) => (
                      <div key={ev._id} className="card card-sm hover-lift" style={{ padding: '0.875rem', display: 'flex', alignItems: 'center', gap: '0.875rem', backgroundColor: '#FFFFFF' }}>
                        <div style={{ width: 44, height: 44, borderRadius: '0.75rem', backgroundColor: '#FEF3C7', color: '#B45309', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <span className="material-symbols-outlined">event</span>
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <p style={{ fontWeight: 700, fontSize: '0.8125rem', color: '#111827', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ev.title}</p>
                          <p style={{ fontSize: '0.6875rem', color: '#6B7280' }}>{new Date(ev.date).toLocaleDateString()} • {ev.rsvps?.length || 0} RSVPs</p>
                        </div>
                        <span className={`badge ${ev.category === 'hackathon' ? 'badge-orange' : ev.category === 'workshop' ? 'badge-blue' : 'badge-gray'}`} style={{ textTransform: 'capitalize', flexShrink: 0 }}>
                          {ev.category}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Notes grid */}
              <div className="anim-fade-in-up delay-4">
                <div className="section-header" style={{ marginBottom: '0.875rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
                    <div style={{ width: 32, height: 32, borderRadius: '0.5rem', backgroundColor: '#DCFCE7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <span className="material-symbols-outlined" style={{ fontSize: '1.125rem', color: '#15803D' }}>menu_book</span>
                    </div>
                    <div>
                      <div className="section-title">Recent Verified Notes</div>
                      <div style={{ fontSize: '0.6875rem', color: '#6B7280' }}>Reviewed by Department TAs & Faculty</div>
                    </div>
                  </div>
                  <Link to="/notes" style={{ fontSize: '0.75rem', fontWeight: 700, color: '#111827' }}>Browse All</Link>
                </div>
                <div className="uv-grid-cards">
                  {notes.length === 0 ? (
                    <div className="card card-sm" style={{ gridColumn: '1 / -1', padding: '1.5rem', textAlign: 'center', backgroundColor: '#FFFFFF', color: '#6B7280', fontSize: '0.8125rem' }}>
                      No uploaded notes yet. <Link to="/notes" style={{ color: '#111827', fontWeight: 700, textDecoration: 'underline' }}>Upload the first study guide</Link>.
                    </div>
                  ) : notes.map((note) => (
                    <div key={note._id} className="card card-sm hover-lift" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', backgroundColor: '#FFFFFF' }}>
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                          <span className="badge badge-gray" style={{ textTransform: 'uppercase', letterSpacing: '0.06em', fontSize: '0.625rem' }}>{note.course}</span>
                          {note.verified && (
                            <span className="badge badge-green" style={{ fontSize: '0.625rem' }}>
                              <span className="material-symbols-outlined" style={{ fontSize: '0.75rem' }}>verified</span> Verified
                            </span>
                          )}
                        </div>
                        <h3 style={{ fontWeight: 700, fontSize: '0.875rem', color: '#111827', marginBottom: '0.25rem', lineHeight: 1.4, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                          {note.title}
                        </h3>
                        <p style={{ fontSize: '0.75rem', color: '#6B7280', marginBottom: '0.875rem' }}>{note.university} • {note.professor}</p>
                      </div>
                      <div style={{ borderTop: '1px solid #F3F4F6', paddingTop: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div style={{ display: 'flex', gap: '0.625rem', color: '#6B7280', fontSize: '0.6875rem' }}>
                          <span style={{ display: 'flex', gap: '4px', alignItems: 'center' }}><span className="material-symbols-outlined" style={{ fontSize: '0.875rem' }}>download</span> {note.downloads?.toLocaleString() || 0}</span>
                          <span style={{ display: 'flex', gap: '4px', alignItems: 'center', color: '#F59E0B', fontWeight: 600 }}><span className="material-symbols-outlined" style={{ fontSize: '0.875rem' }}>star</span> {note.rating || 4.9}</span>
                        </div>
                        <Link to="/notes" className="btn btn-primary btn-press" style={{ height: 30, fontSize: '0.75rem', padding: '0 0.75rem', borderRadius: '0.5rem' }}>
                          <span className="material-symbols-outlined" style={{ fontSize: '0.875rem' }}>download</span> View
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

            </div>
          )}
        </main>
      </div>
    </div>
  );
}
