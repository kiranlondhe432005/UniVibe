import { useEffect, useState } from 'react';
import axios from 'axios';
import { useAuth, API } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { getSessionFollowing, setSessionFollowing } from '../utils/sessionCache';

export default function SharePostModal({ post, postType = 'feed', onClose, onShared }) {
  const { user } = useAuth();
  const { isUserOnline } = useSocket();
  const initialFollowing = getSessionFollowing(user?._id);
  const [followingList, setFollowingList] = useState(() => initialFollowing || []);
  const [searchResults, setSearchResults] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(() => !initialFollowing);
  const [sendingTo, setSendingTo] = useState(null);
  const [sentIds, setSentIds] = useState(() => new Set());
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const cached = getSessionFollowing(user?._id);
    if (cached) {
      setFollowingList(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    axios
      .get(`${API}/users/following`)
      .then((res) => {
        if (!cancelled && Array.isArray(res.data)) {
          setFollowingList(res.data);
          setSessionFollowing(user?._id, res.data);
        }
      })
      .catch(() => {
        if (!cancelled && !cached) setFollowingList([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user?._id]);

  // Optional search fallback across registered users when query doesn't match following list
  useEffect(() => {
    const q = search.trim().replace(/^@/, '');
    if (!q) {
      setSearchResults([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const { data } = await axios.get(`${API}/chat/search`, { params: { q } });
        if (!cancelled && Array.isArray(data)) {
          setSearchResults(data);
        }
      } catch {}
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search]);

  if (!post) return null;

  const qLower = search.trim().replace(/^@/, '').toLowerCase();
  const filteredFollowing = followingList.filter(
    (u) =>
      !qLower ||
      u.name?.toLowerCase().includes(qLower) ||
      u.username?.toLowerCase().includes(qLower)
  );

  // Combine following list first, then any extra username search matches if searching
  const followingIdSet = new Set(followingList.map((u) => String(u._id)));
  const extraMatches = qLower
    ? searchResults.filter((u) => !followingIdSet.has(String(u._id)))
    : [];
  const displayList = [...filteredFollowing, ...extraMatches];

  const buildSharedPayload = () => {
    if (postType === 'note') {
      return {
        postType: 'note',
        postId: String(post._id),
        title: post.title || 'Study Guide',
        content: post.description || '',
        authorId: String(post.author?._id || ''),
        authorName: post.author?.name || post.author || 'UniVibe Author',
        authorUsername: post.author?.username || '',
        authorAvatar: post.author?.profilePicture || post.author?.avatar || '',
        course: post.course || '',
        fileName: post.fileName || '',
        link: `/notes?noteId=${encodeURIComponent(String(post._id))}`,
      };
    }

    return {
      postType: 'feed',
      postId: String(post._id),
      title: post.category ? `Feed • ${post.category}` : 'Campus Feed Post',
      content: post.caption || '',
      authorId: String(post.author?._id || ''),
      authorName: post.author?.name || 'Campus Member',
      authorUsername: post.author?.username || '',
      authorAvatar: post.author?.profilePicture || post.author?.avatar || '',
      imageUrl: post.imageUrl || '',
      link: `/feed?postId=${encodeURIComponent(String(post._id))}`,
    };
  };

  const handleShareToPerson = async (person) => {
    if (!person?._id || sendingTo || sentIds.has(String(person._id))) return;
    setSendingTo(String(person._id));
    setError('');
    try {
      await axios.post(`${API}/chat/messages`, {
        receiverId: String(person._id),
        messageType: 'shared_post',
        content:
          postType === 'note'
            ? `Shared a study note: ${post.title}`
            : `Shared a feed post by ${post.author?.name || 'Campus Member'}`,
        sharedPost: buildSharedPayload(),
      });
      setSentIds((prev) => {
        const next = new Set(prev);
        next.add(String(person._id));
        return next;
      });
      if (onShared) onShared(person);
    } catch (err) {
      setError(err?.response?.data?.message || 'Unable to share post. Please try again.');
    } finally {
      setSendingTo(null);
    }
  };

  return (
    <div
      onClick={onClose}
      className="anim-fade-in"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.58)',
        backdropFilter: 'blur(4px)',
        zIndex: 1050,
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
          maxWidth: 480,
          maxHeight: '85vh',
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: '#FFFFFF',
          padding: 0,
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '1.125rem 1.5rem',
            borderBottom: '1px solid #E5E7EB',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span className="material-symbols-outlined" style={{ color: '#2563EB', fontSize: 22 }}>
              send
            </span>
            <div>
              <h3 style={{ fontSize: '1.0625rem', fontWeight: 800, color: '#111827', margin: 0 }}>
                Share {postType === 'note' ? 'Study Note' : 'Feed Post'} to Chat
              </h3>
              <p style={{ fontSize: '0.75rem', color: '#6B7280', margin: 0 }}>
                Send directly to people you follow on UniVibe
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} style={{ color: '#6B7280' }}>
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        {/* Post preview snippet */}
        <div
          style={{
            margin: '0.875rem 1.5rem 0',
            padding: '0.75rem',
            borderRadius: '0.75rem',
            backgroundColor: '#F9FAFB',
            border: '1px solid #E5E7EB',
            fontSize: '0.75rem',
          }}
        >
          <div style={{ fontWeight: 700, color: '#111827', marginBottom: 2 }}>
            {postType === 'note' ? post.title : post.author?.name || 'Campus Member'}
          </div>
          <div style={{ color: '#4B5563', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {postType === 'note' ? post.description || post.course : post.caption}
          </div>
        </div>

        {/* Search Bar */}
        <div style={{ padding: '0.875rem 1.5rem 0.5rem' }}>
          <div style={{ position: 'relative' }}>
            <span
              className="material-symbols-outlined"
              style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', fontSize: 18, color: '#9CA3AF' }}
            >
              search
            </span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search following by name or @username..."
              className="form-input"
              style={{ paddingLeft: '2.25rem', fontSize: '0.8125rem' }}
            />
          </div>
        </div>

        {error && (
          <div style={{ margin: '0.25rem 1.5rem', padding: '0.5rem 0.75rem', borderRadius: '0.5rem', backgroundColor: '#FEF2F2', color: '#B91C1C', fontSize: '0.75rem' }}>
            {error}
          </div>
        )}

        {/* List */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '0.5rem 1.5rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {loading ? (
            <div style={{ padding: '2rem', textAlign: 'center', color: '#6B7280', fontSize: '0.8125rem' }}>
              <div className="spinner" style={{ margin: '0 auto 0.5rem' }} />
              Loading your following list...
            </div>
          ) : displayList.length === 0 ? (
            <div style={{ padding: '2rem 1rem', textAlign: 'center', color: '#6B7280', fontSize: '0.8125rem' }}>
              {followingList.length === 0
                ? 'You are not following anyone yet. Follow classmates or type a @username above to share.'
                : 'No matching users found.'}
            </div>
          ) : (
            displayList.map((person) => {
              const pid = String(person._id);
              const isSent = sentIds.has(pid);
              const isSending = sendingTo === pid;
              const online = Boolean(person.online || isUserOnline(pid));
              const avatar = person.profilePicture || person.avatar;
              const initials = (person.name || 'UV')
                .split(' ')
                .map((n) => n[0])
                .join('')
                .slice(0, 2)
                .toUpperCase();

              return (
                <div
                  key={pid}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.75rem',
                    padding: '0.625rem 0.75rem',
                    borderRadius: '0.75rem',
                    border: '1px solid #E5E7EB',
                    backgroundColor: '#FFFFFF',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0 }}>
                    <div style={{ position: 'relative', flexShrink: 0 }}>
                      {avatar ? (
                        <img
                          src={avatar}
                          alt={person.name}
                          style={{ width: 38, height: 38, borderRadius: '50%', objectFit: 'cover' }}
                        />
                      ) : (
                        <div
                          style={{
                            width: 38,
                            height: 38,
                            borderRadius: '50%',
                            backgroundColor: '#111827',
                            color: '#FFFFFF',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 700,
                            fontSize: '0.75rem',
                          }}
                        >
                          {initials}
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
                          backgroundColor: online ? '#10B981' : '#9CA3AF',
                          border: '2px solid #FFFFFF',
                        }}
                      />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#111827', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {person.name}
                      </div>
                      <div style={{ fontSize: '0.6875rem', color: '#6B7280', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        @{person.username} • {person.role === 'teacher' ? 'Faculty' : 'Student'}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isSent || isSending}
                    onClick={() => handleShareToPerson(person)}
                    className="btn btn-press"
                    style={{
                      height: 32,
                      padding: '0 0.875rem',
                      fontSize: '0.75rem',
                      borderRadius: '0.5rem',
                      backgroundColor: isSent ? '#DCFCE7' : '#111827',
                      color: isSent ? '#15803D' : '#FFFFFF',
                      border: isSent ? '1px solid #86EFAC' : 'none',
                      flexShrink: 0,
                    }}
                  >
                    {isSent ? 'Sent ✓' : isSending ? 'Sharing...' : 'Share'}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
