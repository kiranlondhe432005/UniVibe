import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth, API, getUsersDb } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';

export default function UserProfileModal() {
  const { user, followUser } = useAuth();
  const { profilePopupTarget, closeProfileModal, isUserOnline } = useSocket();
  const navigate = useNavigate();

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!profilePopupTarget) {
      setProfile(null);
      setError('');
      return;
    }

    let cancelled = false;
    const loadProfile = async () => {
      setLoading(true);
      setError('');

      const targetId =
        typeof profilePopupTarget === 'string'
          ? profilePopupTarget
          : profilePopupTarget?._id;
      const targetUsername =
        typeof profilePopupTarget === 'object' ? profilePopupTarget?.username : null;
      const targetName =
        typeof profilePopupTarget === 'object' ? profilePopupTarget?.name : null;

      // Seed initial display immediately if an object was passed
      if (typeof profilePopupTarget === 'object') {
        setProfile(profilePopupTarget);
      }

      try {
        if (targetId && !String(targetId).startsWith('f') && !String(targetId).startsWith('n')) {
          const { data } = await axios.get(`${API}/users/${targetId}`);
          if (!cancelled && data?._id) {
            setProfile(data);
            setLoading(false);
            return;
          }
        }

        if (targetUsername) {
          const { data } = await axios.get(`${API}/users/by-username/${encodeURIComponent(targetUsername)}`);
          if (!cancelled && data?._id) {
            setProfile(data);
            setLoading(false);
            return;
          }
        }

        if (targetName) {
          const { data } = await axios.get(`${API}/users/search`, { params: { q: targetName } });
          const matched = Array.isArray(data?.users)
            ? data.users.find((u) => u.name?.toLowerCase() === targetName.toLowerCase()) || data.users[0]
            : null;
          if (!cancelled && matched?._id) {
            const full = await axios.get(`${API}/users/${matched._id}`).catch(() => ({ data: matched }));
            if (!cancelled) {
              setProfile(full.data || matched);
              setLoading(false);
              return;
            }
          }
        }
      } catch {
        // Offline / local fallback lookup
        const localUsers = Object.values(getUsersDb());
        const matched = localUsers.find(
          (u) =>
            (targetId && String(u._id) === String(targetId)) ||
            (targetUsername && u.username?.toLowerCase() === targetUsername.toLowerCase()) ||
            (targetName && u.name?.toLowerCase() === targetName.toLowerCase())
        );
        if (!cancelled && matched) {
          setProfile(matched);
        } else if (!cancelled && typeof profilePopupTarget !== 'object') {
          setError('Unable to load user profile.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadProfile();
    return () => {
      cancelled = true;
    };
  }, [profilePopupTarget]);

  if (!profilePopupTarget) return null;

  const isSelf = profile?._id && user?._id && String(profile._id) === String(user._id);
  const followingIds = Array.isArray(user?.followingIds) ? user.followingIds.map(String) : [];
  const isFollowing = profile?._id
    ? Array.isArray(user?.followingIds)
      ? followingIds.includes(String(profile._id))
      : Boolean(profile?.isFollowing)
    : false;
  const online = profile?._id ? Boolean(profile.online || isUserOnline(profile._id)) : false;

  const displayName = profile?.name || 'UniVibe Member';
  const username =
    profile?.username ||
    displayName.toLowerCase().replace(/[^a-z0-9_]/g, '_');
  const avatar = profile?.profilePicture || profile?.avatar || '';
  const initials = displayName
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleFollowToggle = async () => {
    if (!profile?._id || isSelf || toggling) return;
    setToggling(true);
    setError('');
    try {
      const res = await followUser(profile._id);
      if (res) {
        setProfile((prev) =>
          prev
            ? {
                ...prev,
                isFollowing: Boolean(res.following),
                followers:
                  res.followers !== undefined
                    ? res.followers
                    : Math.max(0, (Number(prev.followers) || 0) + (res.following ? 1 : -1)),
              }
            : prev
        );
      }
    } catch (err) {
      setError(err?.message || 'Unable to update follow status.');
    } finally {
      setToggling(false);
    }
  };

  return (
    <div
      onClick={closeProfileModal}
      className="anim-fade-in"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.6)',
        backdropFilter: 'blur(4px)',
        zIndex: 1100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="card anim-fade-in-up"
        style={{
          width: '100%',
          maxWidth: 460,
          backgroundColor: '#FFFFFF',
          overflow: 'hidden',
          padding: 0,
          boxShadow: '0 24px 60px rgba(0,0,0,0.28)',
        }}
      >
        {/* Top banner */}
        <div
          style={{
            height: 88,
            background:
              profile?.role === 'teacher'
                ? 'linear-gradient(135deg, #1E293B 0%, #B45309 100%)'
                : 'linear-gradient(135deg, #111827 0%, #1E40AF 100%)',
            position: 'relative',
          }}
        >
          <button
            type="button"
            onClick={closeProfileModal}
            style={{
              position: 'absolute',
              top: 12,
              right: 12,
              width: 32,
              height: 32,
              borderRadius: '50%',
              backgroundColor: 'rgba(255,255,255,0.2)',
              color: '#FFFFFF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
            aria-label="Close profile popup"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>close</span>
          </button>
        </div>

        <div style={{ padding: '0 1.5rem 1.5rem' }}>
          {/* Avatar + Quick Follow */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: -38, marginBottom: '0.875rem' }}>
            <div style={{ position: 'relative' }}>
              {avatar ? (
                <img
                  src={avatar}
                  alt={displayName}
                  style={{
                    width: 76,
                    height: 76,
                    borderRadius: '50%',
                    objectFit: 'cover',
                    border: '4px solid #FFFFFF',
                    backgroundColor: '#111827',
                  }}
                />
              ) : (
                <div
                  style={{
                    width: 76,
                    height: 76,
                    borderRadius: '50%',
                    backgroundColor: '#111827',
                    color: '#FFFFFF',
                    border: '4px solid #FFFFFF',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1.5rem',
                    fontWeight: 800,
                  }}
                >
                  {initials}
                </div>
              )}
              <span
                title={online ? 'Online' : 'Offline'}
                style={{
                  position: 'absolute',
                  bottom: 4,
                  right: 4,
                  width: 14,
                  height: 14,
                  borderRadius: '50%',
                  backgroundColor: online ? '#10B981' : '#9CA3AF',
                  border: '2.5px solid #FFFFFF',
                }}
              />
            </div>

            {!isSelf && profile?._id && (
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={handleFollowToggle}
                  disabled={toggling}
                  className="btn btn-press"
                  style={{
                    height: 36,
                    padding: '0 1rem',
                    fontSize: '0.8125rem',
                    borderRadius: '0.75rem',
                    backgroundColor: isFollowing ? '#EFF6FF' : '#111827',
                    color: isFollowing ? '#1D4ED8' : '#FFFFFF',
                    border: isFollowing ? '1px solid #BFDBFE' : '1px solid #111827',
                  }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                    {isFollowing ? 'how_to_reg' : 'person_add'}
                  </span>
                  <span>{toggling ? 'Updating...' : isFollowing ? 'Following' : 'Follow'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    closeProfileModal();
                    navigate(`/chat?userId=${profile._id}`);
                  }}
                  className="btn btn-secondary btn-press"
                  style={{ height: 36, padding: '0 0.75rem', fontSize: '0.8125rem' }}
                  title="Message on UniVibe Chat"
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 16 }}>chat_bubble</span>
                  <span>Message</span>
                </button>
              </div>
            )}
          </div>

          {loading && !profile?.name ? (
            <div style={{ padding: '2rem', textAlign: 'center' }}>
              <div className="spinner" style={{ margin: '0 auto 0.5rem' }} />
              <div style={{ fontSize: '0.8125rem', color: '#6B7280' }}>Loading user profile...</div>
            </div>
          ) : (
            <>
              <div style={{ marginBottom: '0.75rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#111827', margin: 0 }}>
                    {displayName}
                  </h2>
                  <span className={`badge ${profile?.role === 'teacher' ? 'badge-amber' : 'badge-green'}`}>
                    {profile?.role === 'teacher' ? 'Faculty' : 'Student'}
                  </span>
                  {profile?.followsYou && (
                    <span className="badge badge-blue">Follows you</span>
                  )}
                </div>
                <div style={{ fontSize: '0.8125rem', color: '#6B7280', marginTop: 2 }}>
                  @{username} • {online ? 'Online now' : 'Offline'}
                </div>
              </div>

              {error && (
                <div style={{ padding: '0.5rem 0.75rem', borderRadius: '0.5rem', backgroundColor: '#FEF2F2', color: '#B91C1C', fontSize: '0.75rem', marginBottom: '0.75rem' }}>
                  {error}
                </div>
              )}

              <p style={{ fontSize: '0.8125rem', color: '#374151', lineHeight: 1.55, marginBottom: '0.875rem' }}>
                {profile?.bio || 'UniVibe campus member collaborating on study guides, discussions, and coding challenges.'}
              </p>

              {/* Academic details */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.75rem', color: '#4B5563', marginBottom: '1rem', padding: '0.75rem', borderRadius: '0.75rem', backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                  <span className="material-symbols-outlined" style={{ fontSize: 15, color: '#6B7280' }}>school</span>
                  <span>{profile?.university || 'UniVibe University'}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                  <span className="material-symbols-outlined" style={{ fontSize: 15, color: '#6B7280' }}>apartment</span>
                  <span>
                    {profile?.department || 'Computer Engineering'}
                    {profile?.year ? ` • ${profile.year}` : ''}
                  </span>
                </div>
              </div>

              {/* Followers / Following / XP stats */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.625rem', marginBottom: '1rem' }}>
                <div style={{ padding: '0.625rem', borderRadius: '0.75rem', backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB', textAlign: 'center' }}>
                  <div style={{ fontSize: '1.125rem', fontWeight: 800, color: '#111827' }}>
                    {Number(profile?.followers ?? 0)}
                  </div>
                  <div style={{ fontSize: '0.6875rem', color: '#6B7280', fontWeight: 600 }}>Followers</div>
                </div>
                <div style={{ padding: '0.625rem', borderRadius: '0.75rem', backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB', textAlign: 'center' }}>
                  <div style={{ fontSize: '1.125rem', fontWeight: 800, color: '#111827' }}>
                    {Number(profile?.following ?? 0)}
                  </div>
                  <div style={{ fontSize: '0.6875rem', color: '#6B7280', fontWeight: 600 }}>Following</div>
                </div>
                <div style={{ padding: '0.625rem', borderRadius: '0.75rem', backgroundColor: '#FFFBEB', border: '1px solid #FDE68A', textAlign: 'center' }}>
                  <div style={{ fontSize: '1.125rem', fontWeight: 800, color: '#B45309' }}>
                    {Number(profile?.xp ?? 0)}
                  </div>
                  <div style={{ fontSize: '0.6875rem', color: '#92400E', fontWeight: 600 }}>Academic XP</div>
                </div>
              </div>

              {profile?._id && !String(profile._id).startsWith('f') && !String(profile._id).startsWith('n') && (
                <button
                  type="button"
                  onClick={() => {
                    closeProfileModal();
                    navigate(isSelf ? '/profile' : `/profile/${profile._id}`);
                  }}
                  className="btn btn-secondary"
                  style={{ width: '100%', fontSize: '0.8125rem' }}
                >
                  Open Full Profile Page
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
