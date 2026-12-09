import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import Topbar from '../components/Topbar';
import { useAuth } from '../context/AuthContext';

export default function Notifications() {
  const { notificationsList, clearUnreadNotifications } = useAuth();
  const [filter, setFilter] = useState('all');

  // When notifications page is viewed, automatically mark notifications as read
  useEffect(() => {
    clearUnreadNotifications();
  }, []);

  const filtered = (notificationsList || []).filter((n) => {
    if (filter === 'all') return true;
    if (filter === 'unread') return !n.read;
    return n.type === filter;
  });

  return (
    <div className="sidebar-layout">
      <Sidebar />
      <div className="main-content">
        <Topbar />
        <main style={{ paddingTop: '5rem', paddingLeft: '2rem', paddingRight: '2rem', paddingBottom: '3rem', minHeight: '100vh', backgroundColor: '#F3F4F6' }}>
          <div style={{ maxWidth: 860, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                  <span className="material-symbols-outlined" style={{ fontSize: 26, color: '#3B82F6' }}>
                    notifications
                  </span>
                  <h1 style={{ fontSize: '1.875rem', fontWeight: 800, color: '#111827', letterSpacing: '-0.02em' }}>
                    Notifications & Audit Alerts
                  </h1>
                </div>
                <p style={{ fontSize: '0.875rem', color: '#6B7280' }}>
                  Live faculty review feedback, vault verifications, and campus collegiate alerts.
                </p>
              </div>

              <button
                onClick={() => clearUnreadNotifications()}
                className="btn btn-secondary btn-press"
                style={{ fontSize: '0.8125rem' }}
              >
                Mark All as Read
              </button>
            </div>

            {/* Filter Tabs */}
            <div className="card" style={{ padding: '0.75rem', backgroundColor: '#FFFFFF', display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              {[
                { id: 'all', label: 'All Activity' },
                { id: 'note', label: 'Faculty Audits & Notes' },
                { id: 'achievement', label: 'Achievements' },
                { id: 'system', label: 'System' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setFilter(t.id)}
                  style={{
                    padding: '0.375rem 0.875rem',
                    borderRadius: '0.5rem',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    border: '1px solid',
                    backgroundColor: filter === t.id ? '#111827' : '#F9FAFB',
                    color: filter === t.id ? '#FFFFFF' : '#4B5563',
                    borderColor: filter === t.id ? '#111827' : '#E5E7EB',
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Notifications List */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {filtered.length === 0 ? (
                <div className="card" style={{ padding: '3rem', backgroundColor: '#FFFFFF', textAlign: 'center' }}>
                  <span className="material-symbols-outlined" style={{ fontSize: 44, color: '#9CA3AF', marginBottom: '0.5rem' }}>
                    notifications_off
                  </span>
                  <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#111827' }}>No notifications in this filter</h3>
                  <p style={{ fontSize: '0.8125rem', color: '#6B7280' }}>You're all caught up on your campus alerts!</p>
                </div>
              ) : (
                filtered.map((n) => (
                  <div
                    key={n.id}
                    className="card hover-lift"
                    style={{
                      padding: '1.25rem',
                      backgroundColor: '#FFFFFF',
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '1rem',
                      borderLeft: n.type === 'note' ? '4px solid #16A34A' : n.type === 'warning' ? '4px solid #F59E0B' : '4px solid #3B82F6',
                    }}
                  >
                    <div
                      style={{
                        width: 42,
                        height: 42,
                        borderRadius: '0.75rem',
                        backgroundColor: n.bg || '#EFF6FF',
                        color: n.color || '#2563EB',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 22 }}>
                        {n.icon || 'notifications'}
                      </span>
                    </div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 2 }}>
                        <h3 style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#111827' }}>
                          {n.title}
                        </h3>
                        <span style={{ fontSize: '0.6875rem', color: '#9CA3AF' }}>{n.time}</span>
                      </div>
                      <p style={{ fontSize: '0.8125rem', color: '#4B5563', lineHeight: 1.5, margin: '0 0 0.5rem' }}>
                        {n.message}
                      </p>
                      {n.link && (
                        <Link
                          to={n.link}
                          style={{
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            color: '#111827',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                          }}
                        >
                          View Details <span className="material-symbols-outlined" style={{ fontSize: 14 }}>arrow_forward</span>
                        </Link>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

          </div>
        </main>
      </div>
    </div>
  );
}
