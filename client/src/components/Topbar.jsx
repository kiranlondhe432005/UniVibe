import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth, API, getUsersDb } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { getStoredNotes } from '../data/notesStore';
import ThemeBulbModal from './ThemeBulbModal';

export default function Topbar({ onSearch }) {
  const { user, unreadNotifications, followUser, setMobileNavOpen, theme } = useAuth();
  const { openProfileModal } = useSocket() || {};
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [showQuickMenu, setShowQuickMenu] = useState(false);
  const [showThemeModal, setShowThemeModal] = useState(false);
  const [searchResults, setSearchResults] = useState({ users: [], notes: [] });
  const [searching, setSearching] = useState(false);
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);
  const searchWrapRef = useRef(null);

  const getInitials = (name) => {
    if (!name) return 'UV';
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .substring(0, 2)
      .toUpperCase();
  };

  // Close search dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target)) {
        setShowSearchDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Debounced live database search for students, teachers, and notes
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSearchResults({ users: [], notes: [] });
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(async () => {
      let dbUsers = [];
      let dbNotes = [];

      try {
        const { data } = await axios.get(`${API}/users/search`, {
          params: { q: trimmed },
        });
        dbUsers = Array.isArray(data?.users) ? data.users : [];
        dbNotes = Array.isArray(data?.notes) ? data.notes : [];
      } catch {
        // Fallback to local stores if API is offline
        const lower = trimmed.toLowerCase();
        const localUsers = Object.values(getUsersDb());
        dbUsers = localUsers.filter(
          (u) =>
            u.name?.toLowerCase().includes(lower) ||
            u.username?.toLowerCase().includes(lower) ||
            u.email?.toLowerCase().includes(lower) ||
            u.department?.toLowerCase().includes(lower)
        );
        const localNotes = getStoredNotes();
        dbNotes = localNotes.filter(
          (n) =>
            n.title?.toLowerCase().includes(lower) ||
            n.course?.toLowerCase().includes(lower) ||
            n.subject?.toLowerCase().includes(lower)
        );
      }

      if (!cancelled) {
        setSearchResults({ users: dbUsers.slice(0, 6), notes: dbNotes.slice(0, 6) });
        setSearching(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (onSearch) {
      onSearch(query);
    } else if (query.trim()) {
      if (searchResults.users.length > 0 && searchResults.notes.length === 0) {
        setShowSearchDropdown(false);
        navigate(`/profile/${searchResults.users[0]._id}`);
      } else {
        setShowSearchDropdown(false);
        navigate(`/notes?search=${encodeURIComponent(query.trim())}`);
      }
    }
  };

  const handleQuickFollow = async (e, targetUser) => {
    e.stopPropagation();
    e.preventDefault();
    if (!targetUser?._id || String(targetUser._id) === String(user?._id)) return;
    try {
      const res = await followUser(targetUser._id);
      if (res) {
        setSearchResults((prev) => ({
          ...prev,
          users: prev.users.map((u) =>
            String(u._id) === String(targetUser._id)
              ? { ...u, followers: res.followers ?? u.followers }
              : u
          ),
        }));
      }
    } catch {}
  };

  const isFollowingTarget = (targetId) =>
    Array.isArray(user?.followingIds) && user.followingIds.map(String).includes(String(targetId));

  return (
    <header className="uv-topbar">
      {/* Mobile Menu + Search Input and Quick Create */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', flex: 1, minWidth: 0, maxWidth: 560 }}>
        <button
          type="button"
          className="uv-mobile-menu-btn"
          onClick={() => setMobileNavOpen?.(true)}
          aria-label="Open navigation menu"
          title="Menu"
        >
          <span className="material-symbols-outlined" style={{ fontSize: 20 }}>menu</span>
        </button>
        <div ref={searchWrapRef} style={{ position: 'relative', flex: 1, minWidth: 0 }}>
          <form onSubmit={handleSearchSubmit} style={{ position: 'relative', width: '100%', display: 'flex', alignItems: 'center' }}>
            <span
              className="material-symbols-outlined"
              style={{
                position: 'absolute',
                left: '0.875rem',
                color: '#9CA3AF',
                fontSize: 19,
                pointerEvents: 'none',
              }}
            >
              search
            </span>
            <input
              type="text"
              value={query}
              onFocus={() => {
                if (query.trim()) setShowSearchDropdown(true);
              }}
              onChange={(e) => {
                const val = e.target.value;
                setQuery(val);
                setShowSearchDropdown(Boolean(val.trim()));
                if (onSearch) onSearch(val);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setShowSearchDropdown(false);
              }}
              placeholder="Search students, faculty, or notes..."
              style={{
                width: '100%',
                paddingLeft: '2.5rem',
                paddingRight: query ? '2.25rem' : '1rem',
                paddingTop: '0.5rem',
                paddingBottom: '0.5rem',
                borderRadius: '0.75rem',
                backgroundColor: '#F9FAFB',
                border: '1px solid #E5E7EB',
                color: '#111827',
                fontSize: '0.8125rem',
                outline: 'none',
                transition: 'all 0.15s ease',
              }}
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setShowSearchDropdown(false);
                  if (onSearch) onSearch('');
                }}
                style={{
                  position: 'absolute',
                  right: '0.625rem',
                  color: '#9CA3AF',
                  display: 'flex',
                  alignItems: 'center',
                }}
                aria-label="Clear search"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 17 }}>close</span>
              </button>
            )}
          </form>

          {/* Live Database Search Results Dropdown */}
          {showSearchDropdown && query.trim() && (
            <div
              style={{
                position: 'absolute',
                top: 'calc(100% + 6px)',
                left: 0,
                right: 0,
                backgroundColor: '#FFFFFF',
                borderRadius: '0.875rem',
                border: '1px solid #E5E7EB',
                boxShadow: '0 14px 32px rgba(0,0,0,0.12)',
                zIndex: 70,
                maxHeight: 420,
                overflowY: 'auto',
                padding: '0.5rem',
              }}
            >
              {searching ? (
                <div style={{ padding: '1rem', textAlign: 'center', fontSize: '0.75rem', color: '#6B7280' }}>
                  Searching campus database...
                </div>
              ) : searchResults.users.length === 0 && searchResults.notes.length === 0 ? (
                <div style={{ padding: '1rem', textAlign: 'center', fontSize: '0.75rem', color: '#6B7280' }}>
                  No students or notes found matching &ldquo;{query.trim()}&rdquo;.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {searchResults.users.length > 0 && (
                    <div>
                      <div style={{ padding: '0.25rem 0.5rem', fontSize: '0.6875rem', fontWeight: 700, color: '#6B7280', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                        Students & Faculty
                      </div>
                      {searchResults.users.map((u) => {
                        const isSelf = String(u._id) === String(user?._id);
                        const following = isFollowingTarget(u._id);
                        return (
                          <div
                            key={u._id}
                            onClick={() => {
                              setShowSearchDropdown(false);
                              if (isSelf) {
                                navigate('/profile');
                              } else if (openProfileModal) {
                                openProfileModal(u);
                              } else {
                                navigate(`/profile/${u._id}`);
                              }
                            }}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '0.625rem',
                              padding: '0.5rem 0.625rem',
                              borderRadius: '0.625rem',
                              cursor: 'pointer',
                              transition: 'background-color 0.15s',
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.backgroundColor = '#F9FAFB';
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.backgroundColor = 'transparent';
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', minWidth: 0 }}>
                              {u.profilePicture ? (
                                <img
                                  src={u.profilePicture}
                                  alt={u.name}
                                  style={{ width: 32, height: 32, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                                />
                              ) : (
                                <div
                                  style={{
                                    width: 32,
                                    height: 32,
                                    borderRadius: '50%',
                                    backgroundColor: '#111827',
                                    color: '#FFFFFF',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: '0.75rem',
                                    fontWeight: 700,
                                    flexShrink: 0,
                                  }}
                                >
                                  {getInitials(u.name)}
                                </div>
                              )}
                              <div style={{ minWidth: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                                  <span style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#111827', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    {u.name}
                                  </span>
                                  <span
                                    style={{
                                      fontSize: '0.625rem',
                                      fontWeight: 700,
                                      padding: '1px 6px',
                                      borderRadius: 9999,
                                      backgroundColor: u.role === 'teacher' ? '#FEF3C7' : '#DCFCE7',
                                      color: u.role === 'teacher' ? '#B45309' : '#15803D',
                                    }}
                                  >
                                    {u.role === 'teacher' ? 'Faculty' : 'Student'}
                                  </span>
                                </div>
                                <div style={{ fontSize: '0.6875rem', color: '#6B7280', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {u.department || 'Computer Engineering'} • {u.followers ?? 0} followers
                                </div>
                              </div>
                            </div>

                            {isSelf ? (
                              <span style={{ fontSize: '0.6875rem', fontWeight: 600, color: '#6B7280', padding: '0.25rem 0.5rem' }}>
                                You
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => handleQuickFollow(e, u)}
                                style={{
                                  padding: '0.3rem 0.65rem',
                                  borderRadius: '0.5rem',
                                  border: following ? '1px solid #BFDBFE' : '1px solid #E5E7EB',
                                  backgroundColor: following ? '#EFF6FF' : '#111827',
                                  color: following ? '#1D4ED8' : '#FFFFFF',
                                  fontSize: '0.6875rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  flexShrink: 0,
                                }}
                              >
                                {following ? 'Following' : 'Follow'}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {searchResults.notes.length > 0 && (
                    <div>
                      <div style={{ padding: '0.25rem 0.5rem', fontSize: '0.6875rem', fontWeight: 700, color: '#6B7280', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                        Notes & Study Guides
                      </div>
                      {searchResults.notes.map((n) => (
                        <div
                          key={n._id}
                          onClick={() => {
                            setShowSearchDropdown(false);
                            navigate(`/notes?search=${encodeURIComponent(n.title)}`);
                          }}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '0.625rem',
                            padding: '0.5rem 0.625rem',
                            borderRadius: '0.625rem',
                            cursor: 'pointer',
                            transition: 'background-color 0.15s',
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.backgroundColor = '#F9FAFB';
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.backgroundColor = 'transparent';
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', minWidth: 0 }}>
                            <div
                              style={{
                                width: 32,
                                height: 32,
                                borderRadius: '0.5rem',
                                backgroundColor: '#DCFCE7',
                                color: '#16A34A',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                              }}
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: 18 }}>description</span>
                            </div>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#111827', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {n.title}
                              </div>
                              <div style={{ fontSize: '0.6875rem', color: '#6B7280' }}>
                                {n.course || 'General'} • by {n.author?.name || 'Peer'}
                              </div>
                            </div>
                          </div>
                          {n.verified && (
                            <span className="material-symbols-outlined" style={{ fontSize: 16, color: '#16A34A', flexShrink: 0 }}>
                              verified
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div style={{ position: 'relative' }}>
          <button
            type="button"
            onClick={() => setShowQuickMenu(!showQuickMenu)}
            style={{
              height: 36,
              padding: '0 0.875rem',
              borderRadius: '0.75rem',
              backgroundColor: '#FFFFFF',
              border: '1px solid #E5E7EB',
              color: '#111827',
              fontSize: '0.8125rem',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '0.375rem',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
            }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
              add
            </span>
            <span className="uv-hide-xs">New</span>
          </button>

          {showQuickMenu && (
            <div
              style={{
                position: 'absolute',
                top: 44,
                left: 0,
                width: 180,
                backgroundColor: '#FFFFFF',
                borderRadius: '0.75rem',
                border: '1px solid #E5E7EB',
                boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)',
                padding: '0.5rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.25rem',
                zIndex: 60,
              }}
            >
              <Link
                to="/notes"
                onClick={() => setShowQuickMenu(false)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0.5rem 0.75rem',
                  borderRadius: '0.5rem',
                  fontSize: '0.8125rem',
                  color: '#111827',
                  fontWeight: 500,
                }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 18, color: '#16A34A' }}>
                  description
                </span>
                Upload Notes
              </Link>
              <Link
                to="/feed"
                onClick={() => setShowQuickMenu(false)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0.5rem 0.75rem',
                  borderRadius: '0.5rem',
                  fontSize: '0.8125rem',
                  color: '#111827',
                  fontWeight: 500,
                }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 18, color: '#EA580C' }}>
                  dynamic_feed
                </span>
                Post to Feed
              </Link>
              <Link
                to="/events"
                onClick={() => setShowQuickMenu(false)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0.5rem 0.75rem',
                  borderRadius: '0.5rem',
                  fontSize: '0.8125rem',
                  color: '#111827',
                  fontWeight: 500,
                }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 18, color: '#3B82F6' }}>
                  calendar_month
                </span>
                Host Event
              </Link>
              <Link
                to="/discussions"
                onClick={() => setShowQuickMenu(false)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0.5rem 0.75rem',
                  borderRadius: '0.5rem',
                  fontSize: '0.8125rem',
                  color: '#111827',
                  fontWeight: 500,
                }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 18, color: '#8B5CF6' }}>
                  forum
                </span>
                Start Discussion
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Action icons & User indicator */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <button
            type="button"
            onClick={() => setShowThemeModal(true)}
            style={{
              position: 'relative',
              height: 36,
              padding: '0 0.7rem',
              borderRadius: '0.75rem',
              backgroundColor: '#FFFFFF',
              border: '1px solid #E5E7EB',
              color: '#111827',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.375rem',
              fontSize: '0.8125rem',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'all 0.15s',
            }}
            title={theme === 'dark' ? 'Dark Mode (Click to pull bulb cord)' : 'Light Mode (Click to pull bulb cord)'}
            aria-label="Toggle Light and Dark Mode"
          >
            <span
              className="material-symbols-outlined"
              style={{
                fontSize: 18,
                color: theme === 'dark' ? '#60A5FA' : '#D97706',
                fontVariationSettings: "'FILL' 1",
              }}
            >
              {theme === 'dark' ? 'dark_mode' : 'lightbulb'}
            </span>
            <span className="uv-hide-mobile">{theme === 'dark' ? 'Dark' : 'Light'}</span>
          </button>

          <Link
            to="/notifications"
            style={{
              position: 'relative',
              width: 36,
              height: 36,
              borderRadius: '0.75rem',
              backgroundColor: '#FFFFFF',
              border: '1px solid #E5E7EB',
              color: '#6B7280',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              transition: 'all 0.15s',
            }}
            title="Notifications"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 19 }}>
              notifications
            </span>
            {unreadNotifications > 0 && (
              <span
                style={{
                  position: 'absolute',
                  top: 5,
                  right: 5,
                  minWidth: 16,
                  height: 16,
                  padding: '0 4px',
                  borderRadius: 9999,
                  backgroundColor: '#EF4444',
                  color: '#FFFFFF',
                  fontSize: '0.625rem',
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 0 0 2px #FFFFFF',
                }}
              >
                {unreadNotifications}
              </span>
            )}
          </Link>
        </div>

        <div style={{ width: 1, height: 24, backgroundColor: '#E5E7EB' }} />

        {/* User Pill with online beacon */}
        <Link
          to="/profile"
          style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', textDecoration: 'none' }}
        >
          <div style={{ position: 'relative' }}>
            {user?.profilePicture ? (
              <img
                src={user.profilePicture}
                alt={user?.name || 'Profile'}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: '50%',
                  objectFit: 'cover',
                  border: '1.5px solid #111827',
                }}
              />
            ) : (
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: '50%',
                  backgroundColor: '#111827',
                  color: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.8125rem',
                  fontWeight: 700,
                }}
              >
                {getInitials(user?.name)}
              </div>
            )}
            <span
              style={{
                position: 'absolute',
                bottom: 0,
                right: 0,
                width: 10,
                height: 10,
                borderRadius: '50%',
                backgroundColor: '#10B981',
                boxShadow: '0 0 0 2px #FFFFFF',
              }}
              title="Online"
            />
          </div>
          <div className="uv-hide-mobile" style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
            <span style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#111827', lineHeight: 1.2, maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {user?.name || (user?.role === 'teacher' ? 'Faculty Member' : 'Campus Scholar')}
            </span>
            <span style={{ fontSize: '0.6875rem', color: user?.role === 'teacher' ? '#B45309' : '#10B981', fontWeight: 600 }}>
              {user?.role === 'teacher' ? 'Faculty • Online' : 'Student • Online'}
            </span>
          </div>
        </Link>
      </div>
      <ThemeBulbModal isOpen={showThemeModal} onClose={() => setShowThemeModal(false)} />
    </header>
  );
}
