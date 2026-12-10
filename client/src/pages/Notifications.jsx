import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import Topbar from '../components/Topbar';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';

export default function Notifications() {
  const {
    user,
    notificationsList,
    clearUnreadNotifications,
    syncNotificationsFromServer,
    followUser,
  } = useAuth();
  const { openProfileModal } = useSocket();
  const [filter, setFilter] = useState('all');
  const [followingBusyId, setFollowingBusyId] = useState(null);

  useEffect(() => {
    syncNotificationsFromServer();
  }, [syncNotificationsFromServer]);

  const filtered = (notificationsList || []).filter((n) => {
    if (filter === 'all') return true;
    if (filter === 'unread') return !n.read;
    return n.type === filter;
  });

  const followingIds = Array.isArray(user?.followingIds) ? user.followingIds.map(String) : [];

  const handleFollowBack = async (senderId) => {
    if (!senderId || followingBusyId) return;
    setFollowingBusyId(String(senderId));
    try {
      await followUser(String(senderId));
    } catch {}
    setFollowingBusyId(null);
  };

  return (
    <div className="sidebar-layout">
      <Sidebar />
      <div className="main-content">
        <Topbar />
        <main className="uv-main">
          <div style={{ maxWidth: 860, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.5rem', minWidth: 0 }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                  <span className="material-symbols-outlined" style={{ fontSize: 26, color: '#3B82F6' }}>
                    notifications
                  </span>
                  <h1 style={{ fontSize: '1.875rem', fontWeight: 800, color: '#111827', letterSpacing: '-0.02em' }}>
                    Notifications &amp; Social Alerts
                  </h1>
                </div>
                <p style={{ fontSize: '0.875rem', color: '#6B7280' }}>
                  Live follow alerts, chat messages, calls, faculty reviews, and campus updates.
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
                { id: 'follow', label: 'Followers' },
                { id: 'message', label: 'Messages' },
                { id: 'note', label: 'Faculty Audits & Notes' },
                { id: 'call', label: 'Calls' },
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
                  <p style={{ fontSize: '0.8125rem', color: '#6B7280' }}>You&rsquo;re all caught up on your campus alerts!</p>
                </div>
              ) : (
                filtered.map((n) => {
                  const senderObj = n.sender && typeof n.sender === 'object' ? n.sender : null;
                  const senderId = senderObj?._id || (typeof n.sender === 'string' ? n.sender : null);
                  const senderName = senderObj?.name || n.senderName || '';
                  const senderAvatar = senderObj?.profilePicture || senderObj?.avatar || n.senderAvatar || '';
                  const isFollowNotif = n.type === 'follow' && senderId;
                  const alreadyFollowing = senderId ? followingIds.includes(String(senderId)) : false;

                  return (
                    <div
                      key={n.id || n._id}
                      className="card hover-lift"
                      style={{
                        padding: '1.25rem',
                        backgroundColor: '#FFFFFF',
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '1rem',
                        borderLeft:
                          n.type === 'note'
                            ? '4px solid #16A34A'
                            : n.type === 'follow'
                            ? '4px solid #7C3AED'
                            : n.type === 'warning'
                            ? '4px solid #F59E0B'
                            : '4px solid #3B82F6',
                      }}
                    >
                      {senderAvatar ? (
                        <img
                          src={senderAvatar}
                          alt={senderName || 'Follower'}
                          onClick={() => openProfileModal(senderObj || senderId)}
                          style={{
                            width: 44,
                            height: 44,
                            borderRadius: '50%',
                            objectFit: 'cover',
                            flexShrink: 0,
                            cursor: 'pointer',
                            border: '2px solid #E5E7EB',
                          }}
                        />
                      ) : (
                        <div
                          onClick={() => senderId && openProfileModal(senderObj || senderId)}
                          style={{
                            width: 44,
                            height: 44,
                            borderRadius: '0.75rem',
                            backgroundColor: n.bg || '#EFF6FF',
                            color: n.color || '#2563EB',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                            cursor: senderId ? 'pointer' : 'default',
                          }}
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: 22 }}>
                            {n.icon || 'notifications'}
                          </span>
                        </div>
                      )}

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem', marginBottom: 2 }}>
                          <h3 style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#111827', margin: 0 }}>
                            {n.title}
                          </h3>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', flexShrink: 0 }}>
                            <span style={{ fontSize: '0.6875rem', color: '#9CA3AF' }}>{n.time}</span>
                            {n.read && (
                              <span
                                className="material-symbols-outlined"
                                title="Marked as read (auto-deletes after 1 hour)"
                                style={{
                                  fontSize: 16,
                                  color: '#16A34A',
                                  fontVariationSettings: "'FILL' 1",
                                }}
                              >
                                check_circle
                              </span>
                            )}
                          </div>
                        </div>
                        <p style={{ fontSize: '0.8125rem', color: '#4B5563', lineHeight: 1.5, margin: '0 0 0.625rem' }}>
                          {n.message}
                        </p>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                          {isFollowNotif && (
                            <>
                              <button
                                type="button"
                                onClick={() => openProfileModal(senderObj || senderId)}
                                className="btn btn-secondary btn-press"
                                style={{ fontSize: '0.75rem', padding: '0.3rem 0.75rem' }}
                              >
                                View {senderName || 'User'}&rsquo;s Profile
                              </button>
                              <button
                                type="button"
                                disabled={followingBusyId === String(senderId)}
                                onClick={() => handleFollowBack(senderId)}
                                className="btn btn-press"
                                style={{
                                  fontSize: '0.75rem',
                                  padding: '0.3rem 0.85rem',
                                  backgroundColor: alreadyFollowing ? '#EFF6FF' : '#111827',
                                  color: alreadyFollowing ? '#1D4ED8' : '#FFFFFF',
                                  border: alreadyFollowing ? '1px solid #BFDBFE' : 'none',
                                }}
                              >
                                {alreadyFollowing ? 'Following ✓' : 'Follow Back'}
                              </button>
                            </>
                          )}

                          {n.link && !isFollowNotif && (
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
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
