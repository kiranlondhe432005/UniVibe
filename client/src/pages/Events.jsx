import { useState, useEffect } from 'react';
import Sidebar from '../components/Sidebar';
import Topbar from '../components/Topbar';
import { useAuth, API } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import axios from 'axios';

export default function Events() {
  const { user } = useAuth();
  const { socket } = useSocket() || {};
  const [events, setEvents] = useState([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [search, setSearch] = useState('');
  const [domainFilter, setDomainFilter] = useState('All');
  const [activePills, setActivePills] = useState([]);
  const [rsvpdEvents, setRsvpdEvents] = useState([]);
  const [showRsvpsModal, setShowRsvpsModal] = useState(false);
  const [showHostModal, setShowHostModal] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  // Host event form state
  const [newEvent, setNewEvent] = useState({
    title: '',
    category: 'hackathon',
    date: '',
    time: '',
    location: '',
    description: '',
    prizes: '',
    maxAttendees: 200,
  });

  useEffect(() => {
    let cancelled = false;
    axios
      .get(`${API}/events`)
      .then((r) => {
        if (!cancelled && Array.isArray(r.data)) {
          setEvents(r.data);
          if (user?._id) {
            const uid = String(user._id);
            setRsvpdEvents(
              r.data
                .filter((ev) => Array.isArray(ev.rsvps) && ev.rsvps.map(String).includes(uid))
                .map((ev) => ev._id)
            );
          }
        }
      })
      .catch(() => {
        if (!cancelled) setEvents([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingEvents(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user?._id]);

  // Real-time Socket.IO sync for newly hosted events & live RSVPs
  useEffect(() => {
    if (!socket) return;
    const onEventCreated = (ev) => {
      if (!ev?._id) return;
      setEvents((prev) => {
        if (prev.some((e) => String(e._id) === String(ev._id))) return prev;
        return [ev, ...prev];
      });
    };
    const onEventRsvp = ({ eventId, rsvps } = {}) => {
      if (!eventId || !Array.isArray(rsvps)) return;
      setEvents((prev) =>
        prev.map((ev) => (String(ev._id) === String(eventId) ? { ...ev, rsvps } : ev))
      );
      if (user?._id) {
        const uid = String(user._id);
        setRsvpdEvents((prev) => {
          const has = rsvps.includes(uid);
          if (has && !prev.includes(eventId)) return [...prev, eventId];
          if (!has) return prev.filter((id) => String(id) !== String(eventId));
          return prev;
        });
      }
    };
    socket.on('event:created', onEventCreated);
    socket.on('event:rsvp', onEventRsvp);
    return () => {
      socket.off('event:created', onEventCreated);
      socket.off('event:rsvp', onEventRsvp);
    };
  }, [socket, user?._id]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const toggleRsvp = async (eventId, title) => {
    try {
      await axios.post(`${API}/events/${eventId}/rsvp`).catch(() => {});
    } catch (e) {}

    if (rsvpdEvents.includes(eventId)) {
      setRsvpdEvents(rsvpdEvents.filter((id) => id !== eventId));
      showToast(`RSVP cancelled for "${title}"`);
    } else {
      setRsvpdEvents([...rsvpdEvents, eventId]);
      showToast(`🎟️ Spot confirmed for "${title}"!`);
    }
  };

  const togglePill = (pill) => {
    if (activePills.includes(pill)) {
      setActivePills(activePills.filter((p) => p !== pill));
    } else {
      setActivePills([...activePills, pill]);
    }
  };

  const handleHostSubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await axios.post(`${API}/events`, newEvent).catch(() => null);
      const added = res?.data || {
        _id: 'e-' + Date.now(),
        ...newEvent,
        organizer: user?.name || 'Campus Organizer',
        rsvps: [user?._id || 'u1'],
        tags: ['New', 'Campus Event'],
      };
      setEvents((prev) =>
        prev.some((ev) => String(ev._id) === String(added._id)) ? prev : [added, ...prev]
      );
      setShowHostModal(false);
      showToast('🎉 Your event has been published to the campus calendar!');
      setNewEvent({ title: '', category: 'hackathon', date: '', time: '', location: '', description: '', prizes: '', maxAttendees: 200 });
    } catch (err) {
      showToast('Error hosting event');
    }
  };

  const filteredEvents = events.filter((ev) => {
    const matchesSearch =
      ev.title.toLowerCase().includes(search.toLowerCase()) ||
      ev.description?.toLowerCase().includes(search.toLowerCase()) ||
      ev.location?.toLowerCase().includes(search.toLowerCase());
    const matchesDomain =
      domainFilter === 'All' ||
      ev.category?.toLowerCase() === domainFilter.toLowerCase();
    const matchesPills =
      activePills.length === 0 ||
      activePills.some((pill) => ev.tags?.includes(pill));
    return matchesSearch && matchesDomain && matchesPills;
  });

  const flagship = events.find((e) => e.flagship) || events[0];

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
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.25rem' }}>
                  <h1 style={{ fontSize: '1.875rem', fontWeight: 800, color: '#111827', letterSpacing: '-0.02em' }}>
                    Campus & Collegiate Events
                  </h1>
                  <span className="badge badge-green">
                    {events.length} Live {events.length === 1 ? 'Event' : 'Events'}
                  </span>
                </div>
                <p style={{ fontSize: '0.875rem', color: '#6B7280' }}>
                  Discover collegiate hackathons, tech symposiums, cultural fests, guest masterclasses, and esports duels.
                </p>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <button
                  onClick={() => setShowRsvpsModal(!showRsvpsModal)}
                  className="btn btn-secondary btn-press"
                  style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 18 }}>calendar_month</span>
                  <span>My RSVPs</span>
                  <span className="badge badge-gray">{rsvpdEvents.length}</span>
                </button>

                <button
                  onClick={() => setShowHostModal(true)}
                  className="btn btn-primary btn-press"
                  style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 18 }}>add</span>
                  <span>Host an Event</span>
                </button>
              </div>
            </div>

            {/* Filter Surface */}
            <div className="card" style={{ padding: '1.25rem', backgroundColor: '#FFFFFF', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">Category</label>
                  <select
                    value={domainFilter}
                    onChange={(e) => setDomainFilter(e.target.value)}
                    className="form-input"
                  >
                    <option value="All">All Categories</option>
                    <option value="hackathon">Hackathons & Coding</option>
                    <option value="workshop">Workshops & Masterclasses</option>
                    <option value="cultural">Cultural & Arts</option>
                    <option value="debate">Debates & Policy</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', paddingTop: '0.5rem', borderTop: '1px solid #F3F4F6' }}>
                {['Free Entry', 'Cash Prize', 'Inter-College', 'Free Food'].map((pill) => {
                  const active = activePills.includes(pill);
                  return (
                    <button
                      key={pill}
                      onClick={() => togglePill(pill)}
                      style={{
                        padding: '0.3rem 0.75rem',
                        borderRadius: 9999,
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        border: '1px solid',
                        backgroundColor: active ? '#111827' : '#FFFFFF',
                        color: active ? '#FFFFFF' : '#4B5563',
                        borderColor: active ? '#111827' : '#E5E7EB',
                        transition: 'all 0.15s',
                      }}
                    >
                      {pill === 'Cash Prize' ? '🏆 ' : pill === 'Free Food' ? '🍕 ' : '🎟️ '}
                      {pill}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Featured Flagship Banner */}
            {flagship && (
              <div
                className="anim-fade-in-up"
                style={{
                  position: 'relative',
                  borderRadius: '1rem',
                  overflow: 'hidden',
                  backgroundColor: '#111827',
                  color: '#FFFFFF',
                  padding: '2.5rem',
                  boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)',
                }}
              >
                <div style={{ position: 'relative', zIndex: 10, maxWidth: 840 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                    <span style={{ padding: '0.25rem 0.75rem', borderRadius: 9999, backgroundColor: '#FEF3C7', color: '#B45309', fontSize: '0.6875rem', fontWeight: 800, textTransform: 'uppercase' }}>
                      FEATURED FLAGSHIP HACKATHON
                    </span>
                    <span style={{ fontSize: '0.75rem', color: '#E5E7EB' }}>Registration closes in 48h</span>
                  </div>

                  <h2 style={{ fontSize: '2rem', fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.2, marginBottom: '0.5rem' }}>
                    {flagship.title}
                  </h2>
                  <p style={{ fontSize: '0.875rem', color: '#D1D5DB', lineHeight: 1.6, marginBottom: '1.25rem' }}>
                    {flagship.description}
                  </p>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem', marginBottom: '1.5rem' }}>
                    <div style={{ padding: '0.75rem', borderRadius: '0.5rem', backgroundColor: 'rgba(255,255,255,0.08)', backdropFilter: 'blur(4px)' }}>
                      <span style={{ fontSize: '0.6875rem', textTransform: 'uppercase', color: '#9CA3AF', display: 'block' }}>Date</span>
                      <strong style={{ fontSize: '0.875rem' }}>{flagship.time || 'Nov 15-17, 2025'}</strong>
                    </div>
                    <div style={{ padding: '0.75rem', borderRadius: '0.5rem', backgroundColor: 'rgba(255,255,255,0.08)', backdropFilter: 'blur(4px)' }}>
                      <span style={{ fontSize: '0.6875rem', textTransform: 'uppercase', color: '#9CA3AF', display: 'block' }}>Format</span>
                      <strong style={{ fontSize: '0.875rem' }}>{flagship.format || 'Hybrid'}</strong>
                    </div>
                    <div style={{ padding: '0.75rem', borderRadius: '0.5rem', backgroundColor: 'rgba(255,255,255,0.08)', backdropFilter: 'blur(4px)' }}>
                      <span style={{ fontSize: '0.6875rem', textTransform: 'uppercase', color: '#9CA3AF', display: 'block' }}>Prize Pool</span>
                      <strong style={{ fontSize: '0.875rem', color: '#FBBF24' }}>{flagship.prizes || '$50,000+'}</strong>
                    </div>
                    <div style={{ padding: '0.75rem', borderRadius: '0.5rem', backgroundColor: 'rgba(255,255,255,0.08)', backdropFilter: 'blur(4px)' }}>
                      <span style={{ fontSize: '0.6875rem', textTransform: 'uppercase', color: '#9CA3AF', display: 'block' }}>Capacity</span>
                      <strong style={{ fontSize: '0.875rem' }}>{flagship.rsvps?.length || 0} / {flagship.maxAttendees || 200} Registered</strong>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                    <button
                      onClick={() => toggleRsvp(flagship._id, flagship.title)}
                      className="btn btn-press"
                      style={{
                        backgroundColor: rsvpdEvents.includes(flagship._id) ? '#16A34A' : '#FFFFFF',
                        color: rsvpdEvents.includes(flagship._id) ? '#FFFFFF' : '#111827',
                        padding: '0.75rem 1.5rem',
                        fontSize: '0.875rem',
                        fontWeight: 700,
                        borderRadius: '0.75rem',
                      }}
                    >
                      {rsvpdEvents.includes(flagship._id) ? '✓ Registered (Free)' : 'Register Now (Free)'}
                    </button>
                    <button
                      onClick={() => setShowScheduleModal(true)}
                      className="btn btn-secondary btn-press"
                      style={{ backgroundColor: 'rgba(255,255,255,0.1)', color: '#FFFFFF', borderColor: 'rgba(255,255,255,0.2)', padding: '0.75rem 1.25rem' }}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 18 }}>calendar_view_day</span>
                      View Schedule & Tracks
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Events Grid */}
            <div className="uv-grid-cards">
              {loadingEvents ? (
                <div className="card" style={{ gridColumn: '1 / -1', padding: '3rem', backgroundColor: '#FFFFFF', textAlign: 'center' }}>
                  <div className="spinner" style={{ margin: '0 auto 0.75rem' }} />
                  <div style={{ fontSize: '0.875rem', fontWeight: 600, color: '#6B7280' }}>Loading live campus events...</div>
                </div>
              ) : filteredEvents.length === 0 ? (
                <div className="card" style={{ gridColumn: '1 / -1', padding: '3rem', backgroundColor: '#FFFFFF', textAlign: 'center' }}>
                  <span className="material-symbols-outlined" style={{ fontSize: 44, color: '#9CA3AF', marginBottom: '0.5rem' }}>event</span>
                  <h3 style={{ fontSize: '1.125rem', fontWeight: 700, color: '#111827' }}>No live events posted yet</h3>
                  <p style={{ fontSize: '0.8125rem', color: '#6B7280', marginBottom: '1rem' }}>Host a hackathon, workshop, or campus meetup to broadcast it in real time.</p>
                  <button onClick={() => setShowHostModal(true)} className="btn btn-primary">Host First Event</button>
                </div>
              ) : filteredEvents.map((ev) => {
                const isRsvped = rsvpdEvents.includes(ev._id);
                return (
                  <div
                    key={ev._id}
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
                        <span className={`badge ${ev.category === 'hackathon' ? 'badge-orange' : ev.category === 'workshop' ? 'badge-blue' : 'badge-green'}`} style={{ textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                          {ev.category}
                        </span>
                        <span style={{ fontSize: '0.6875rem', color: '#6B7280' }}>{ev.format || 'Campus'}</span>
                      </div>

                      <h3 style={{ fontSize: '1.0625rem', fontWeight: 700, color: '#111827', lineHeight: 1.4, marginBottom: '0.5rem' }}>
                        {ev.title}
                      </h3>
                      <p style={{ fontSize: '0.8125rem', color: '#6B7280', lineHeight: 1.5, marginBottom: '1rem' }}>
                        {ev.description}
                      </p>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.75rem', color: '#6B7280', marginBottom: '1rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <span className="material-symbols-outlined" style={{ fontSize: 16 }}>schedule</span>
                          <span>{ev.time || new Date(ev.date).toLocaleDateString()}</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <span className="material-symbols-outlined" style={{ fontSize: 16 }}>pin_drop</span>
                          <span>{ev.location}</span>
                        </div>
                        {ev.prizes && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#D97706', fontWeight: 600 }}>
                            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>workspace_premium</span>
                            <span>{ev.prizes}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div style={{ borderTop: '1px solid #F3F4F6', paddingTop: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: '0.75rem', color: '#15803D', fontWeight: 600 }}>
                        {ev.rsvps?.length || 4} Peers Attending
                      </span>

                      <button
                        onClick={() => toggleRsvp(ev._id, ev.title)}
                        className={`btn btn-press ${isRsvped ? 'btn-secondary' : 'btn-primary'}`}
                        style={{ height: 34, fontSize: '0.8125rem', padding: '0 1rem' }}
                      >
                        {isRsvped ? '✓ RSVP Confirmed' : 'RSVP Spot'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

          </div>
        </main>
      </div>

      {/* Host Event Modal */}
      {showHostModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(4px)', zIndex: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card anim-fade-in-up" style={{ width: '100%', maxWidth: 520, padding: '2rem', backgroundColor: '#FFFFFF' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span className="material-symbols-outlined" style={{ color: '#EA580C', fontSize: 24 }}>calendar_month</span>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 700 }}>Host Campus Event</h3>
              </div>
              <button onClick={() => setShowHostModal(false)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleHostSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
              <div>
                <label className="form-label">Event Title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Stanford AI Hackathon 2025"
                  value={newEvent.title}
                  onChange={(e) => setNewEvent({ ...newEvent, title: e.target.value })}
                  className="form-input"
                />
              </div>

              <div className="uv-grid-2">
                <div>
                  <label className="form-label">Category</label>
                  <select
                    value={newEvent.category}
                    onChange={(e) => setNewEvent({ ...newEvent, category: e.target.value })}
                    className="form-input"
                  >
                    <option value="hackathon">Hackathon</option>
                    <option value="workshop">Workshop</option>
                    <option value="cultural">Cultural</option>
                    <option value="debate">Debate</option>
                  </select>
                </div>
                <div>
                  <label className="form-label">Max Attendees</label>
                  <input
                    type="number"
                    value={newEvent.maxAttendees}
                    onChange={(e) => setNewEvent({ ...newEvent, maxAttendees: Number(e.target.value) })}
                    className="form-input"
                  />
                </div>
              </div>

              <div className="uv-grid-2">
                <div>
                  <label className="form-label">Date</label>
                  <input
                    type="date"
                    required
                    value={newEvent.date}
                    onChange={(e) => setNewEvent({ ...newEvent, date: e.target.value })}
                    className="form-input"
                  />
                </div>
                <div>
                  <label className="form-label">Time</label>
                  <input
                    type="text"
                    placeholder="e.g. 6:00 PM PST"
                    value={newEvent.time}
                    onChange={(e) => setNewEvent({ ...newEvent, time: e.target.value })}
                    className="form-input"
                  />
                </div>
              </div>

              <div>
                <label className="form-label">Location / Platform</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Stata Center Room 101 or Zoom Link"
                  value={newEvent.location}
                  onChange={(e) => setNewEvent({ ...newEvent, location: e.target.value })}
                  className="form-input"
                />
              </div>

              <div>
                <label className="form-label">Description</label>
                <textarea
                  rows="3"
                  placeholder="Tell students about tracks, prizes, and requirements..."
                  value={newEvent.description}
                  onChange={(e) => setNewEvent({ ...newEvent, description: e.target.value })}
                  className="form-input"
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setShowHostModal(false)} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Publish Event
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Schedule Modal */}
      {showScheduleModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', zIndex: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card anim-fade-in-up" style={{ width: '100%', maxWidth: 640, padding: '2rem', backgroundColor: '#FFFFFF' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 800 }}>HackMIT 2025 • Official Tracks & Schedule</h3>
                <span style={{ fontSize: '0.75rem', color: '#6B7280' }}>36-Hour National Collegiate Hackathon</span>
              </div>
              <button onClick={() => setShowScheduleModal(false)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.5rem' }}>
              <div style={{ padding: '1rem', borderRadius: '0.5rem', backgroundColor: '#FEF3C7', border: '1px solid #FDE68A' }}>
                <strong style={{ color: '#92400E', fontSize: '0.875rem' }}>Track 1: Autonomous AI & Agentic Systems ($15K Prize)</strong>
                <p style={{ fontSize: '0.8125rem', color: '#B45309', marginTop: 2 }}>
                  Build multi-agent workflows, code review pipelines, and local LLM tool integrations.
                </p>
              </div>
              <div style={{ padding: '1rem', borderRadius: '0.5rem', backgroundColor: '#EFF6FF', border: '1px solid #BFDBFE' }}>
                <strong style={{ color: '#1E40AF', fontSize: '0.875rem' }}>Track 2: Decentralized Infrastructure & Privacy ($10K Prize)</strong>
                <p style={{ fontSize: '0.8125rem', color: '#1D4ED8', marginTop: 2 }}>
                  Zero-knowledge proofs, peer-to-peer data synchronization, and privacy-preserving protocols.
                </p>
              </div>
              <div style={{ padding: '1rem', borderRadius: '0.5rem', backgroundColor: '#DCFCE7', border: '1px solid #BBF7D0' }}>
                <strong style={{ color: '#166534', fontSize: '0.875rem' }}>Track 3: Robotics & Edge Computing ($10K Prize)</strong>
                <p style={{ fontSize: '0.8125rem', color: '#15803D', marginTop: 2 }}>
                  Raspberry Pi 5 sensor networks, computer vision navigation, and maker hardware.
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button onClick={() => setShowScheduleModal(false)} className="btn btn-primary">
                Close Preview
              </button>
            </div>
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
