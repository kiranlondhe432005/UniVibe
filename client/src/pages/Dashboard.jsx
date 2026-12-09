import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import Topbar from '../components/Topbar';
import { useAuth, API } from '../context/AuthContext';
import axios from 'axios';

const fallbackNotes = [
  {
    _id: 'n1',
    title: 'Data Structures & Algorithms Vault: Graph Algorithms & Dynamic Programming',
    course: 'CS204',
    university: 'Stanford University',
    professor: 'Prof. Leiserson',
    downloads: 4210,
    rating: 4.9,
    verified: true,
  },
  {
    _id: 'n2',
    title: 'Database Management Systems: B+ Trees, Indexing & Normalization Cheatsheet',
    course: 'CS301',
    university: 'Stanford University',
    professor: 'Dr. Widom',
    downloads: 2940,
    rating: 4.8,
    verified: true,
  },
  {
    _id: 'n3',
    title: 'Operating Systems: Concurrency, Semaphores & Virtual Memory Illustrated',
    course: 'CS210',
    university: 'UC Berkeley',
    professor: 'Prof. Patterson',
    downloads: 3820,
    rating: 4.95,
    verified: true,
  },
  {
    _id: 'n4',
    title: 'Machine Learning Fundamentals: Neural Networks, Backprop & Loss Functions',
    course: 'AI102',
    university: 'Stanford University',
    professor: 'Prof. Ng',
    downloads: 5100,
    rating: 4.92,
    verified: true,
  },
];

const fallbackEvents = [
  {
    _id: 'e1',
    title: 'HackMIT 2025: Flagship 36-Hour Hackathon',
    date: new Date('2025-11-15'),
    category: 'hackathon',
    rsvps: ['u1', 'u2', 'u3', 'u4'],
  },
  {
    _id: 'e2',
    title: 'System Design & Scaling to 10M Users Workshop',
    date: new Date('2025-10-28'),
    category: 'workshop',
    rsvps: ['u1', 'u2'],
  },
  {
    _id: 'e3',
    title: 'NullByte CTF: Collegiate Cyberdefense Championship',
    date: new Date('2025-11-20'),
    category: 'hackathon',
    rsvps: ['u1', 'u3', 'u5'],
  },
];

const fallbackDiscussions = [
  {
    _id: 'd1',
    title: 'CS 2810: Midterm DP Trees revision tips & cheat sheets',
    body: 'Compiled recursive memoization patterns and DAG visualization notes for the Friday exam.',
    course: 'CS204',
    author: { name: 'Priya Singh' },
    createdAt: new Date(),
    upvotes: ['1', '2', '3', '4', '5'],
  },
  {
    _id: 'd2',
    title: 'HackMIT 2025: Looking for 1 frontend dev with Three.js / React skills',
    body: 'We already have backend + ML infrastructure ready on GCP. Aiming for the Web3 track!',
    course: 'TEAM',
    author: { name: 'Kevin Lin' },
    createdAt: new Date(),
    upvotes: ['1', '2', '3', '4'],
  },
  {
    _id: 'd3',
    title: 'Best study cafes around North Campus with reliable Wi-Fi & quiet corners',
    body: 'Need spot recommendations that are open past 11 PM with solid espresso and plenty of wall outlets.',
    course: 'CAMPUS',
    author: { name: 'Sofia Torres' },
    createdAt: new Date(),
    upvotes: ['1', '2', '3'],
  },
];

export default function Dashboard() {
  const { user } = useAuth();
  const [notes, setNotes] = useState(fallbackNotes);
  const [events, setEvents] = useState(fallbackEvents);
  const [discussions, setDiscussions] = useState(fallbackDiscussions);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    Promise.all([
      axios.get(`${API}/notes?limit=4`).catch(() => ({ data: { notes: fallbackNotes } })),
      axios.get(`${API}/events`).catch(() => ({ data: fallbackEvents })),
      axios.get(`${API}/discussions`).catch(() => ({ data: fallbackDiscussions })),
    ])
      .then(([n, e, d]) => {
        if (n?.data?.notes?.length) setNotes(n.data.notes);
        if (e?.data?.length) setEvents(e.data.slice(0, 3));
        if (d?.data?.length) setDiscussions(d.data.slice(0, 3));
      })
      .catch(console.error);
  }, []);

  const days = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  const streak = Number(user?.streak) || 0;
  const xp = Number(user?.xp) || 0;
  const notesCount = Number(user?.notesUploaded) || 0;
  const problemsSolved = Number(user?.problemsSolved) || 0;
  const memesCount = Number(user?.memesCount) || 0;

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
        <main style={{ paddingTop: '5rem', paddingLeft: '2rem', paddingRight: '2rem', paddingBottom: '3rem', minHeight: '100vh', backgroundColor: '#F3F4F6' }}>
          {loading ? (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 300 }}>
              <div className="spinner" style={{ width: 36, height: 36, borderWidth: 4 }} />
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', maxWidth: 1280, margin: '0 auto' }}>
              
              {/* Hero section */}
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '1.25rem' }}>
                
                {/* Left: Greeting + Progress */}
                <div className="card hover-lift anim-fade-in-up" style={{ padding: '1.75rem', backgroundColor: '#FFFFFF' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', backgroundColor: '#F3F4F6', padding: '0.375rem 0.875rem', borderRadius: 9999, fontSize: '0.75rem', color: '#6B7280' }}>
                      <span style={{ width: 7, height: 7, borderRadius: '50%', backgroundColor: '#16A34A', animation: 'beaconPulse 2s infinite' }} />
                      {user?.year || '1st Year'} • {user?.department || 'Computer Science'} • {user?.university || 'University'}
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
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: '0.75rem' }}>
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
                <div className="card hover-lift anim-fade-in-up delay-1" style={{ padding: '1.75rem', display: 'flex', flexDirection: 'column', backgroundColor: '#FFFFFF' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span className="material-symbols-outlined" style={{ fontSize: '1.125rem' }}>terminal</span>
                      <span style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#6B7280' }}>CodeArena XP</span>
                    </div>
                    <span className="badge badge-green">
                      <span style={{ width: 5, height: 5, borderRadius: '50%', backgroundColor: '#15803D', animation: 'beaconPulse 2s infinite', display: 'inline-block' }} /> Live
                    </span>
                  </div>

                  {/* Dynamic Streak (5 Consecutive Days Engine) */}
                  {(() => {
                    const consecutiveDays = Number(user?.consecutiveDays) || 1;
                    const cycleDay = consecutiveDays % 5 === 0 ? 5 : consecutiveDays % 5;
                    return (
                      <div style={{ backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: '0.75rem', padding: '0.875rem', marginBottom: '1rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', fontWeight: 700, color: '#111827' }}>
                            <span style={{ fontSize: '1.125rem' }}>🔥</span> {streak} Days Streak
                          </div>
                          <span className="badge badge-amber streak-halo">Day {cycleDay}/5 (Next: +5 Days)</span>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6, textAlign: 'center' }}>
                          {[1, 2, 3, 4, 5].map((d) => {
                            const done = d <= cycleDay;
                            return (
                              <div key={d} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
                                <span style={{ fontSize: '0.625rem', color: '#6B7280', fontWeight: 600 }}>D{d}</span>
                                <div style={{ width: '100%', height: 28, borderRadius: '0.375rem', backgroundColor: done ? '#EA580C' : '#FEF3C7', color: done ? '#FFFFFF' : '#B45309', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.625rem', border: done ? 'none' : '1px solid #F59E0B' }}>
                                  <span className="material-symbols-outlined" style={{ fontSize: '0.875rem' }}>{done ? 'check' : 'bolt'}</span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                        <div style={{ marginTop: '0.5rem', fontSize: '0.6875rem', color: '#9A3412', textAlign: 'center' }}>
                          5 consecutive days active = +5 Days streak. Miss a day = resets to 0.
                        </div>
                      </div>
                    );
                  })()}

                  {/* Dynamic XP bar */}
                  <div style={{ marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '0.375rem' }}>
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
              <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr', gap: '1.25rem' }}>
                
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
                    {discussions.map((d) => (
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
                    {events.map((ev) => (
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
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(280px,1fr))', gap: '0.875rem' }}>
                  {notes.map((note) => (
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
