import { useState, useEffect, useCallback } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { getPendingAuditNotes } from '../data/notesStore';
import { getCachedAuditQueue, getCachedNotes } from '../utils/authCache';

export default function Sidebar() {
  const location = useLocation();
  const { user, logout, unreadNotifications, mobileNavOpen, setMobileNavOpen } = useAuth();
  const { unreadChatCount } = useSocket() || {};
  const isTeacher = user?.role === 'teacher';

  const computeAuditCount = useCallback(() => {
    try {
      if (!isTeacher || !user?._id) return 0;
      const q = getCachedAuditQueue(user._id);
      if (q && Array.isArray(q.pendingNotes)) {
        return q.pendingNotes.length;
      }
      const notes = getCachedNotes(user._id);
      if (Array.isArray(notes)) {
        return getPendingAuditNotes(notes, user._id).length;
      }
      return 0;
    } catch {
      return 0;
    }
  }, [isTeacher, user?._id]);

  // Dynamic Pending Audits Count (auto-syncing via cache events without polling)
  const [pendingAuditCount, setPendingAuditCount] = useState(computeAuditCount);

  useEffect(() => {
    setPendingAuditCount(computeAuditCount());
    const updateCount = () => setPendingAuditCount(computeAuditCount());
    window.addEventListener('uv-cache-updated', updateCount);
    window.addEventListener('storage', updateCount);
    return () => {
      window.removeEventListener('uv-cache-updated', updateCount);
      window.removeEventListener('storage', updateCount);
    };
  }, [computeAuditCount]);

  const navItems = [
    { label: 'Home', path: isTeacher ? '/teacher-dashboard' : '/dashboard', icon: 'home' },
    { label: 'Discussions', path: '/discussions', icon: 'forum' },
    {
      label: 'Notifications',
      path: '/notifications',
      icon: 'notifications',
      badge: unreadNotifications && unreadNotifications > 0 ? unreadNotifications : null,
    },
    { label: 'Notes', path: '/notes', icon: 'menu_book' },
    ...(isTeacher
      ? [
          {
            label: 'Audit Desk',
            path: '/notes-verification',
            icon: 'verified',
            badge: pendingAuditCount && pendingAuditCount > 0 ? pendingAuditCount : null,
          },
        ]
      : []),
    { label: 'Events', path: '/events', icon: 'calendar_month' },
    { label: 'Feed', path: '/feed', icon: 'dynamic_feed' },
    {
      label: 'Chat',
      path: '/chat',
      icon: 'chat_bubble',
      badge: unreadChatCount && unreadChatCount > 0 ? unreadChatCount : null,
    },
    { label: 'CodeArena', path: '/codearena', icon: 'terminal' },
    { label: 'Profile', path: '/profile', icon: 'person' },
  ];

  return (
    <>
      <div
        className={`uv-sidebar-backdrop ${mobileNavOpen ? 'is-open' : ''}`}
        onClick={() => setMobileNavOpen(false)}
      />
      <aside className={`uv-sidebar ${mobileNavOpen ? 'is-open' : ''}`}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* App Logo */}
          <div style={{ padding: '0 1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
            <Link
              to="/"
              onClick={() => setMobileNavOpen(false)}
              style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', textDecoration: 'none' }}
            >
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: '0.75rem',
                backgroundColor: '#111827',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#FFFFFF',
                boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
              }}
            >
              <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
                school
              </span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '1.1875rem', fontWeight: 800, color: '#111827', letterSpacing: '-0.02em', lineHeight: 1.1 }}>
                UniVibe
              </span>
                <span style={{ fontSize: '0.6875rem', fontWeight: 600, color: '#6B7280' }}>Campus Nexus</span>
              </div>
            </Link>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="uv-mobile-menu-btn"
              aria-label="Close navigation menu"
            >
              <span className="material-symbols-outlined" style={{ fontSize: 18 }}>close</span>
            </button>
          </div>

          {/* Navigation list */}
          <nav style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', padding: '0 0.75rem' }}>
            {navItems.map((item) => {
              const active = location.pathname === item.path;
              return (
                <Link
                  key={item.label}
                  to={item.path}
                  onClick={() => setMobileNavOpen(false)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '0.625rem 0.875rem',
                  borderRadius: '0.75rem',
                  fontSize: '0.875rem',
                  fontWeight: active ? 600 : 500,
                  backgroundColor: active ? '#111827' : 'transparent',
                  color: active ? '#FFFFFF' : '#6B7280',
                  transition: 'all 0.15s ease',
                  textDecoration: 'none',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <span
                    className="material-symbols-outlined"
                    style={{
                      fontSize: 20,
                      color: active ? '#FFFFFF' : '#6B7280',
                      fontVariationSettings: active ? "'FILL' 1" : "'FILL' 0",
                    }}
                  >
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </div>
                {item.badge !== null && item.badge !== undefined && (
                  <span
                    style={{
                      padding: '2px 7px',
                      borderRadius: 9999,
                      fontSize: '0.6875rem',
                      fontWeight: 700,
                      backgroundColor: active ? '#374151' : item.label === 'Audit Desk' ? '#FEF3C7' : '#FEE2E2',
                      color: active ? '#FFFFFF' : item.label === 'Audit Desk' ? '#B45309' : '#B91C1C',
                    }}
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Sidebar Footer info card & session controls */}
      <div style={{ padding: '0 1rem', display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
        <div
          style={{
            padding: '0.75rem',
            borderRadius: '0.75rem',
            backgroundColor: '#F9FAFB',
            border: '1px solid #E5E7EB',
            display: 'flex',
            alignItems: 'center',
            gap: '0.625rem',
          }}
        >
          <span
            className="material-symbols-outlined"
            style={{ fontSize: 20, color: '#16A34A', fontVariationSettings: "'FILL' 1" }}
          >
            verified
          </span>
          <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, overflow: 'hidden' }}>
            <span
              style={{
                fontSize: '0.75rem',
                fontWeight: 700,
                color: '#111827',
                whiteSpace: 'nowrap',
                textOverflow: 'ellipsis',
                overflow: 'hidden',
              }}
            >
              {user?.university || 'Savitribai Phule Pune University (SPPU)'}
            </span>
            <span style={{ fontSize: '0.6875rem', color: '#6B7280' }}>
              {isTeacher ? 'Faculty Member' : `${user?.department || 'CS'} • Undergrad`}
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 0.25rem' }}>
          <Link
            to="/profile"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              fontSize: '0.8125rem',
              fontWeight: 500,
              color: '#6B7280',
              textDecoration: 'none',
            }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
              settings
            </span>
            <span>Settings</span>
          </Link>
          <button
            onClick={logout}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.375rem',
              fontSize: '0.8125rem',
              fontWeight: 600,
              color: '#EF4444',
              cursor: 'pointer',
              background: 'none',
              border: 'none',
              padding: 0,
            }}
            title="Log out"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
              logout
            </span>
            <span>Exit</span>
          </button>
        </div>
      </div>
      </aside>
    </>
  );
}
