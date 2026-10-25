import { useState } from 'react';
import { Link } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import Topbar from '../components/Topbar';

const initialNotifications = [
  {
    id: 'n1',
    type: 'note',
    icon: 'verified',
    color: '#16A34A',
    bg: '#DCFCE7',
    title: 'Note Verified by Faculty!',
    message: 'Your CS204 Dynamic Programming Trees study guide has been audited and granted a Verified Seal by Prof. Mehta.',
    time: '15m ago',
    read: false,
    link: '/notes',
  },
  {
    id: 'n2',
    type: 'event',
    icon: 'event_available',
    color: '#EA580C',
    bg: '#FFEDD5',
    title: 'HackMIT 2025 RSVP Confirmed 🚀',
    message: "You're registered for the 36-hour HackMIT hackathon on Nov 15-17. Team formation channels are now open.",
    time: '2h ago',
    read: false,
    link: '/events',
  },
  {
    id: 'n3',
    type: 'achievement',
    icon: 'local_fire_department',
    color: '#EA580C',
    bg: '#FFEDD5',
    title: '18-Day Coding Streak! 🔥',
    message: "You've solved problems for 18 consecutive days on CodeArena. Tier 4 Elite Solver bonus multiplier applied (+50 XP).",
    time: '5h ago',
    read: false,
    link: '/codearena',
  },
  {
    id: 'n4',
    type: 'discussion',
    icon: 'forum',
    color: '#2563EB',
    bg: '#EFF6FF',
    title: 'New Reply on Your Discussion',
    message: 'Kevin Lin replied to your question: "CS 2810: Midterm DP Trees revision tips & cheat sheets"',
    time: 'Yesterday',
    read: true,
    link: '/discussions',
  },
  {
    id: 'n5',
    type: 'system',
    icon: 'school',
    color: '#7C3AED',
    bg: '#EDE9FE',
    title: 'Campus Federation Synced 🎓',
    message: 'Your institutional Stanford .edu single sign-on credential was verified. Access to department vaults unlocked.',
    time: '2 days ago',
    read: true,
    link: '/dashboard',
  },
];

export default function Notifications() {
  const [notifications, setNotifications] = useState(initialNotifications);
  const [filter, setFilter] = useState('all');

  const markAllRead = () => {
    setNotifications(notifications.map((n) => ({ ...n, read: true })));
  };

  const markItemRead = (id) => {
    setNotifications(notifications.map((n) => (n.id === id ? { ...n, read: true } : n)));
  };

  const filtered = notifications.filter((n) => {
    if (filter === 'all') return true;
    if (filter === 'unread') return !n.read;
    return n.type === filter;
  });

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="sidebar-layout">
      <Sidebar />
      <div className="main-content">
        <Topbar />
        <main style={{ paddingTop: '5rem', paddingLeft: '2rem', paddingRight: '2rem', paddingBottom: '3rem', minHeight: '100vh', backgroundColor: '#F3F4F6' }}>
          <div style={{ maxWidth: 860, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <h1 style={{ fontSize: '1.875rem', fontWeight: 800, color: '#111827', letterSpacing: '-0.02em' }}>
                    Notifications
                  </h1>
                  {unreadCount > 0 && <span className="badge badge-amber">{unreadCount} New</span>}
                </div>
                <p style={{ fontSize: '0.875rem', color: '#6B7280' }}>
                  Alerts on verified notes, campus hackathons, replies, and streak achievements.
                </p>
              </div>

              {unreadCount > 0 && (
                <button
                  onClick={markAllRead}
                  className="btn btn-secondary btn-press"
                  style={{ fontSize: '0.8125rem' }}
                >
                  Mark all as read
                </button>
              )}
            </div>

            {/* Filter Tabs */}
            <div className="card" style={{ padding: '0.5rem 1rem', backgroundColor: '#FFFFFF', display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              {[
                { id: 'all', label: 'All Alerts' },
                { id: 'unread', label: `Unread (${unreadCount})` },
                { id: 'note', label: 'Vault Notes' },
                { id: 'event', label: 'Events' },
                { id: 'achievement', label: 'Achievements' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setFilter(tab.id)}
                  style={{
                    padding: '0.375rem 0.875rem',
                    borderRadius: '0.5rem',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    border: '1px solid',
                    backgroundColor: filter === tab.id ? '#111827' : '#F9FAFB',
                    color: filter === tab.id ? '#FFFFFF' : '#4B5563',
                    borderColor: filter === tab.id ? '#111827' : '#E5E7EB',
                    transition: 'all 0.15s',
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Notifications List */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {filtered.map((item) => (
                <div
                  key={item.id}
                  onClick={() => markItemRead(item.id)}
                  className="card hover-lift anim-fade-in-up"
                  style={{
                    padding: '1.25rem',
                    backgroundColor: item.read ? '#FFFFFF' : '#FEFDFB',
                    borderColor: item.read ? '#E5E7EB' : '#FDE68A',
                    borderLeftWidth: item.read ? 1 : 4,
                    borderLeftColor: item.read ? '#E5E7EB' : '#F59E0B',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '1rem',
                  }}
                >
                  <div style={{ width: 42, height: 42, borderRadius: '0.625rem', backgroundColor: item.bg, color: item.color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>
                      {item.icon}
                    </span>
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 2 }}>
                      <h3 style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#111827' }}>
                        {item.title}
                      </h3>
                      <span style={{ fontSize: '0.6875rem', color: '#9CA3AF' }}>{item.time}</span>
                    </div>
                    <p style={{ fontSize: '0.8125rem', color: '#4B5563', lineHeight: 1.5, marginBottom: '0.5rem' }}>
                      {item.message}
                    </p>
                    <Link
                      to={item.link}
                      style={{ fontSize: '0.75rem', fontWeight: 600, color: '#111827', display: 'inline-flex', alignItems: 'center', gap: 2 }}
                    >
                      View details <span className="material-symbols-outlined" style={{ fontSize: 14 }}>arrow_forward</span>
                    </Link>
                  </div>
                </div>
              ))}
            </div>

          </div>
        </main>
      </div>
    </div>
  );
}
