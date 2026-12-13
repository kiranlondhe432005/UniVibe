import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import Topbar from '../components/Topbar';
import SharePostModal from '../components/SharePostModal';
import { useAuth, API } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { resolveBackendUrl } from '../config/api';
import axios from 'axios';

function normalizeServerPost(p, currentUserId) {
  const likesArr = Array.isArray(p.likes) ? p.likes : [];
  const commentsArr = Array.isArray(p.comments) ? p.comments : [];
  const imageUrl = p.imageUrl ? resolveBackendUrl(p.imageUrl) : '';

  return {
    _id: p._id,
    author: {
      _id: p.author?._id,
      name: p.author?.name || 'Campus Member',
      username: p.author?.username || '',
      profilePicture: p.author?.profilePicture || p.author?.avatar || '',
      avatar: p.author?.profilePicture || p.author?.avatar || '',
      university: p.author?.university || 'University',
      dept: p.author?.department || p.author?.dept || 'Engineering',
      role: p.author?.role || 'student',
    },
    timeAgo: p.timeAgo || (p.createdAt ? new Date(p.createdAt).toLocaleDateString() : 'Just now'),
    caption: p.caption || '',
    imageUrl,
    tags: Array.isArray(p.tags) ? p.tags : [],
    category: p.category || 'results',
    likesCount: p.likesCount ?? likesArr.length,
    commentsCount: p.commentsCount ?? commentsArr.length,
    comments: commentsArr,
    isLiked: currentUserId ? likesArr.some((id) => String(id) === String(currentUserId)) : Boolean(p.isLiked),
    isBookmarked: Boolean(p.isBookmarked),
  };
}

export default function Feed() {
  const { user, incrementStat, followUser } = useAuth();
  const { socket, openProfileModal } = useSocket();
  const [searchParams] = useSearchParams();
  const highlightedPostId = searchParams.get('postId');
  const [posts, setPosts] = useState([]);
  const [topContributors, setTopContributors] = useState([]);
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [category, setCategory] = useState('all');
  const [showPostModal, setShowPostModal] = useState(false);
  const [sharePostTarget, setSharePostTarget] = useState(null);
  const [toastMessage, setToastMessage] = useState('');
  const [openCommentsId, setOpenCommentsId] = useState(null);
  const [commentInput, setCommentInput] = useState('');

  // Post form
  const [newCaption, setNewCaption] = useState('');
  const [newCategory, setNewCategory] = useState('results');
  const [newImageUrl, setNewImageUrl] = useState('');
  const [selectedImageFile, setSelectedImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [newTags, setNewTags] = useState('#Result, #CampusLife');
  const [submitting, setSubmitting] = useState(false);
  const imageFileInputRef = useRef(null);

  const safeCacheFeed = (items) => {
    try {
      localStorage.setItem('uvCampusFeed', JSON.stringify(items));
    } catch {
      try {
        const compact = items.slice(0, 20).map((p) => ({
          ...p,
          imageUrl: typeof p.imageUrl === 'string' && p.imageUrl.startsWith('data:') && p.imageUrl.length > 4096 ? '' : p.imageUrl,
        }));
        localStorage.setItem('uvCampusFeed', JSON.stringify(compact));
      } catch {}
    }
  };

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      axios.get(`${API}/feed`).catch(() => null),
      axios.get(`${API}/users/leaderboard`).catch(() => null),
    ])
      .then(([feedRes, lbRes]) => {
        if (cancelled) return;
        if (Array.isArray(feedRes?.data)) {
          const normalized = feedRes.data.map((p) => normalizeServerPost(p, user?._id));
          setPosts(normalized);
          safeCacheFeed(normalized);
        }
        if (Array.isArray(lbRes?.data)) {
          setTopContributors(lbRes.data.slice(0, 4));
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingFeed(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user?._id]);

  // Real-time Socket.IO sync for posts, likes, comments & deletes
  useEffect(() => {
    if (!socket) return;
    const onFeedCreated = (post) => {
      if (!post?._id) return;
      const normalized = normalizeServerPost(post, user?._id);
      setPosts((prev) => {
        if (prev.some((p) => String(p._id) === String(normalized._id))) return prev;
        const next = [normalized, ...prev];
        safeCacheFeed(next);
        return next;
      });
    };
    const onFeedLiked = ({ postId, userId, likesCount, liked } = {}) => {
      if (!postId) return;
      setPosts((prev) => {
        const next = prev.map((p) => {
          if (String(p._id) !== String(postId)) return p;
          const isMe = user?._id && String(userId) === String(user._id);
          return {
            ...p,
            likesCount: typeof likesCount === 'number' ? likesCount : p.likesCount,
            isLiked: isMe ? Boolean(liked) : p.isLiked,
          };
        });
        safeCacheFeed(next);
        return next;
      });
    };
    const onFeedCommented = ({ postId, comment, commentsCount } = {}) => {
      if (!postId || !comment) return;
      setPosts((prev) => {
        const next = prev.map((p) => {
          if (String(p._id) !== String(postId)) return p;
          const existing = Array.isArray(p.comments) ? p.comments : [];
          if (comment._id && existing.some((c) => String(c._id) === String(comment._id))) return p;
          const nextComments = [...existing, comment];
          return {
            ...p,
            comments: nextComments,
            commentsCount: typeof commentsCount === 'number' ? commentsCount : nextComments.length,
          };
        });
        safeCacheFeed(next);
        return next;
      });
    };
    const onFeedDeleted = ({ postId } = {}) => {
      if (!postId) return;
      setPosts((prev) => {
        const next = prev.filter((p) => String(p._id) !== String(postId));
        safeCacheFeed(next);
        return next;
      });
    };

    socket.on('feed:created', onFeedCreated);
    socket.on('feed:liked', onFeedLiked);
    socket.on('feed:commented', onFeedCommented);
    socket.on('feed:deleted', onFeedDeleted);
    return () => {
      socket.off('feed:created', onFeedCreated);
      socket.off('feed:liked', onFeedLiked);
      socket.off('feed:commented', onFeedCommented);
      socket.off('feed:deleted', onFeedDeleted);
    };
  }, [socket, user?._id]);

  useEffect(() => {
    if (!highlightedPostId) return;
    setCategory('all');
    const timer = setTimeout(() => {
      const el = document.getElementById(`feed-post-${highlightedPostId}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 250);
    return () => clearTimeout(timer);
  }, [highlightedPostId, posts.length]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const handleImageFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please select a valid image file.');
      return;
    }
    setSelectedImageFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      setImagePreview(String(reader.result || ''));
    };
    reader.readAsDataURL(file);
  };

  const handleLike = async (id) => {
    // Optimistic immediate toggle on click
    setPosts((prev) => {
      const updated = prev.map((p) => {
        if (String(p._id) === String(id)) {
          const nextLiked = !p.isLiked;
          return {
            ...p,
            isLiked: nextLiked,
            likesCount: Math.max(0, (p.likesCount || 0) + (nextLiked ? 1 : -1)),
          };
        }
        return p;
      });
      safeCacheFeed(updated);
      return updated;
    });

    try {
      const { data } = await axios.post(`${API}/feed/${id}/like`);
      if (data && typeof data.likes === 'number') {
        setPosts((prev) => {
          const synced = prev.map((p) =>
            String(p._id) === String(id)
              ? { ...p, likesCount: data.likes, isLiked: Boolean(data.liked) }
              : p
          );
          safeCacheFeed(synced);
          return synced;
        });
      }
    } catch {
      // Revert optimistic toggle if request failed
      setPosts((prev) => {
        const reverted = prev.map((p) => {
          if (String(p._id) === String(id)) {
            const nextLiked = !p.isLiked;
            return {
              ...p,
              isLiked: nextLiked,
              likesCount: Math.max(0, (p.likesCount || 0) + (nextLiked ? 1 : -1)),
            };
          }
          return p;
        });
        safeCacheFeed(reverted);
        return reverted;
      });
      showToast('Unable to update like right now.');
    }
  };

  const handleBookmark = (id) => {
    setPosts((prev) => {
      const updated = prev.map((p) => (p._id === id ? { ...p, isBookmarked: !p.isBookmarked } : p));
      safeCacheFeed(updated);
      return updated;
    });
    showToast('Saved to your Feed Bookmarks 🔖');
  };

  const handleAddComment = async (postId) => {
    const text = commentInput.trim();
    if (!text) return;
    setCommentInput('');

    try {
      const { data: savedComment } = await axios.post(`${API}/feed/${postId}/comment`, { text });
      if (savedComment) {
        setPosts((prev) => {
          const updated = prev.map((p) => {
            if (String(p._id) !== String(postId)) return p;
            const existing = Array.isArray(p.comments) ? p.comments : [];
            if (savedComment._id && existing.some((c) => String(c._id) === String(savedComment._id))) {
              return p;
            }
            const nextComments = [...existing, savedComment];
            return { ...p, comments: nextComments, commentsCount: nextComments.length };
          });
          safeCacheFeed(updated);
          return updated;
        });
      }
      showToast('Comment added!');
    } catch {
      setCommentInput(text);
      showToast('Unable to post comment.');
    }
  };

  const handleDeletePost = async (id) => {
    if (!window.confirm('Delete this post from Campus Feed?')) return;
    try {
      await axios.delete(`${API}/feed/${id}`).catch(() => {});
    } catch (e) {}
    setPosts((prev) => {
      const updated = prev.filter((p) => p._id !== id);
      safeCacheFeed(updated);
      return updated;
    });
    showToast('Post deleted from Feed.');
  };

  const handleCreatePost = async (e) => {
    e.preventDefault();
    if (!newCaption.trim()) return;
    setSubmitting(true);

    const parsedTags = newTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    let createdPost = null;

    try {
      if (selectedImageFile) {
        const formData = new FormData();
        formData.append('image', selectedImageFile);
        formData.append('caption', newCaption.trim());
        formData.append('category', newCategory);
        formData.append('tags', parsedTags.join(','));
        const res = await axios.post(`${API}/feed`, formData);
        if (res?.data?._id) {
          createdPost = normalizeServerPost(res.data, user?._id);
        }
      } else {
        const res = await axios.post(`${API}/feed`, {
          imageUrl: newImageUrl.trim(),
          caption: newCaption.trim(),
          category: newCategory,
          tags: parsedTags,
        });
        if (res?.data?._id) {
          createdPost = normalizeServerPost(res.data, user?._id);
        }
      }
    } catch (err) {
      showToast(err?.response?.data?.message || 'Unable to publish post right now.');
      setSubmitting(false);
      return;
    }

    if (!createdPost) {
      showToast('Unable to publish post right now.');
      setSubmitting(false);
      return;
    }

    setPosts((prev) => {
      if (prev.some((p) => String(p._id) === String(createdPost._id))) return prev;
      const updated = [createdPost, ...prev];
      safeCacheFeed(updated);
      return updated;
    });
    incrementStat('feedCount', 1);
    setShowPostModal(false);
    showToast('🚀 Post published to Campus Feed (+10 XP)!');
    setNewCaption('');
    setNewImageUrl('');
    setSelectedImageFile(null);
    setImagePreview('');
    setSubmitting(false);
  };

  const filterChips = [
    { id: 'all', label: '🔥 All Feed' },
    { id: 'results', label: '🏆 Results & Achievements' },
    { id: 'projects', label: '💻 Projects & Hackathons' },
    { id: 'updates', label: '📢 Campus Updates' },
    { id: 'faculty', label: '👨‍🏫 Faculty Notices' },
  ];

  const filteredPosts = posts.filter((p) => {
    if (category === 'all') return true;
    return p.category === category;
  });

  const featuredPost = posts[0] || null;

  return (
    <div className="sidebar-layout">
      <Sidebar />
      <div className="main-content">
        <Topbar />
        <main className="uv-main">
          <div className="uv-page-inner" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            {/* Header Banner */}
            <div className="card anim-fade-in-up" style={{ padding: '2rem', backgroundColor: '#FFFFFF', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1.25rem' }}>
              <div style={{ maxWidth: 640 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem', flexWrap: 'wrap' }}>
                  <span className="badge badge-amber">
                    <span className="material-symbols-outlined" style={{ fontSize: 14 }}>dynamic_feed</span> CAMPUS NEXUS
                  </span>
                  <span className="badge badge-green">
                    <span className="material-symbols-outlined" style={{ fontSize: 14 }}>campaign</span> Student &amp; Faculty Updates
                  </span>
                </div>
                <h1 style={{ fontSize: '2rem', fontWeight: 800, color: '#111827', letterSpacing: '-0.02em', marginBottom: '0.375rem' }}>
                  Campus Feed
                </h1>
                <p style={{ fontSize: '0.875rem', color: '#6B7280', lineHeight: 1.5 }}>
                  Share semester results, project milestones, certificates, and official faculty announcements with your campus community.
                </p>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <button
                  onClick={() => setShowPostModal(true)}
                  className="btn btn-primary btn-press"
                  style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 18 }}>add</span>
                  <span>Create Post</span>
                </button>
              </div>
            </div>

            {/* Filter Chips Bar */}
            <div style={{ display: 'flex', gap: '0.5rem', overflowX: 'auto', paddingBottom: '0.25rem' }}>
              {filterChips.map((chip) => (
                <button
                  key={chip.id}
                  onClick={() => setCategory(chip.id)}
                  style={{
                    padding: '0.5rem 1rem',
                    borderRadius: '0.75rem',
                    fontSize: '0.8125rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    border: '1px solid',
                    backgroundColor: category === chip.id ? '#111827' : '#FFFFFF',
                    color: category === chip.id ? '#FFFFFF' : '#4B5563',
                    borderColor: category === chip.id ? '#111827' : '#E5E7EB',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
                    whiteSpace: 'nowrap',
                    transition: 'all 0.15s',
                  }}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            {/* Main 2-column feed layout */}
            <div className="uv-grid-feed">
              {/* Left Column: Feed Stream */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                {loadingFeed ? (
                  <div className="card" style={{ padding: '3rem', backgroundColor: '#FFFFFF', textAlign: 'center' }}>
                    <div className="spinner" style={{ margin: '0 auto 0.75rem' }} />
                    <div style={{ fontSize: '0.875rem', fontWeight: 600, color: '#6B7280' }}>Loading live campus feed...</div>
                  </div>
                ) : filteredPosts.length === 0 ? (
                  <div className="card" style={{ padding: '3rem', backgroundColor: '#FFFFFF', textAlign: 'center' }}>
                    <span className="material-symbols-outlined" style={{ fontSize: 44, color: '#9CA3AF', marginBottom: '0.5rem' }}>dynamic_feed</span>
                    <h3 style={{ fontSize: '1.125rem', fontWeight: 700, color: '#111827' }}>No posts in this category yet</h3>
                    <p style={{ fontSize: '0.8125rem', color: '#6B7280', marginBottom: '1rem' }}>Be the first student or teacher to share a result, project, or update!</p>
                    <button onClick={() => setShowPostModal(true)} className="btn btn-primary">Create First Post</button>
                  </div>
                ) : (
                  filteredPosts.map((p) => {
                    const canDelete =
                      user?.role === 'teacher' ||
                      (p.author?._id && String(p.author._id) === String(user?._id)) ||
                      p.author?.name === user?.name;
                    const isTeacherAuthor = p.author?.role === 'teacher';
                    const isSelfAuthor = p.author?._id && String(p.author._id) === String(user?._id);
                    const followingIds = Array.isArray(user?.followingIds) ? user.followingIds.map(String) : [];
                    const isFollowingAuthor = p.author?._id ? followingIds.includes(String(p.author._id)) : false;
                    const isHighlighted = highlightedPostId && String(p._id) === String(highlightedPostId);

                    return (
                      <article
                        key={p._id}
                        id={`feed-post-${p._id}`}
                        className="card hover-lift anim-fade-in-up"
                        style={{
                          padding: '1.5rem',
                          backgroundColor: '#FFFFFF',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '1rem',
                          border: isHighlighted ? '2px solid #2563EB' : undefined,
                          boxShadow: isHighlighted ? '0 0 0 4px rgba(37, 99, 235, 0.14)' : undefined,
                        }}
                      >
                        {/* Author header */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <div
                            onClick={() => openProfileModal(p.author)}
                            style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', cursor: 'pointer' }}
                            title="View profile"
                          >
                            {p.author?.profilePicture || p.author?.avatar ? (
                              <img
                                src={p.author.profilePicture || p.author.avatar}
                                alt={p.author?.name}
                                style={{ width: 40, height: 40, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                              />
                            ) : (
                              <div style={{ width: 40, height: 40, borderRadius: '50%', backgroundColor: isTeacherAuthor ? '#FEF3C7' : '#EDE9FE', color: isTeacherAuthor ? '#B45309' : '#6D28D9', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.8125rem', flexShrink: 0 }}>
                                {(p.author?.name || 'UV').split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()}
                              </div>
                            )}
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '0.875rem', fontWeight: 700, color: '#111827' }}>{p.author?.name}</span>
                                <span className={`badge ${isTeacherAuthor ? 'badge-amber' : 'badge-gray'}`} style={{ fontSize: '0.625rem' }}>
                                  {isTeacherAuthor ? 'Faculty' : 'Student'}
                                </span>
                                <span style={{ fontSize: '0.75rem', color: '#6B7280' }}>• {p.author?.university}</span>
                              </div>
                              <span style={{ fontSize: '0.6875rem', color: '#9CA3AF' }}>
                                {p.author?.username ? `@${p.author.username} • ` : ''}{p.timeAgo}
                              </span>
                            </div>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            {!isSelfAuthor && p.author?._id && (
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    const res = await followUser(p.author._id);
                                    if (res) {
                                      showToast(
                                        res.following
                                          ? `Followed ${p.author.name}!`
                                          : `Unfollowed ${p.author.name}`
                                      );
                                    }
                                  } catch (err) {
                                    showToast(err?.message || 'Unable to update follow status.');
                                  }
                                }}
                                className="btn btn-press"
                                style={{
                                  height: 30,
                                  fontSize: '0.6875rem',
                                  padding: '0 0.75rem',
                                  borderRadius: '0.5rem',
                                  backgroundColor: isFollowingAuthor ? '#EFF6FF' : '#FFFFFF',
                                  color: isFollowingAuthor ? '#1D4ED8' : '#111827',
                                  border: isFollowingAuthor ? '1px solid #BFDBFE' : '1px solid #E5E7EB',
                                }}
                              >
                                {isFollowingAuthor ? 'Following' : '+ Follow'}
                              </button>
                            )}
                            {canDelete && (
                              <button
                                onClick={() => handleDeletePost(p._id)}
                                title="Delete post"
                                style={{ border: 'none', background: 'transparent', color: '#EF4444', cursor: 'pointer', padding: 4 }}
                              >
                                <span className="material-symbols-outlined" style={{ fontSize: 18 }}>delete</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Caption */}
                        <p style={{ fontSize: '0.9375rem', color: '#111827', lineHeight: 1.6, margin: 0, whiteSpace: 'pre-line' }}>
                          {p.caption}
                        </p>

                        {/* Optional Image */}
                        {p.imageUrl && (
                          <div style={{ borderRadius: '0.75rem', overflow: 'hidden', backgroundColor: '#F3F4F6', border: '1px solid #E5E7EB', maxHeight: 480, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <img
                              src={p.imageUrl}
                              alt="Campus Feed Attachment"
                              style={{ width: '100%', height: 'auto', maxHeight: 480, objectFit: 'cover' }}
                            />
                          </div>
                        )}

                        {/* Tags */}
                        {p.tags && p.tags.length > 0 && (
                          <div style={{ display: 'flex', gap: '0.375rem', flexWrap: 'wrap' }}>
                            {p.tags.map((t) => (
                              <span key={t} style={{ fontSize: '0.75rem', color: '#6B7280', fontWeight: 500 }}>
                                {t.startsWith('#') ? t : `#${t}`}
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Interaction footer */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', borderTop: '1px solid #F3F4F6', paddingTop: '0.75rem' }}>
                          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                            <button
                              onClick={() => handleLike(p._id)}
                              className="btn-press"
                              aria-label={p.isLiked ? 'Unlike post' : 'Like post'}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.375rem',
                                padding: '0.375rem 0.875rem',
                                borderRadius: 9999,
                                border: '1px solid',
                                borderColor: p.isLiked ? '#FCA5A5' : '#E5E7EB',
                                backgroundColor: p.isLiked ? '#FEF2F2' : '#F3F4F6',
                                color: p.isLiked ? '#DC2626' : '#111827',
                                fontSize: '0.8125rem',
                                fontWeight: 600,
                                cursor: 'pointer',
                                transition: 'all 0.15s',
                              }}
                            >
                              <span
                                className="material-symbols-outlined"
                                style={{
                                  fontSize: 17,
                                  color: '#EF4444',
                                  fontVariationSettings: p.isLiked ? "'FILL' 1" : "'FILL' 0",
                                }}
                              >
                                favorite
                              </span>
                              <span>{(p.likesCount || 0).toLocaleString()}</span>
                            </button>

                            <button
                              onClick={() => setOpenCommentsId(openCommentsId === p._id ? null : p._id)}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.375rem',
                                padding: '0.375rem 0.875rem',
                                borderRadius: 9999,
                                border: 'none',
                                backgroundColor: '#F3F4F6',
                                color: '#4B5563',
                                fontSize: '0.8125rem',
                                fontWeight: 500,
                                cursor: 'pointer',
                              }}
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>chat_bubble</span>
                              <span>{p.commentsCount || 0}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setSharePostTarget(p)}
                              className="btn-press"
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.375rem',
                                padding: '0.375rem 0.875rem',
                                borderRadius: 9999,
                                border: '1px solid #E5E7EB',
                                backgroundColor: '#FFFFFF',
                                color: '#111827',
                                fontSize: '0.8125rem',
                                fontWeight: 600,
                                cursor: 'pointer',
                              }}
                              title="Share this post via UniVibe Chat"
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: 16, color: '#2563EB' }}>send</span>
                              <span>Share</span>
                            </button>
                          </div>

                          <button
                            onClick={() => handleBookmark(p._id)}
                            style={{
                              width: 32,
                              height: 32,
                              borderRadius: '50%',
                              border: 'none',
                              background: 'transparent',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: p.isBookmarked ? '#F59E0B' : '#6B7280',
                              cursor: 'pointer',
                            }}
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: 20, fontVariationSettings: p.isBookmarked ? "'FILL' 1" : "'FILL' 0" }}>
                              bookmark
                            </span>
                          </button>
                        </div>

                        {/* Comments section */}
                        {openCommentsId === p._id && (
                          <div style={{ borderTop: '1px solid #F3F4F6', paddingTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                            {(p.comments || []).map((c, idx) => (
                              <div key={c._id || c.id || idx} style={{ padding: '0.5rem 0.75rem', borderRadius: '0.5rem', backgroundColor: '#F9FAFB', fontSize: '0.8125rem' }}>
                                <strong style={{ color: '#111827' }}>{c.authorName || 'Member'}: </strong>
                                <span style={{ color: '#374151' }}>{c.text}</span>
                              </div>
                            ))}
                            <div style={{ display: 'flex', gap: '0.5rem', marginTop: 4 }}>
                              <input
                                type="text"
                                placeholder="Write a comment..."
                                value={commentInput}
                                onChange={(e) => setCommentInput(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleAddComment(p._id);
                                  }
                                }}
                                className="form-input"
                                style={{ fontSize: '0.8125rem', padding: '0.4rem 0.75rem' }}
                              />
                              <button
                                type="button"
                                onClick={() => handleAddComment(p._id)}
                                className="btn btn-primary"
                                style={{ fontSize: '0.75rem', padding: '0 0.875rem' }}
                              >
                                Reply
                              </button>
                            </div>
                          </div>
                        )}
                      </article>
                    );
                  })
                )}
              </div>

              {/* Right Column: Sticky Highlights & Contributors */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                {/* Featured Feed Highlight */}
                {featuredPost && (
                <div className="card anim-fade-in-up" style={{ padding: '1.5rem', backgroundColor: '#FFFFFF' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#B45309', fontSize: '0.6875rem', fontWeight: 800, letterSpacing: '0.05em' }}>
                      <span className="material-symbols-outlined" style={{ fontSize: 16 }}>workspace_premium</span>
                      FEATURED POST
                    </div>
                    <span className="badge badge-amber">{featuredPost.likesCount || 0} Likes ★</span>
                  </div>

                  <p style={{ fontSize: '0.8125rem', color: '#374151', lineHeight: 1.5, marginBottom: '0.75rem' }}>
                    {featuredPost.caption}
                  </p>

                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: '#6B7280' }}>
                    <span>Campus Spotlight</span>
                    <strong style={{ color: '#111827' }}>{featuredPost.author?.name}</strong>
                  </div>
                </div>
                )}

                {/* Top Campus Contributors */}
                <div className="card anim-fade-in-up delay-1" style={{ padding: '1.5rem', backgroundColor: '#FFFFFF' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span className="material-symbols-outlined">military_tech</span>
                      <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>Top Contributors</h3>
                    </div>
                    <span className="badge badge-gray">Live XP</span>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
                    {topContributors.length === 0 ? (
                      <div style={{ fontSize: '0.75rem', color: '#6B7280', textAlign: 'center', padding: '0.75rem' }}>
                        No contributor rankings yet.
                      </div>
                    ) : topContributors.map((leader, idx) => {
                      const medals = ['🥇', '🥈', '🥉', '4th'];
                      return (
                      <div key={leader._id || idx} style={{ padding: '0.625rem 0.75rem', borderRadius: '0.5rem', backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span style={{ fontSize: '1.125rem' }}>{medals[idx] || `${idx + 1}th`}</span>
                          <div>
                            <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#111827' }}>{leader.name}</div>
                            <div style={{ fontSize: '0.6875rem', color: '#6B7280' }}>{leader.department || leader.university || 'UniVibe'}</div>
                          </div>
                        </div>
                        <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#111827' }}>{leader.xp || 0} XP</span>
                      </div>
                      );
                    })}
                  </div>
                </div>

                {/* Trending Campus Tags */}
                <div className="card anim-fade-in-up delay-2" style={{ padding: '1.5rem', backgroundColor: '#FFFFFF' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: '0.75rem', color: '#B45309' }}>
                    <span className="material-symbols-outlined">local_fire_department</span>
                    <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#111827' }}>Trending Topics</h3>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.8125rem' }}>
                    {[
                      { tag: '#SemesterResults', count: '142 posts' },
                      { tag: '#HackathonWinners', count: '85 posts' },
                      { tag: '#FacultyNotices', count: '64 posts' },
                      { tag: '#PlacementPrep', count: '53 posts' },
                    ].map((t) => (
                      <div key={t.tag} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.375rem 0', borderBottom: '1px solid #F3F4F6' }}>
                        <span style={{ fontWeight: 600, color: '#111827' }}>{t.tag}</span>
                        <span style={{ color: '#6B7280' }}>{t.count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* Create Feed Post Modal */}
      {showPostModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.45)', backdropFilter: 'blur(4px)', zIndex: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card anim-fade-in-up" style={{ width: '100%', maxWidth: 500, maxHeight: '90vh', overflowY: 'auto', padding: '2rem', backgroundColor: '#FFFFFF' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span className="material-symbols-outlined" style={{ color: '#EA580C', fontSize: 24 }}>dynamic_feed</span>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 700 }}>Share to Campus Feed</h3>
              </div>
              <button onClick={() => setShowPostModal(false)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleCreatePost} style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
              <div>
                <label className="form-label">Category</label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="form-input"
                >
                  <option value="results">🏆 Results &amp; Achievements</option>
                  <option value="projects">💻 Projects &amp; Hackathons</option>
                  <option value="updates">📢 Campus Updates</option>
                  <option value="faculty">👨‍🏫 Faculty Notices</option>
                </select>
              </div>

              <div>
                <label className="form-label">Post Details / Result / Update *</label>
                <textarea
                  rows="4"
                  required
                  placeholder="Share your semester result, project milestone, certificate, or campus announcement..."
                  value={newCaption}
                  onChange={(e) => setNewCaption(e.target.value)}
                  className="form-input"
                />
              </div>

              <div>
                <label className="form-label">Attach Image (Optional — Result Card / Certificate / Photo)</label>
                <input
                  type="file"
                  ref={imageFileInputRef}
                  accept="image/*"
                  onChange={handleImageFileSelect}
                  style={{ display: 'none' }}
                />
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '0.5rem' }}>
                  <button
                    type="button"
                    onClick={() => imageFileInputRef.current?.click()}
                    className="btn btn-secondary"
                    style={{ fontSize: '0.75rem' }}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: 16 }}>image</span>
                    {selectedImageFile ? selectedImageFile.name : 'Upload Image from Device'}
                  </button>
                  {selectedImageFile && (
                    <button
                      type="button"
                      onClick={() => { setSelectedImageFile(null); setImagePreview(''); }}
                      style={{ fontSize: '0.75rem', color: '#DC2626', background: 'none', border: 'none', cursor: 'pointer' }}
                    >
                      Remove
                    </button>
                  )}
                </div>
                {imagePreview && (
                  <img src={imagePreview} alt="Preview" style={{ width: '100%', maxHeight: 180, objectFit: 'cover', borderRadius: '0.5rem', marginBottom: '0.5rem' }} />
                )}
                <input
                  type="url"
                  placeholder="Or paste an image URL (https://...)"
                  value={newImageUrl}
                  onChange={(e) => setNewImageUrl(e.target.value)}
                  className="form-input"
                />
              </div>

              <div>
                <label className="form-label">Tags (comma separated)</label>
                <input
                  type="text"
                  value={newTags}
                  onChange={(e) => setNewTags(e.target.value)}
                  className="form-input"
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setShowPostModal(false)} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={submitting} className="btn btn-primary">
                  {submitting ? 'Publishing...' : 'Publish to Feed'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Share Post to Chat Modal */}
      {sharePostTarget && (
        <SharePostModal
          post={sharePostTarget}
          postType="feed"
          onClose={() => setSharePostTarget(null)}
          onShared={(person) => showToast(`Shared post with ${person.name} (@${person.username})!`)}
        />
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
