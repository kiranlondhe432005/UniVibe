import { useState, useEffect } from 'react';
import Sidebar from '../components/Sidebar';
import Topbar from '../components/Topbar';
import { useAuth, API } from '../context/AuthContext';
import axios from 'axios';

const defaultEvents = [
  {
    _id: 'e1',
    title: 'HackMIT 2025: 36-Hour National Collegiate Hackathon',
    description: 'Flagship 36-hour hackathon at MIT Stata Center with $50K in prizes across AI, Web3, and Robotics.',
    category: 'hackathon',
    date: new Date('2025-11-15'),
    time: 'Nov 15-17, 2025',
    location: 'MIT Stata Center • Cambridge, MA',
    format: 'Hybrid • In-Person & Discord',
    organizer: 'MIT Tech Council & CS Department',
    prizes: '$50,000 + GPU Grants',
    maxAttendees: 1500,
    rsvps: ['u1', 'u2', 'u3', 'u4'],
    tags: ['Hackathon', 'Free Entry', 'Cash Prize', 'Free Food'],
    flagship: true,
  },
  {
    _id: 'e2',
    title: 'System Design & Scaling to 10M Users by Ex-Google Staff Architect',
    description: 'Deep dive into load balancing, Redis caching topologies, sharding strategies, and zero-downtime migrations.',
    category: 'workshop',
    date: new Date('2025-10-28'),
    time: 'Tomorrow, 6:00 PM - 8:00 PM PST',
    location: 'Gates CS Bldg Auditorium B / Zoom Live',
    format: 'Virtual Live',
    organizer: 'Stanford ACM & CS Society',
    prizes: 'Free Access',
    maxAttendees: 675,
    rsvps: ['u1', 'u2'],
    tags: ['Tech Talk', 'Free Entry', 'Inter-College'],
  },
  {
    _id: 'e3',
    title: 'NullByte CTF: Collegiate Cyberdefense Championship 2025',
    description: '24-hour non-stop algorithmic capture-the-flag battle covering reverse engineering, binary exploitation, and crypto.',
    category: 'hackathon',
    date: new Date('2025-11-22'),
    time: 'Nov 22, 2025 • 24 Hours Non-Stop',
    location: 'Virtual Arena (CTFd Platform)',
    format: 'Virtual / Online',
    organizer: 'Carnegie Mellon CyLab',
    prizes: '$10,000 Pool',
    maxAttendees: 500,
    rsvps: ['u1', 'u3', 'u5'],
    tags: ['Cash Prize', 'Inter-College'],
  },
  {
    _id: 'e4',
    title: 'AI & Machine Learning Production Bootcamp',
    description: 'Hands-on training covering PyTorch distributed training, vLLM inference serving, and quantization techniques.',
    category: 'workshop',
    date: new Date('2025-11-05'),
    time: 'Nov 5, 2:00 PM PST',
    location: 'Stanford AI Lab, Room 104',
    format: 'In-Person',
    organizer: 'Stanford AI Guild',
    prizes: 'Certificates + Swag',
    maxAttendees: 80,
    rsvps: ['u2', 'u4'],
    tags: ['Free Entry', 'Free Food'],
  },
  {
    _id: 'e5',
    title: 'Annual Inter-Campus Cultural Gala & Food Mixer',
    description: 'Multicultural festival celebration with live music, dance showcases, interactive stalls, and international cuisine.',
    category: 'cultural',
    date: new Date('2025-11-10'),
    time: 'Nov 10, 5:00 PM EST',
    location: 'Central Campus Quad',
    format: 'In-Person',
    organizer: 'Campus Cultural Coalition',
    prizes: 'Open To All',
    maxAttendees: 2000,
    rsvps: ['u1', 'u2', 'u3', 'u4', 'u5'],
    tags: ['Free Entry', 'Free Food'],
  },
  {
    _id: 'e6',
    title: 'Stanford-MIT Great Debate Championship',
    description: 'Annual forensic debate tournament with topics on AI ethics, quantum supremacy governance, and tech antitrust.',
    category: 'debate',
    date: new Date('2025-11-20'),
    time: 'Nov 20, 6:00 PM EST',
    location: 'Memorial Auditorium',
    format: 'Hybrid',
    organizer: 'Collegiate Debate Association',
    prizes: '$5,000 Trophy',
    maxAttendees: 400,
    rsvps: ['u1', 'u4'],
    tags: ['Cash Prize', 'Inter-College'],
  },
];

export default function Events() {
  const { user } = useAuth();
  const [events, setEvents] = useState(defaultEvents);
  const [search, setSearch] = useState('');
  const [domainFilter, setDomainFilter] = useState('All');
  const [activePills, setActivePills] = useState([]);
  const [rsvpdEvents, setRsvpdEvents] = useState(['e1', 'e2']);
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
    axios
      .get(`${API}/events`)
      .then((r) => {
        if (r.data?.length) setEvents(r.data);
      })
      .catch(() => {});
  }, []);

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
      setEvents([added, ...events]);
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
        <main style={{ paddingTop: '5rem', paddingLeft: '2rem', paddingRight: '2rem', paddingBottom: '3rem', minHeight: '100vh', backgroundColor: '#F3F4F6' }}>
          <div style={{ maxWidth: 1280, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            
            {/* Page Header */}
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: '1rem' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.25rem' }}>
                  <h1 style={{ fontSize: '1.875rem', fontWeight: 800, color: '#111827', letterSpacing: '-0.02em' }}>
                    Campus & Collegiate Events
                  </h1>
                  <span className="badge badge-green">
                    84 Active Events Across Campuses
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
                      <strong style={{ fontSize: '0.875rem' }}>1,420 / 1,500 Registered</strong>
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
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '1.25rem' }}>
              {filteredEvents.map((ev) => {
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

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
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

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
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
