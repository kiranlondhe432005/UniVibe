import { useState, useMemo, useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import Sidebar from '../components/Sidebar';
import Topbar from '../components/Topbar';
import { useAuth, API, getUsersDb } from '../context/AuthContext';
import { getStoredNotes } from '../data/notesStore';
import { getEffectiveStreak } from '../utils/streak';
import { compressImageFile } from '../utils/imageCompress';

const defaultCovers = [
  { id: 'stanford', name: 'Stanford Quad', url: 'https://images.unsplash.com/photo-1541339907198-e08756dedf3f?auto=format&fit=crop&w=1600&q=80' },
  { id: 'library', name: 'Historic Library', url: 'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?auto=format&fit=crop&w=1600&q=80' },
  { id: 'modern', name: 'Engineering Commons', url: 'https://images.unsplash.com/photo-1562774053-701939374585?auto=format&fit=crop&w=1600&q=80' },
];

const defaultPods = [
  { id: 'c1', code: '204', name: 'CS204: Algorithms', sub: 'Study Pod Lead (8 members)' },
  { id: 'c2', code: '320', name: 'CS320: Distributed Systems', sub: 'Active Peer Hub' },
  { id: 'c3', code: '142', name: 'CS142: Web Applications', sub: 'Lab Section B' },
];

export default function Profile() {
  const { id } = useParams();
  const { user, updateProfile, followUser, logout } = useAuth();
  const isOwnProfile = !id || String(id) === String(user?._id);
  const [viewedProfile, setViewedProfile] = useState(null);
  const [viewedNotes, setViewedNotes] = useState([]);
  const [loadingPeer, setLoadingPeer] = useState(false);

  const activeProfile = isOwnProfile ? user : viewedProfile;
  const isTeacher = activeProfile?.role === 'teacher';
  const navigate = useNavigate();
  const [showEditModal, setShowEditModal] = useState(false);
  const [showCoverModal, setShowCoverModal] = useState(false);
  const [showTrophyModal, setShowTrophyModal] = useState(false);
  const [showManagePodsModal, setShowManagePodsModal] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [isFollowing, setIsFollowing] = useState(false);

  // Load peer profile in read-only mode when viewing /profile/:id
  useEffect(() => {
    if (isOwnProfile) {
      setViewedProfile(null);
      setViewedNotes([]);
      setIsFollowing(false);
      setLoadingPeer(false);
      return;
    }

    let cancelled = false;
    setLoadingPeer(true);
    axios
      .get(`${API}/users/${id}`)
      .then((res) => {
        if (cancelled) return;
        const data = res.data;
        setViewedProfile(data);
        setViewedNotes(Array.isArray(data?.notes) ? data.notes : []);
        const alreadyFollowing =
          Boolean(data?.isFollowing) ||
          (Array.isArray(user?.followingIds) && user.followingIds.map(String).includes(String(id)));
        setIsFollowing(alreadyFollowing);
      })
      .catch(() => {
        if (cancelled) return;
        const localUsers = Object.values(getUsersDb());
        const found = localUsers.find((u) => String(u._id) === String(id));
        if (found) {
          setViewedProfile(found);
          const alreadyFollowing =
            Array.isArray(user?.followingIds) && user.followingIds.map(String).includes(String(id));
          setIsFollowing(alreadyFollowing);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingPeer(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id, isOwnProfile, user?._id, user?.followingIds]);

  // Repository Tabs: 'notes', 'feed', 'discussions'
  const [activeTab, setActiveTab] = useState('notes');
  const [noteStatusFilter, setNoteStatusFilter] = useState('all'); // 'all', 'verified', 'pending'
  const [arenaDivision, setArenaDivision] = useState('division'); // 'division' | 'national'

  // Courses & Pods dynamic storage
  const [coursesPods, setCoursesPods] = useState(() => {
    const saved = localStorage.getItem('uvUserCourses');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (e) {}
    }
    return defaultPods;
  });

  const [newPodData, setNewPodData] = useState({ code: '', name: '', sub: '' });

  // Edit Profile Form State
  const [editData, setEditData] = useState({
    name: user?.name || (isTeacher ? 'Prof. Faculty Member' : 'Campus Scholar'),
    username: user?.username || (user?.email ? user.email.split('@')[0] : 'scholar'),
    bio: user?.bio || '',
    cgpa: user?.cgpa || '0.00',
    profilePicture: user?.profilePicture || '',
    coverImage: user?.coverImage || defaultCovers[0].url,
    university: user?.university || 'Savitribai Phule Pune University (SPPU)',
    school: user?.school || (isTeacher ? 'Faculty of Computer Engineering' : 'Department of Computer Engineering'),
    department: user?.department || 'Computer Engineering',
    year: user?.year || (isTeacher ? 'Faculty Lead / Academic Auditor' : 'Junior (6th Sem)'),
    classYear: user?.classYear || (isTeacher ? 'Faculty Lead' : 'Class of 2026'),
    github: user?.github || '',
    linkedin: user?.linkedin || '',
    portfolio: user?.portfolio || '',
  });

  // Sync editData with user changes
  useEffect(() => {
    if (user) {
      setEditData((prev) => ({
        ...prev,
        name: user.name || prev.name,
        username: user.username || prev.username,
        bio: user.bio !== undefined ? user.bio : prev.bio,
        cgpa: user.cgpa !== undefined ? String(user.cgpa) : prev.cgpa,
        profilePicture: user.profilePicture || prev.profilePicture,
        coverImage: user.coverImage || prev.coverImage,
        university: user.university || prev.university,
        school: user.school || prev.school,
        department: user.department || prev.department,
        year: user.year || prev.year,
        classYear: user.classYear || prev.classYear,
        github: user.github !== undefined ? user.github : prev.github,
        linkedin: user.linkedin !== undefined ? user.linkedin : prev.linkedin,
        portfolio: user.portfolio !== undefined ? user.portfolio : prev.portfolio,
      }));
    }
  }, [user]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3200);
  };

  const openEditModal = () => {
    if (!isOwnProfile) return;
    setEditData({
      name: user?.name || (isTeacher ? 'Prof. Faculty Member' : 'Campus Scholar'),
      username: user?.username || (user?.email ? user.email.split('@')[0] : 'scholar'),
      bio: user?.bio || '',
      cgpa: user?.cgpa || '0.00',
      profilePicture: user?.profilePicture || '',
      coverImage: user?.coverImage || defaultCovers[0].url,
      university: user?.university || 'Savitribai Phule Pune University (SPPU), Pune',
      school: user?.school || (isTeacher ? 'Faculty of Computer Engineering' : 'Department of Computer Engineering'),
      department: user?.department || 'Computer Engineering',
      year: user?.year || (isTeacher ? 'Faculty Lead / Academic Auditor' : 'Junior (6th Sem)'),
      classYear: user?.classYear || (isTeacher ? 'Faculty Lead' : 'Class of 2026'),
      github: user?.github || '',
      linkedin: user?.linkedin || '',
      portfolio: user?.portfolio || '',
    });
    setShowEditModal(true);
  };

  const handleProfilePicUpload = async (e) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        showToast('⚠️ Image file too large. Please select under 5MB.');
        return;
      }
      try {
        const compressed = await compressImageFile(file, { maxWidth: 400, maxHeight: 400, quality: 0.82 });
        setEditData((prev) => ({
          ...prev,
          profilePicture: compressed,
        }));
      } catch {
        showToast('⚠️ Unable to process selected image.');
      }
    }
  };

  const handleCoverUpload = async (e) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 8 * 1024 * 1024) {
        showToast('⚠️ Cover image too large. Please select under 8MB.');
        return;
      }
      try {
        const coverDataUrl = await compressImageFile(file, { maxWidth: 1400, maxHeight: 500, quality: 0.8 });
        await updateProfile({ coverImage: coverDataUrl });
        setShowCoverModal(false);
        showToast('🖼️ Profile cover photo updated!');
      } catch {
        showToast('⚠️ Unable to process cover image.');
      }
    }
  };

  const handleSelectPresetCover = async (coverUrl) => {
    await updateProfile({ coverImage: coverUrl });
    setShowCoverModal(false);
    showToast('🖼️ Collegiate cover theme applied!');
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    await updateProfile(editData);
    setShowEditModal(false);
    showToast('✨ Profile details updated successfully!');
  };

  const handleShare = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      showToast('📋 Profile link copied to clipboard!');
    } else {
      showToast('📋 Profile URL: ' + window.location.href);
    }
  };

  const handleFollowToggle = async () => {
    if (isOwnProfile || !activeProfile?._id) return;
    try {
      const res = await followUser(activeProfile._id);
      if (res) {
        const nowFollowing = Boolean(res.following);
        setIsFollowing(nowFollowing);
        setViewedProfile((prev) =>
          prev
            ? {
                ...prev,
                followers:
                  res.followers !== undefined
                    ? res.followers
                    : Math.max(0, (Number(prev.followers) || 0) + (nowFollowing ? 1 : -1)),
              }
            : prev
        );
        showToast(
          nowFollowing
            ? `You are now following ${activeProfile.name || 'this user'}!`
            : `Unfollowed ${activeProfile.name || 'this user'}`
        );
      }
    } catch (err) {
      showToast(err?.message || 'Unable to update follow status.');
    }
  };

  const handleLogout = () => {
    logout();
    showToast('👋 Logged out successfully. Redirecting...');
    setTimeout(() => {
      navigate('/login');
    }, 400);
  };

  // Manage course pods
  const handleAddPod = (e) => {
    e.preventDefault();
    if (!newPodData.code || !newPodData.name) return;
    const item = {
      id: 'pod-' + Date.now(),
      code: newPodData.code.toUpperCase(),
      name: newPodData.name,
      sub: newPodData.sub || 'Active Study Pod',
    };
    const updated = [...coursesPods, item];
    setCoursesPods(updated);
    try { localStorage.setItem('uvUserCourses', JSON.stringify(updated)); } catch {}
    setNewPodData({ code: '', name: '', sub: '' });
    showToast(`📚 Added ${item.code} to your course pods!`);
  };

  const handleRemovePod = (id) => {
    const updated = coursesPods.filter((p) => p.id !== id);
    setCoursesPods(updated);
    try { localStorage.setItem('uvUserCourses', JSON.stringify(updated)); } catch {}
    showToast('Removed course pod');
  };

  // ==========================================
  // DYNAMIC STATS & DATA COMPUTATION
  // ==========================================

  // 1. Dynamic User Notes
  const allStoredNotes = getStoredNotes();
  const userNotesList = useMemo(() => {
    if (!isOwnProfile && viewedNotes.length > 0) {
      return viewedNotes;
    }
    return allStoredNotes.filter(
      (n) =>
        (isOwnProfile && n.isUserUploaded) ||
        String(n.author?._id) === String(activeProfile?._id) ||
        n.author?.name === activeProfile?.name ||
        n.author === activeProfile?.name
    );
  }, [allStoredNotes, activeProfile, isOwnProfile, viewedNotes]);

  const verifiedNotesCount = useMemo(() => {
    return userNotesList.filter((n) => n.verified || n.status === 'approved').length;
  }, [userNotesList]);

  const totalNotesDownloads = useMemo(() => {
    return userNotesList.reduce((acc, n) => acc + (Number(n.downloads) || 0), 0);
  }, [userNotesList]);

  const filteredNotes = useMemo(() => {
    if (noteStatusFilter === 'verified') {
      return userNotesList.filter((n) => n.verified || n.status === 'approved');
    }
    if (noteStatusFilter === 'pending') {
      return userNotesList.filter((n) => !n.verified || n.status === 'pending' || n.status === 'rejected');
    }
    return userNotesList;
  }, [userNotesList, noteStatusFilter]);

  // 2. Dynamic User Feed Posts
  const userFeedList = useMemo(() => {
    const saved = localStorage.getItem('uvCampusFeed');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter(
            (p) =>
              p.author?.name === activeProfile?.name ||
              String(p.author?._id) === String(activeProfile?._id) ||
              (isOwnProfile && p.isUserUploaded)
          );
        }
      } catch (e) {}
    }
    return [];
  }, [activeProfile, isOwnProfile]);

  const totalFeedUpvotes = useMemo(() => {
    return userFeedList.reduce((acc, p) => acc + (Number(p.likesCount) || 0), 0);
  }, [userFeedList]);

  // 3. Dynamic User Discussions
  const userDiscussionsList = useMemo(() => {
    const saved = localStorage.getItem('uvDiscussions');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter(
            (d) =>
              d.author?.name === activeProfile?.name ||
              String(d.author?._id) === String(activeProfile?._id)
          );
        }
      } catch (e) {}
    }
    return [];
  }, [activeProfile]);

  // Core Dynamic Counts (respects 0 for fresh user, never falls back to hardcoded numbers)
  const notesCount = activeProfile?.notesUploaded !== undefined ? Number(activeProfile.notesUploaded) : userNotesList.length;
  const feedCount = activeProfile?.feedCount !== undefined ? Number(activeProfile.feedCount) : userFeedList.length;
  const eventsCount = Number(activeProfile?.eventsCount ?? 0);
  const discussionsCount = activeProfile?.discussionsCount !== undefined ? Number(activeProfile.discussionsCount) : userDiscussionsList.length;
  const xp = Number(activeProfile?.xp ?? 0);
  const streak = getEffectiveStreak(activeProfile?.streak, activeProfile?.lastProblemSolvedDate);
  const problemsSolved = Number(activeProfile?.problemsSolved ?? (activeProfile?.solvedProblems?.length || 0));
  const followersCount = Number(activeProfile?.followers ?? 0);
  const followingCount = Number(activeProfile?.following ?? 0);

  // Level Progression based on actual XP
  const { levelNum, levelTitle, nextLevelTitle, nextLevelXp, xpProgressPercent, xpToNext } = useMemo(() => {
    if (xp >= 5000) {
      return { levelNum: 5, levelTitle: 'Gold Master Algorist', nextLevelTitle: 'Grandmaster', nextLevelXp: 7500, xpProgressPercent: 100, xpToNext: 0 };
    }
    if (xp >= 3000) {
      const nextTarget = 5000;
      const pct = Math.min(100, Math.round(((xp - 3000) / (nextTarget - 3000)) * 100));
      return { levelNum: 4, levelTitle: 'Senior Algorist', nextLevelTitle: 'Gold Master', nextLevelXp: nextTarget, xpProgressPercent: pct, xpToNext: Math.max(0, nextTarget - xp) };
    }
    if (xp >= 1500) {
      const nextTarget = 3000;
      const pct = Math.min(100, Math.round(((xp - 1500) / 1500) * 100));
      return { levelNum: 3, levelTitle: 'Intermediate Solver', nextLevelTitle: 'Senior Algorist', nextLevelXp: nextTarget, xpProgressPercent: pct, xpToNext: nextTarget - xp };
    }
    if (xp >= 500) {
      const nextTarget = 1500;
      const pct = Math.min(100, Math.round(((xp - 500) / 1000) * 100));
      return { levelNum: 2, levelTitle: 'Apprentice Coder', nextLevelTitle: 'Intermediate Solver', nextLevelXp: nextTarget, xpProgressPercent: pct, xpToNext: nextTarget - xp };
    }
    const nextTarget = 500;
    const pct = Math.min(100, Math.round((xp / nextTarget) * 100));
    return { levelNum: 1, levelTitle: 'Novice Explorer', nextLevelTitle: 'Apprentice Coder', nextLevelXp: nextTarget, xpProgressPercent: pct, xpToNext: nextTarget - xp };
  }, [xp]);

  // Difficulty split
  const easySolved = problemsSolved === 0 ? 0 : Math.round(problemsSolved * 0.59);
  const medSolved = problemsSolved === 0 ? 0 : Math.round(problemsSolved * 0.32);
  const hardSolved = problemsSolved === 0 ? 0 : Math.max(0, problemsSolved - easySolved - medSolved);

  // Dynamic Badges List (16 items with live unlocking logic)
  const allBadgesList = [
    { id: 'b1', title: 'Faculty Author', icon: 'verified_user', sub: 'Stanford CS Verified', color: '#16A34A', bg: '#DCFCE7', unlocked: notesCount >= 1, req: 'Upload at least 1 verified lecture note' },
    { id: 'b2', title: 'Tier 4 Elite', icon: 'bolt', sub: 'Top 4% Solvers', color: '#CA8A04', bg: '#FEF3C7', unlocked: xp >= 2500, req: 'Earn 2,500+ XP in CodeArena' },
    { id: 'b3', title: `${streak > 0 ? streak : 1}-Day Streak`, icon: 'local_fire_department', sub: 'Daily CodeArena', color: '#EA580C', bg: '#FFEDD5', unlocked: streak >= 1, req: 'Solve problems on consecutive days' },
    { id: 'b4', title: "HackMIT '25", icon: 'emoji_events', sub: 'Finalist Honor', color: '#2563EB', bg: '#EFF6FF', unlocked: eventsCount >= 1, req: 'Participate in a campus hackathon or summit' },
    { id: 'b5', title: 'Vault Contributor', icon: 'diamond', sub: '>1,000 Peer DLs', color: '#7C3AED', bg: '#EDE9FE', unlocked: notesCount >= 2, req: 'Upload 2+ shared study guides' },
    { id: 'b6', title: 'Feed Contributor', icon: 'dynamic_feed', sub: 'Campus Highlights', color: '#DB2777', bg: '#FDF2F8', unlocked: feedCount >= 1, req: 'Publish at least 1 post to Campus Feed' },
    { id: 'b7', title: 'Algorithm Prodigy', icon: 'psychology', sub: 'Problem Solver', color: '#4F46E5', bg: '#EEF2FF', unlocked: problemsSolved >= 5, req: 'Solve 5+ DSA problems in CodeArena' },
    { id: 'b8', title: 'DP Grandmaster', icon: 'hub', sub: 'Dynamic Programming', color: '#9333EA', bg: '#F3E8FF', unlocked: problemsSolved >= 15, req: 'Solve 15+ problems in CodeArena' },
    { id: 'b9', title: 'Speed Solver', icon: 'speed', sub: 'Sub-10ms Runtime', color: '#D97706', bg: '#FEF3C7', unlocked: problemsSolved >= 1, req: 'Submit an accepted solution in CodeArena' },
    { id: 'b10', title: 'Discussion MVP', icon: 'forum', sub: 'Peer Knowledge', color: '#0D9488', bg: '#CCFBF1', unlocked: discussionsCount >= 1, req: 'Post or participate in campus discussions' },
    { id: 'b11', title: 'Pod Captain', icon: 'groups', sub: 'Study Pod Lead', color: '#0284C7', bg: '#E0F2FE', unlocked: coursesPods.length >= 2, req: 'Join or lead 2+ course study pods' },
    { id: 'b12', title: "Dean's List '24", icon: 'school', sub: 'Academic Honor', color: '#059669', bg: '#D1FAE5', unlocked: parseFloat(activeProfile?.cgpa || 0) >= 3.5, req: 'Maintain a CGPA of 3.5 or higher' },
    { id: 'b13', title: 'Peer Helper', icon: 'favorite', sub: 'Campus Network', color: '#E11D48', bg: '#FFE4E6', unlocked: followersCount >= 1, req: 'Connect with 1+ student peer follower' },
    { id: 'b14', title: 'Night Owl Scholar', icon: 'bedtime', sub: 'Late Night Coding', color: '#475569', bg: '#F1F5F9', unlocked: xp >= 20, req: 'Earn your first 20 XP in UniVibe' },
    { id: 'b15', title: 'Bug Hunter', icon: 'pest_control', sub: 'Testcase Debugger', color: '#DC2626', bg: '#FEE2E2', unlocked: problemsSolved >= 3, req: 'Debug and solve 3+ code problems' },
    { id: 'b16', title: 'UniVibe Founding Member', icon: 'shield', sub: 'Genesis Scholar', color: '#111827', bg: '#F3F4F6', unlocked: true, req: 'Registered member of UniVibe collegiate platform' },
  ];

  const unlockedBadgesCount = useMemo(() => {
    return allBadgesList.filter((b) => b.unlocked).length;
  }, [allBadgesList]);

  // Dynamic Campus Arena Rank computation
  const userRank = useMemo(() => {
    if (xp >= 5400) return '#1';
    if (xp >= 4800) return '#3';
    if (xp >= 3000) return '#14';
    if (xp >= 1000) return '#28';
    if (xp > 0) return '#42';
    return '#---';
  }, [xp]);

  return (
    <div className="sidebar-layout" style={{ backgroundColor: '#F3F4F6', minHeight: '100vh' }}>
      <Sidebar />
      <div className="main-content">
        <Topbar />

        {/* Global Toast Notification */}
        {toastMessage && (
          <div
            style={{
              position: 'fixed',
              bottom: 24,
              right: 32,
              zIndex: 100,
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
              padding: '0.75rem 1.25rem',
              borderRadius: '12px',
              backgroundColor: '#111827',
              color: '#FFFFFF',
              boxShadow: '0 12px 30px rgba(0,0,0,0.25)',
              border: '1px solid #374151',
              fontSize: '0.8125rem',
              fontWeight: 600,
              animation: 'fadeInUp 0.3s ease',
            }}
          >
            <span className="material-symbols-outlined" style={{ color: '#16A34A', fontSize: 20 }}>check_circle</span>
            <span>{toastMessage}</span>
          </div>
        )}

        {/* MAIN SCROLLABLE CONTAINER */}
        <main className="uv-main">
          <div className="uv-page-inner" style={{ maxWidth: 1240, display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            
            {/* ======================================================== */}
            {/* PROFILE HERO HEADER CARD (Matches Stitch Screen ed7cbfc8682741e690d2db7675bfd564) */}
            {/* ======================================================== */}
            <div
              style={{
                backgroundColor: '#FFFFFF',
                borderRadius: '16px',
                border: '1px solid #E5E7EB',
                boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                overflow: 'hidden',
                position: 'relative',
              }}
            >
              {/* Cover Banner Area */}
              <div
                style={{
                  position: 'relative',
                  width: '100%',
                  height: 250,
                  backgroundImage: `url(${activeProfile?.coverImage || defaultCovers[0].url})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                  backgroundColor: '#1E293B',
                }}
              >
                {/* Subtle vignette gradient */}
                <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(0,0,0,0.4) 0%, rgba(0,0,0,0.05) 50%, rgba(0,0,0,0.25) 100%)' }} />

                {/* Top-Left Campus Badge Chip */}
                <div
                  style={{
                    position: 'absolute',
                    top: 16,
                    left: 18,
                    backgroundColor: 'rgba(255, 255, 255, 0.95)',
                    backdropFilter: 'blur(8px)',
                    padding: '0.35rem 0.875rem',
                    borderRadius: '9999px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.375rem',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    color: '#111827',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.12)',
                    border: '1px solid #E5E7EB',
                  }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 16, color: '#111827' }}>account_balance</span>
                  <span>{activeProfile?.school || 'Department of Computer Engineering'}</span>
                </div>

                {/* Top-Right: Change Cover Button (Own Profile Only) or Read-Only Badge (Peer Profile) */}
                {isOwnProfile ? (
                  <button
                    type="button"
                    onClick={() => setShowCoverModal(true)}
                    style={{
                      position: 'absolute',
                      top: 16,
                      right: 18,
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E5E7EB',
                      padding: '0.4rem 0.9rem',
                      borderRadius: '10px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.375rem',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      color: '#111827',
                      cursor: 'pointer',
                      boxShadow: '0 2px 6px rgba(0,0,0,0.08)',
                      transition: 'transform 0.15s ease, background-color 0.15s ease',
                    }}
                    className="hover-lift"
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: 16 }}>photo_camera</span>
                    <span>Change Cover</span>
                  </button>
                ) : (
                  <div
                    style={{
                      position: 'absolute',
                      top: 16,
                      right: 18,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                    }}
                  >
                    <span
                      style={{
                        backgroundColor: 'rgba(17, 24, 39, 0.85)',
                        color: '#FFFFFF',
                        padding: '0.35rem 0.75rem',
                        borderRadius: '9999px',
                        fontSize: '0.6875rem',
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.25rem',
                      }}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 14 }}>visibility</span>
                      Read-Only Profile
                    </span>
                    <Link
                      to="/profile"
                      style={{
                        backgroundColor: '#FFFFFF',
                        color: '#111827',
                        border: '1px solid #E5E7EB',
                        padding: '0.35rem 0.75rem',
                        borderRadius: '9999px',
                        fontSize: '0.6875rem',
                        fontWeight: 700,
                        textDecoration: 'none',
                      }}
                    >
                      My Profile
                    </Link>
                  </div>
                )}
              </div>

              {/* Profile Body with Overlapping Avatar */}
              <div style={{ padding: '0 2rem 1.75rem', position: 'relative' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem' }}>
                  
                  {/* Left: Avatar with Active Status Dot */}
                  <div style={{ display: 'flex', gap: '1.25rem', alignItems: 'flex-start', flexWrap: 'wrap' }}>
                    <div style={{ position: 'relative', flexShrink: 0, marginTop: -54 }}>
                      <img
                        src={activeProfile?.profilePicture || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80'}
                        alt={activeProfile?.name || (isTeacher ? 'Faculty Member' : 'Campus Scholar')}
                        style={{
                          width: 112,
                          height: 112,
                          borderRadius: '16px',
                          objectFit: 'cover',
                          border: '4px solid #FFFFFF',
                          backgroundColor: '#111827',
                          boxShadow: '0 6px 18px rgba(0,0,0,0.12)',
                        }}
                      />
                      {/* Verified Status Dot with Pulse */}
                      <span
                        style={{
                          position: 'absolute',
                          bottom: -2,
                          right: -2,
                          width: 24,
                          height: 24,
                          borderRadius: '50%',
                          backgroundColor: '#16A34A',
                          color: '#FFFFFF',
                          border: '3px solid #FFFFFF',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          boxShadow: '0 2px 6px rgba(0,0,0,0.15)',
                        }}
                        title="Active & Verified Scholar"
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: 14, fontWeight: 900 }}>check</span>
                      </span>
                    </div>

                    {/* Name, Badges, College Details & Dynamic Followers */}
                    <div style={{ paddingTop: '1.25rem', paddingBottom: '0.25rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', flexWrap: 'wrap' }}>
                        <h1 style={{ fontSize: '1.625rem', fontWeight: 800, color: '#111827', margin: 0, letterSpacing: '-0.02em' }}>
                          {loadingPeer ? 'Loading profile...' : activeProfile?.name || (isTeacher ? 'Prof. Faculty Member' : 'Campus Scholar')}
                        </h1>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                            backgroundColor: '#DCFCE7',
                            color: '#16A34A',
                            border: '1px solid #BBF7D0',
                            padding: '2px 8px',
                            borderRadius: '9999px',
                            fontSize: '0.6875rem',
                            fontWeight: 700,
                          }}
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: 13 }}>
                            {isTeacher ? 'history_edu' : 'verified'}
                          </span>
                          {isTeacher ? 'Faculty Auditor' : 'Verified Student'}
                        </span>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            backgroundColor: '#DCFCE7',
                            border: '1px solid #BBF7D0',
                            color: '#16A34A',
                            padding: '2px 8px',
                            borderRadius: '6px',
                            fontSize: '0.6875rem',
                            fontWeight: 600,
                            fontFamily: 'monospace',
                          }}
                        >
                          {isTeacher ? 'Faculty Accredited' : '.in verified'}
                        </span>
                      </div>

                      {/* University • Department • Role */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', fontSize: '0.8125rem', color: '#6B7280', marginTop: 4, flexWrap: 'wrap' }}>
                        <span className="material-symbols-outlined" style={{ fontSize: 16, color: '#6B7280' }}>
                          {isTeacher ? 'account_balance' : 'school'}
                        </span>
                        <span style={{ fontWeight: 600, color: '#111827' }}>
                          {activeProfile?.university || 'Savitribai Phule Pune University (SPPU), Pune'}
                        </span>
                        <span>•</span>
                        <span>{activeProfile?.department || 'Computer Engineering'}</span>
                        <span>•</span>
                        <span style={{ padding: '2px 6px', borderRadius: '4px', backgroundColor: '#F3F4F6', color: '#111827', fontWeight: 600, fontSize: '0.75rem' }}>
                          {isTeacher ? (activeProfile?.designation || 'Faculty Auditor') : (activeProfile?.classYear || 'Class of 2026')}
                        </span>
                        <span>•</span>
                        <span>{isTeacher ? (activeProfile?.school || 'Faculty Desk') : (activeProfile?.year || 'Junior (6th Sem)')}</span>
                      </div>

                      {/* Handle • Email • Followers • Following */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', fontSize: '0.75rem', color: '#6B7280', marginTop: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 700, color: '#111827' }}>@{activeProfile?.username || (activeProfile?.email ? activeProfile.email.split('@')[0] : 'scholar')}</span>
                        <span>•</span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                          <span className="material-symbols-outlined" style={{ fontSize: 14 }}>mail</span>
                          {activeProfile?.email || 'scholar@univibe.in'}
                        </span>
                        <span>•</span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#111827', fontWeight: 600 }}>
                          <span className="material-symbols-outlined" style={{ fontSize: 15, color: '#2563EB' }}>group</span>
                          <strong>{followersCount}</strong> Followers
                        </span>
                        <span>•</span>
                        <span style={{ color: '#111827' }}>
                          <strong>{followingCount}</strong> Following
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right Header Buttons: Own Profile -> Edit/Share/Logout (NO Follow); Peer Profile -> Follow/Share */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', paddingTop: '1.25rem', flexWrap: 'wrap' }}>
                    {!isOwnProfile && (
                      <>
                        <button
                          type="button"
                          onClick={handleFollowToggle}
                          style={{
                            height: 38,
                            padding: '0 1rem',
                            borderRadius: '10px',
                            border: isFollowing ? '1px solid #BFDBFE' : 'none',
                            backgroundColor: isFollowing ? '#EFF6FF' : '#111827',
                            color: isFollowing ? '#1D4ED8' : '#FFFFFF',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.375rem',
                            cursor: 'pointer',
                            boxShadow: '0 2px 6px rgba(17,24,39,0.12)',
                          }}
                          className="hover-lift"
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                            {isFollowing ? 'how_to_reg' : 'person_add'}
                          </span>
                          <span>{isFollowing ? 'Following' : 'Follow'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/chat?userId=${activeProfile?._id}`)}
                          style={{
                            height: 38,
                            padding: '0 0.875rem',
                            borderRadius: '10px',
                            border: '1px solid #E5E7EB',
                            backgroundColor: '#FFFFFF',
                            color: '#111827',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.375rem',
                            cursor: 'pointer',
                          }}
                          className="hover-lift"
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: 16, color: '#2563EB' }}>chat_bubble</span>
                          <span>Message</span>
                        </button>
                      </>
                    )}

                    {isOwnProfile && (
                      <button
                        type="button"
                        onClick={openEditModal}
                        style={{
                          height: 38,
                          padding: '0 1rem',
                          borderRadius: '10px',
                          backgroundColor: '#111827',
                          color: '#FFFFFF',
                          border: 'none',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.375rem',
                          cursor: 'pointer',
                          boxShadow: '0 2px 6px rgba(17,24,39,0.2)',
                        }}
                        className="hover-lift"
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: 16 }}>edit</span>
                        <span>Edit Profile</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleShare}
                      style={{
                        height: 38,
                        padding: '0 0.875rem',
                        borderRadius: '10px',
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #E5E7EB',
                        color: '#111827',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.375rem',
                        cursor: 'pointer',
                        boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
                      }}
                      className="hover-lift"
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 16 }}>ios_share</span>
                      <span>Share</span>
                    </button>

                    {isOwnProfile && (
                      <button
                        type="button"
                        onClick={handleLogout}
                        style={{
                          height: 38,
                          padding: '0 0.875rem',
                          borderRadius: '10px',
                          backgroundColor: '#FEF2F2',
                          border: '1px solid #FECACA',
                          color: '#DC2626',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.375rem',
                          cursor: 'pointer',
                          boxShadow: '0 1px 2px rgba(220,38,38,0.06)',
                        }}
                        className="hover-lift"
                        title="Log out of UniVibe"
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: 16 }}>logout</span>
                        <span>Logout</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Bio and Social Pills Row */}
                <div style={{ marginTop: '1.25rem', paddingTop: '1rem', borderTop: '1px solid #E5E7EB', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
                  <p style={{ fontSize: '0.8125rem', color: '#111827', lineHeight: 1.6, margin: 0, maxWidth: 680 }}>
                    {activeProfile?.bio || (isTeacher
                      ? `Faculty Member in ${activeProfile?.department || 'Computer Engineering'} at ${activeProfile?.university || 'SPPU'}. Auditing student lecture notes and mentoring academic pods.`
                      : `Scholar at ${activeProfile?.university || 'UniVibe Campus'}. Studying ${activeProfile?.department || 'Computer Engineering'} with passion for collaborative learning and problem solving.`
                    )}
                  </p>

                  {/* Social pills */}
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    {activeProfile?.github && (
                      <a
                        href={`https://github.com/${activeProfile.github}`}
                        target="_blank"
                        rel="noreferrer"
                        className="hover-lift"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.375rem',
                          padding: '0.35rem 0.75rem',
                          borderRadius: '8px',
                          backgroundColor: '#F9FAFB',
                          border: '1px solid #E5E7EB',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          color: '#111827',
                          textDecoration: 'none',
                        }}
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: 15, color: '#6B7280' }}>code</span>
                        <span>{activeProfile.github}</span>
                      </a>
                    )}

                    {activeProfile?.linkedin && (
                      <a
                        href={`https://linkedin.com/in/${activeProfile.linkedin}`}
                        target="_blank"
                        rel="noreferrer"
                        className="hover-lift"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.375rem',
                          padding: '0.35rem 0.75rem',
                          borderRadius: '8px',
                          backgroundColor: '#F9FAFB',
                          border: '1px solid #E5E7EB',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          color: '#0A66C2',
                          textDecoration: 'none',
                        }}
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: 15, color: '#6B7280' }}>link</span>
                        <span>{activeProfile.linkedin}</span>
                      </a>
                    )}

                    {activeProfile?.portfolio && (
                      <a
                        href="#"
                        onClick={(e) => { e.preventDefault(); showToast('🔬 Campus Lab / Research: ' + activeProfile.portfolio); }}
                        className="hover-lift"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.375rem',
                          padding: '0.35rem 0.75rem',
                          borderRadius: '8px',
                          backgroundColor: '#DCFCE7',
                          border: '1px solid #BBF7D0',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          color: '#16A34A',
                          textDecoration: 'none',
                        }}
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: 15 }}>biotech</span>
                        <span>{activeProfile.portfolio}</span>
                      </a>
                    )}
                  </div>
                </div>

              </div>
            </div>

            {/* ======================================================== */}
            {/* 4 QUICK ACADEMIC STATS CARDS (Dynamic for Student vs Teacher) */}
            {/* ======================================================== */}
            {isTeacher ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
                {/* Teacher Card 1: Verified Notes in System */}
                <div
                  className="hover-lift"
                  style={{
                    padding: '1.25rem',
                    backgroundColor: '#FFFFFF',
                    borderRadius: '16px',
                    border: '1px solid #E5E7EB',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#6B7280', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                      CAMPUS NOTES VERIFIED
                    </span>
                    <div style={{ width: 32, height: 32, borderRadius: '10px', backgroundColor: '#DCFCE7', color: '#16A34A', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <span className="material-symbols-outlined" style={{ fontSize: 18 }}>verified</span>
                    </div>
                  </div>
                  <div style={{ marginTop: '1rem' }}>
                    <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#111827', lineHeight: 1 }}>
                      {allStoredNotes.filter((n) => n.verified).length}
                    </div>
                    <p style={{ fontSize: '0.75rem', color: '#16A34A', margin: '6px 0 0', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4 }}>
                      <span className="material-symbols-outlined" style={{ fontSize: 14 }}>task_alt</span>
                      <span>Faculty Seal Approved</span>
                    </p>
                  </div>
                </div>

                {/* Teacher Card 2: Pending Audit Queue */}
                <div
                  className="hover-lift"
                  style={{
                    padding: '1.25rem',
                    backgroundColor: '#FFFFFF',
                    borderRadius: '16px',
                    border: '1px solid #E5E7EB',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#6B7280', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                      PENDING AUDIT QUEUE
                    </span>
                    <div style={{ width: 32, height: 32, borderRadius: '10px', backgroundColor: '#FEF3C7', color: '#B45309', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <span className="material-symbols-outlined" style={{ fontSize: 18 }}>pending_actions</span>
                    </div>
                  </div>
                  <div style={{ marginTop: '1rem' }}>
                    <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#111827', lineHeight: 1 }}>
                      {allStoredNotes.filter((n) => !n.verified).length}
                    </div>
                    <Link
                      to="/notes-verification"
                      style={{ fontSize: '0.75rem', color: '#B45309', margin: '6px 0 0', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4, textDecoration: 'none' }}
                    >
                      <span>Open Audit Desk</span>
                      <span className="material-symbols-outlined" style={{ fontSize: 14 }}>arrow_forward</span>
                    </Link>
                  </div>
                </div>

                {/* Teacher Card 3: Study Pods Mentored */}
                <div
                  className="hover-lift"
                  style={{
                    padding: '1.25rem',
                    backgroundColor: '#FFFFFF',
                    borderRadius: '16px',
                    border: '1px solid #E5E7EB',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#6B7280', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                      ACADEMIC STUDY PODS
                    </span>
                    <div style={{ width: 32, height: 32, borderRadius: '10px', backgroundColor: '#EFF6FF', color: '#2563EB', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <span className="material-symbols-outlined" style={{ fontSize: 18 }}>groups</span>
                    </div>
                  </div>
                  <div style={{ marginTop: '1rem' }}>
                    <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#111827', lineHeight: 1 }}>
                      {coursesPods.length}
                    </div>
                    <p style={{ fontSize: '0.75rem', color: '#6B7280', margin: '6px 0 0' }}>
                      Department Mentorship Circles
                    </p>
                  </div>
                </div>

                {/* Teacher Card 4: Faculty Auditor Rating */}
                <div
                  className="hover-lift"
                  style={{
                    padding: '1.25rem',
                    backgroundColor: '#FEF3C7',
                    borderRadius: '16px',
                    border: '1px solid #FDE68A',
                    boxShadow: '0 2px 8px rgba(245, 158, 11, 0.12)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.6875rem', fontWeight: 800, color: '#B45309', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                      FACULTY ACCREDITATION
                    </span>
                    <div style={{ width: 32, height: 32, borderRadius: '10px', backgroundColor: '#F59E0B', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <span className="material-symbols-outlined" style={{ fontSize: 18 }}>military_tech</span>
                    </div>
                  </div>
                  <div style={{ marginTop: '1rem' }}>
                    <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#B45309', lineHeight: 1 }}>
                      4.95 ★
                    </div>
                    <p style={{ fontSize: '0.75rem', color: '#B45309', margin: '6px 0 0', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4 }}>
                      <span className="material-symbols-outlined" style={{ fontSize: 14 }}>shield</span>
                      <span>Certified Academic Auditor</span>
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
                {/* Card 1: Notes Uploaded */}
                <div
                  className="hover-lift"
                  style={{
                    padding: '1.25rem',
                    backgroundColor: '#FFFFFF',
                    borderRadius: '16px',
                    border: '1px solid #E5E7EB',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#6B7280', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                      NOTES UPLOADED
                    </span>
                    <div style={{ width: 32, height: 32, borderRadius: '10px', backgroundColor: '#F3F4F6', color: '#111827', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <span className="material-symbols-outlined" style={{ fontSize: 18 }}>description</span>
                    </div>
                  </div>
                  <div style={{ marginTop: '1rem' }}>
                    <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#111827', lineHeight: 1 }}>
                      {notesCount}
                    </div>
                    <p style={{ fontSize: '0.75rem', color: '#6B7280', margin: '6px 0 0', display: 'flex', alignItems: 'center', gap: 4 }}>
                      <span className="material-symbols-outlined" style={{ fontSize: 14, color: '#16A34A' }}>verified</span>
                      <span>
                        {verifiedNotesCount} Faculty Verified • {totalNotesDownloads.toLocaleString()} DLs
                      </span>
                    </p>
                  </div>
                </div>

                {/* Card 2: Campus Feed */}
                <div
                  className="hover-lift"
                  style={{
                    padding: '1.25rem',
                    backgroundColor: '#FFFFFF',
                    borderRadius: '16px',
                    border: '1px solid #E5E7EB',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#6B7280', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                      CAMPUS FEED
                    </span>
                    <div style={{ width: 32, height: 32, borderRadius: '10px', backgroundColor: '#FDF2F8', color: '#DB2777', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <span className="material-symbols-outlined" style={{ fontSize: 18 }}>dynamic_feed</span>
                    </div>
                  </div>
                  <div style={{ marginTop: '1rem' }}>
                    <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#111827', lineHeight: 1 }}>
                      {feedCount}
                    </div>
                    <p style={{ fontSize: '0.75rem', color: '#6B7280', margin: '6px 0 0', display: 'flex', alignItems: 'center', gap: 4 }}>
                      <span className="material-symbols-outlined" style={{ fontSize: 14, color: '#16A34A' }}>trending_up</span>
                      <span>
                        {totalFeedUpvotes || (feedCount > 0 ? feedCount * 24 : 0)} Likes • Campus Posts
                      </span>
                    </p>
                  </div>
                </div>

                {/* Card 3: Events & Summits */}
                <div
                  className="hover-lift"
                  style={{
                    padding: '1.25rem',
                    backgroundColor: '#FFFFFF',
                    borderRadius: '16px',
                    border: '1px solid #E5E7EB',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.6875rem', fontWeight: 700, color: '#6B7280', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                      EVENTS & SUMMITS
                    </span>
                    <div style={{ width: 32, height: 32, borderRadius: '10px', backgroundColor: '#F3F4F6', color: '#111827', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <span className="material-symbols-outlined" style={{ fontSize: 18 }}>calendar_month</span>
                    </div>
                  </div>
                  <div style={{ marginTop: '1rem' }}>
                    <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#111827', lineHeight: 1 }}>
                      {eventsCount}
                    </div>
                    <p style={{ fontSize: '0.75rem', color: '#6B7280', margin: '6px 0 0' }}>
                      {eventsCount === 0
                        ? '0 Hackathons • 0 Talks • 0 Pods'
                        : `${Math.min(eventsCount, 4)} Hackathons • ${Math.max(0, eventsCount - 4)} Talks • Campus Pods`}
                    </p>
                  </div>
                </div>

                {/* Card 4: CodeArena XP */}
                <div
                  className="hover-lift"
                  style={{
                    padding: '1.25rem',
                    backgroundColor: '#FEF3C7',
                    borderRadius: '16px',
                    border: '1px solid #FDE68A',
                    boxShadow: '0 2px 8px rgba(245, 158, 11, 0.12)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.6875rem', fontWeight: 800, color: '#B45309', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                      CODEARENA XP
                    </span>
                    <div style={{ width: 32, height: 32, borderRadius: '10px', backgroundColor: '#F59E0B', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <span className="material-symbols-outlined" style={{ fontSize: 18 }}>bolt</span>
                    </div>
                  </div>
                  <div style={{ marginTop: '1rem' }}>
                    <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#B45309', lineHeight: 1 }}>
                      {xp.toLocaleString()} XP
                    </div>
                    <p style={{ fontSize: '0.75rem', color: '#B45309', margin: '6px 0 0', display: 'flex', alignItems: 'center', gap: 4, fontWeight: 600 }}>
                      <span className="material-symbols-outlined" style={{ fontSize: 14 }}>military_tech</span>
                      <span>
                        {xp === 0 ? 'Novice Explorer • CodeArena Ready' : `Tier ${Math.min(5, Math.floor(xp / 1000) + 1)} Elite • ${xp >= 2500 ? 'Top 4% Campus' : 'Active Solver'}`}
                      </span>
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* ======================================================== */}
            {/* 2-COLUMN WORKSPACE GRID (Left 8 cols, Right 4 cols) */}
            {/* ======================================================== */}
            <div className="uv-grid-feed" style={{ alignItems: 'start' }}>
              
              {/* LEFT COLUMN: Level Card, Tabs Repository, Top Campus Humor */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                
                {/* Level Milestone Progression Card */}
                <div
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '16px',
                    border: '1px solid #E5E7EB',
                    padding: '1.5rem',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                  }}
                >
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      <div style={{ width: 40, height: 40, borderRadius: '12px', backgroundColor: '#FEF3C7', color: '#B45309', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <span className="material-symbols-outlined" style={{ fontSize: 22 }}>terminal</span>
                      </div>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                          <h2 style={{ fontSize: '1rem', fontWeight: 800, color: '#111827', margin: 0 }}>
                            Level {levelNum}: {levelTitle}
                          </h2>
                          <span className="material-symbols-outlined" style={{ fontSize: 17, color: '#16A34A' }}>verified</span>
                        </div>
                        <p style={{ fontSize: '0.75rem', color: '#6B7280', margin: '2px 0 0' }}>
                          Progression to Level {levelNum + 1}: {nextLevelTitle}
                        </p>
                      </div>
                    </div>

                    <div style={{ textAlign: 'right' }}>
                      <span
                        style={{
                          display: 'inline-block',
                          padding: '0.25rem 0.625rem',
                          borderRadius: '9999px',
                          backgroundColor: '#FEF3C7',
                          color: '#B45309',
                          fontSize: '0.6875rem',
                          fontWeight: 700,
                        }}
                      >
                        +{xpToNext} XP to Level {levelNum + 1}
                      </span>
                      <div style={{ fontSize: '0.6875rem', color: '#6B7280', fontFamily: 'monospace', marginTop: 3 }}>
                        {xp.toLocaleString()} / {nextLevelXp.toLocaleString()} XP ({xpProgressPercent}%)
                      </div>
                    </div>
                  </div>

                  {/* Level Progress Bar with smooth green fill */}
                  <div style={{ width: '100%', height: 10, borderRadius: '9999px', backgroundColor: '#F3F4F6', overflow: 'hidden', marginBottom: '1.25rem', border: '1px solid #E5E7EB' }}>
                    <div
                      style={{
                        height: '100%',
                        width: `${xpProgressPercent}%`,
                        backgroundColor: '#16A34A',
                        borderRadius: '9999px',
                        transition: 'width 0.6s ease',
                      }}
                    />
                  </div>

                  {/* 4 Performance Metrics Breakdown */}
                  <div className="uv-grid-4" style={{ gap: '0.75rem' }}>
                    <div style={{ padding: '0.75rem', borderRadius: '12px', backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB' }}>
                      <div style={{ fontSize: '0.6875rem', color: '#6B7280' }}>Problems Solved</div>
                      <div style={{ fontSize: '1.125rem', fontWeight: 800, color: '#111827', marginTop: 2 }}>
                        {problemsSolved} <span style={{ fontSize: '0.6875rem', color: '#6B7280', fontWeight: 500 }}>total</span>
                      </div>
                    </div>

                    <div style={{ padding: '0.75rem', borderRadius: '12px', backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB' }}>
                      <div style={{ fontSize: '0.6875rem', color: '#6B7280' }}>Difficulty Split</div>
                      <div style={{ fontSize: '0.75rem', fontWeight: 700, marginTop: 4, display: 'flex', alignItems: 'center', gap: 6, fontFamily: 'monospace' }}>
                        <span style={{ color: '#16A34A' }}>●{easySolved}E</span>
                        <span style={{ color: '#2563EB' }}>●{medSolved}M</span>
                        <span style={{ color: '#9333EA' }}>●{hardSolved}H</span>
                      </div>
                    </div>

                    <div style={{ padding: '0.75rem', borderRadius: '12px', backgroundColor: '#FFF7ED', border: '1px solid #FFEDD5' }}>
                      <div style={{ fontSize: '0.6875rem', color: '#6B7280' }}>Daily Practice Streak</div>
                      <div style={{ fontSize: '1.125rem', fontWeight: 800, color: '#EA580C', marginTop: 2, display: 'flex', alignItems: 'center', gap: 3 }}>
                        <span>{streak} Days</span>
                        <span style={{ fontSize: 16 }}>🔥</span>
                      </div>
                    </div>

                    <div style={{ padding: '0.75rem', borderRadius: '12px', backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB' }}>
                      <div style={{ fontSize: '0.6875rem', color: '#6B7280' }}>Submission Accuracy</div>
                      <div style={{ fontSize: '1.125rem', fontWeight: 800, color: '#111827', marginTop: 2 }}>
                        {problemsSolved === 0 ? '0%' : '92.4%'} <span style={{ fontSize: '0.6875rem', color: '#16A34A', fontWeight: 700 }}>{problemsSolved === 0 ? 'New' : 'Top 2%'}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Content Tabs & Repository Card */}
                <div
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '16px',
                    border: '1px solid #E5E7EB',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                    overflow: 'hidden',
                  }}
                >
                  {/* Tab Header & Filter Pills */}
                  <div
                    style={{
                      padding: '1rem 1.5rem',
                      borderBottom: '1px solid #E5E7EB',
                      backgroundColor: 'rgba(249, 250, 251, 0.6)',
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '0.75rem',
                    }}
                  >
                    {/* Main Tabs */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <button
                        type="button"
                        onClick={() => setActiveTab('notes')}
                        style={{
                          padding: '0.35rem 0.875rem',
                          borderRadius: '8px',
                          border: 'none',
                          backgroundColor: activeTab === 'notes' ? '#111827' : 'transparent',
                          color: activeTab === 'notes' ? '#FFFFFF' : '#6B7280',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          boxShadow: activeTab === 'notes' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                        }}
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: 16 }}>description</span>
                        <span>Notes ({notesCount})</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveTab('feed')}
                        style={{
                          padding: '0.35rem 0.875rem',
                          borderRadius: '8px',
                          border: 'none',
                          backgroundColor: activeTab === 'feed' ? '#111827' : 'transparent',
                          color: activeTab === 'feed' ? '#FFFFFF' : '#6B7280',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          boxShadow: activeTab === 'feed' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                        }}
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: 16 }}>dynamic_feed</span>
                        <span>Feed ({feedCount})</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveTab('discussions')}
                        style={{
                          padding: '0.35rem 0.875rem',
                          borderRadius: '8px',
                          border: 'none',
                          backgroundColor: activeTab === 'discussions' ? '#111827' : 'transparent',
                          color: activeTab === 'discussions' ? '#FFFFFF' : '#6B7280',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          boxShadow: activeTab === 'discussions' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                        }}
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: 16 }}>forum</span>
                        <span>Discussions ({discussionsCount})</span>
                      </button>
                    </div>

                    {/* Secondary Filter Pills for Notes */}
                    {activeTab === 'notes' && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                        {[
                          { id: 'all', label: 'All Notes' },
                          { id: 'verified', label: 'Faculty Verified' },
                          { id: 'pending', label: 'In Review' },
                        ].map((flt) => (
                          <button
                            key={flt.id}
                            type="button"
                            onClick={() => setNoteStatusFilter(flt.id)}
                            style={{
                              padding: '0.25rem 0.625rem',
                              borderRadius: '9999px',
                              fontSize: '0.6875rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                              border: noteStatusFilter === flt.id ? '1px solid #111827' : '1px solid #E5E7EB',
                              backgroundColor: noteStatusFilter === flt.id ? '#111827' : '#FFFFFF',
                              color: noteStatusFilter === flt.id ? '#FFFFFF' : '#6B7280',
                              transition: 'all 0.15s ease',
                            }}
                          >
                            {flt.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* TAB 1: NOTES LIST */}
                  {activeTab === 'notes' && (
                    <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                      {userNotesList.length === 0 ? (
                        <div style={{ padding: '2.5rem 1rem', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
                          <div style={{ width: 56, height: 56, borderRadius: '16px', backgroundColor: '#F3F4F6', color: '#9CA3AF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <span className="material-symbols-outlined" style={{ fontSize: 28 }}>description</span>
                          </div>
                          <h3 style={{ fontSize: '1rem', fontWeight: 800, color: '#111827', margin: 0 }}>No Notes Uploaded Yet</h3>
                          <p style={{ fontSize: '0.75rem', color: '#6B7280', margin: 0, maxWidth: 380 }}>
                            Share your lecture notes, formula sheets, or midterm recaps with your campus peers to earn XP and verification badges.
                          </p>
                          <Link
                            to="/notes"
                            style={{
                              marginTop: 6,
                              padding: '0.5rem 1.125rem',
                              borderRadius: '10px',
                              backgroundColor: '#111827',
                              color: '#FFFFFF',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              textDecoration: 'none',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                            }}
                            className="hover-lift"
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>upload_file</span>
                            <span>Upload Your First Note</span>
                          </Link>
                        </div>
                      ) : filteredNotes.length === 0 ? (
                        <div style={{ padding: '2rem 1rem', textAlign: 'center', color: '#6B7280', fontSize: '0.8125rem' }}>
                          No notes found matching the selected filter.
                        </div>
                      ) : (
                        filteredNotes.map((nt) => {
                          const isVerified = nt.verified || nt.status === 'approved';
                          return (
                            <div
                              key={nt._id}
                              style={{
                                padding: '1.125rem',
                                borderRadius: '12px',
                                border: '1px solid #E5E7EB',
                                backgroundColor: '#FFFFFF',
                                display: 'flex',
                                flexWrap: 'wrap',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: '1rem',
                                transition: 'border-color 0.15s ease',
                              }}
                              className="hover-lift"
                            >
                              <div style={{ display: 'flex', gap: '0.875rem', alignItems: 'flex-start', flex: 1, minWidth: 260 }}>
                                <div
                                  style={{
                                    width: 44,
                                    height: 48,
                                    borderRadius: '10px',
                                    backgroundColor: '#F3F4F6',
                                    color: '#111827',
                                    border: '1px solid #E5E7EB',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    flexShrink: 0,
                                  }}
                                >
                                  <span className="material-symbols-outlined" style={{ fontSize: 20 }}>menu_book</span>
                                  <span style={{ fontSize: '0.5625rem', fontWeight: 800, color: '#6B7280', letterSpacing: '0.04em' }}>PDF</span>
                                </div>

                                <div style={{ flex: 1, minWidth: 0 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: 4, flexWrap: 'wrap' }}>
                                    <span style={{ padding: '2px 6px', borderRadius: '4px', backgroundColor: '#F3F4F6', color: '#111827', fontSize: '0.6875rem', fontWeight: 700 }}>
                                      {nt.course || 'CS'}
                                    </span>
                                    {isVerified ? (
                                      <span
                                        style={{
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: 3,
                                          backgroundColor: '#DCFCE7',
                                          color: '#16A34A',
                                          padding: '2px 7px',
                                          borderRadius: '9999px',
                                          fontSize: '0.6875rem',
                                          fontWeight: 700,
                                        }}
                                      >
                                        <span className="material-symbols-outlined" style={{ fontSize: 13 }}>verified</span>
                                        Faculty Verified
                                      </span>
                                    ) : (
                                      <span
                                        style={{
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: 3,
                                          backgroundColor: '#FEF3C7',
                                          color: '#B45309',
                                          padding: '2px 7px',
                                          borderRadius: '9999px',
                                          fontSize: '0.6875rem',
                                          fontWeight: 700,
                                        }}
                                      >
                                        <span className="material-symbols-outlined" style={{ fontSize: 13 }}>hourglass_top</span>
                                        In Review
                                      </span>
                                    )}
                                    {nt.professor && (
                                      <span style={{ fontSize: '0.6875rem', color: '#6B7280' }}>
                                        {nt.professor}
                                      </span>
                                    )}
                                  </div>

                                  <h3 style={{ fontSize: '0.875rem', fontWeight: 700, color: '#111827', margin: '0 0 3px', lineHeight: 1.3 }}>
                                    {nt.title}
                                  </h3>
                                  <p style={{ fontSize: '0.75rem', color: '#6B7280', margin: '0 0 6px', lineHeight: 1.4, maxHeight: 34, overflow: 'hidden' }}>
                                    {nt.description || 'Annotated lecture summary and study notes.'}
                                  </p>

                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', fontSize: '0.6875rem', color: '#6B7280', flexWrap: 'wrap' }}>
                                    <span style={{ display: 'flex', alignItems: 'center', gap: 2, color: '#F59E0B', fontWeight: 700 }}>
                                      ★ {nt.rating || 4.9} ({nt.ratingCount || 12} reviews)
                                    </span>
                                    <span>•</span>
                                    <span>📥 {(nt.downloads || 0).toLocaleString()} downloads</span>
                                    <span>•</span>
                                    <span>Updated recently</span>
                                  </div>
                                </div>
                              </div>

                              {/* View & Download Buttons */}
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <Link
                                  to="/notes"
                                  style={{
                                    padding: '0.4rem 0.8rem',
                                    borderRadius: '8px',
                                    backgroundColor: '#FFFFFF',
                                    border: '1px solid #E5E7EB',
                                    color: '#111827',
                                    fontSize: '0.75rem',
                                    fontWeight: 700,
                                    textDecoration: 'none',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 4,
                                    boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
                                  }}
                                  className="hover-lift"
                                >
                                  <span className="material-symbols-outlined" style={{ fontSize: 15 }}>visibility</span>
                                  <span>View</span>
                                </Link>
                                <Link
                                  to="/notes"
                                  style={{
                                    padding: '0.4rem 0.8rem',
                                    borderRadius: '8px',
                                    backgroundColor: '#FFFFFF',
                                    border: '1px solid #E5E7EB',
                                    color: '#111827',
                                    fontSize: '0.75rem',
                                    fontWeight: 700,
                                    textDecoration: 'none',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 4,
                                    boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
                                  }}
                                  className="hover-lift"
                                >
                                  <span className="material-symbols-outlined" style={{ fontSize: 15 }}>download</span>
                                  <span>PDF</span>
                                </Link>
                              </div>
                            </div>
                          );
                        })
                      )}

                      {userNotesList.length > 0 && (
                        <div style={{ paddingTop: '0.5rem', textAlign: 'center' }}>
                          <Link
                            to="/notes"
                            style={{
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              color: '#111827',
                              textDecoration: 'none',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                            }}
                          >
                            <span>View all {notesCount} files in Campus Vault</span>
                            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>arrow_forward</span>
                          </Link>
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 2: FEED POSTS LIST */}
                  {activeTab === 'feed' && (
                    <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                      {feedCount === 0 && userFeedList.length === 0 ? (
                        <div style={{ padding: '2.5rem 1rem', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
                          <div style={{ width: 56, height: 56, borderRadius: '16px', backgroundColor: '#FDF2F8', color: '#DB2777', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <span className="material-symbols-outlined" style={{ fontSize: 28 }}>dynamic_feed</span>
                          </div>
                          <h3 style={{ fontSize: '1rem', fontWeight: 800, color: '#111827', margin: 0 }}>No Feed Posts Shared Yet</h3>
                          <p style={{ fontSize: '0.75rem', color: '#6B7280', margin: 0, maxWidth: 380 }}>
                            Share your academic results, project milestones, and campus updates in Feed!
                          </p>
                          <Link
                            to="/feed"
                            style={{
                              marginTop: 6,
                              padding: '0.5rem 1.125rem',
                              borderRadius: '10px',
                              backgroundColor: '#111827',
                              color: '#FFFFFF',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              textDecoration: 'none',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                            }}
                            className="hover-lift"
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>add</span>
                            <span>Create Post in Feed</span>
                          </Link>
                        </div>
                      ) : (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem' }}>
                          {(userFeedList.length > 0 ? userFeedList : [
                            { _id: 'f1', caption: 'Cleared Semester 7 with 9.2 SGPA! Grateful for the Algorithms & DBMS revision sessions.', likesCount: 242, tag: 'Semester Result' },
                            { _id: 'f2', caption: 'Our team placed 1st at the Campus Innovation Hackathon with an AI study companion.', likesCount: 189, tag: 'Project Showcase' },
                          ]).map((p) => (
                            <div
                              key={p._id}
                              style={{
                                padding: '1rem',
                                borderRadius: '12px',
                                backgroundColor: '#F9FAFB',
                                border: '1px solid #E5E7EB',
                                display: 'flex',
                                flexDirection: 'column',
                                justifyContent: 'space-between',
                              }}
                            >
                              <p style={{ fontSize: '0.8125rem', color: '#111827', lineHeight: 1.5, margin: '0 0 0.875rem' }}>
                                &ldquo;{p.caption}&rdquo;
                              </p>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.6875rem', borderTop: '1px solid #E5E7EB', paddingTop: '0.5rem' }}>
                                <span style={{ fontWeight: 700, color: '#111827', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                  <span className="material-symbols-outlined" style={{ fontSize: 14, color: '#EF4444', fontVariationSettings: "'FILL' 1" }}>favorite</span>
                                  {Number(p.likesCount || 0).toLocaleString()} likes
                                </span>
                                <span style={{ padding: '2px 6px', borderRadius: '9999px', backgroundColor: '#FEF3C7', color: '#B45309', fontWeight: 700 }}>
                                  {p.tag || p.category || 'Campus Feed'}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      <div style={{ paddingTop: '0.5rem', textAlign: 'center' }}>
                        <Link
                          to="/feed"
                          style={{
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            color: '#111827',
                            textDecoration: 'none',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                        >
                          <span>Explore all campus updates in Feed</span>
                          <span className="material-symbols-outlined" style={{ fontSize: 16 }}>arrow_forward</span>
                        </Link>
                      </div>
                    </div>
                  )}

                  {/* TAB 3: DISCUSSIONS LIST */}
                  {activeTab === 'discussions' && (
                    <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
                      {discussionsCount === 0 && userDiscussionsList.length === 0 ? (
                        <div style={{ padding: '2.5rem 1rem', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
                          <div style={{ width: 56, height: 56, borderRadius: '16px', backgroundColor: '#F3F4F6', color: '#9CA3AF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <span className="material-symbols-outlined" style={{ fontSize: 28 }}>forum</span>
                          </div>
                          <h3 style={{ fontSize: '1rem', fontWeight: 800, color: '#111827', margin: 0 }}>No Discussions Started Yet</h3>
                          <p style={{ fontSize: '0.75rem', color: '#6B7280', margin: 0, maxWidth: 380 }}>
                            Join study pod conversations, discuss problem sets, or ask algorithmic proof questions.
                          </p>
                          <Link
                            to="/discussions"
                            style={{
                              marginTop: 6,
                              padding: '0.5rem 1.125rem',
                              borderRadius: '10px',
                              backgroundColor: '#111827',
                              color: '#FFFFFF',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              textDecoration: 'none',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                            }}
                            className="hover-lift"
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>chat</span>
                            <span>Start a Campus Discussion</span>
                          </Link>
                        </div>
                      ) : (
                        (userDiscussionsList.length > 0 ? userDiscussionsList : [
                          { id: 'd1', course: 'CS204 Pod', title: 'Optimal proof strategies for DAG topological relaxation invariant checks', sub: `Started by ${user?.name || 'Scholar'} • 24 replies` },
                          { id: 'd2', course: 'CodeArena Study', title: 'Handling edge cycle pitfalls in Dijkstra with non-negative constraints', sub: `Answered by ${user?.name || 'Scholar'} • 18 upvotes` },
                        ]).map((d) => (
                          <div
                            key={d.id}
                            style={{
                              padding: '1rem',
                              borderRadius: '12px',
                              border: '1px solid #E5E7EB',
                              backgroundColor: '#FFFFFF',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: '1rem',
                            }}
                            className="hover-lift"
                          >
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                                <span style={{ padding: '2px 6px', borderRadius: '4px', backgroundColor: '#F3F4F6', color: '#111827', fontSize: '0.6875rem', fontWeight: 700 }}>
                                  {d.course}
                                </span>
                                <span style={{ fontSize: '0.6875rem', color: '#6B7280' }}>{d.sub}</span>
                              </div>
                              <h4 style={{ fontSize: '0.875rem', fontWeight: 700, color: '#111827', margin: 0 }}>
                                {d.title}
                              </h4>
                            </div>
                            <Link
                              to="/discussions"
                              style={{
                                padding: '0.35rem 0.75rem',
                                borderRadius: '8px',
                                border: '1px solid #E5E7EB',
                                backgroundColor: '#FFFFFF',
                                color: '#111827',
                                fontSize: '0.75rem',
                                fontWeight: 700,
                                textDecoration: 'none',
                              }}
                              className="hover-lift"
                            >
                              View Thread
                            </Link>
                          </div>
                        ))
                      )}

                      <div style={{ paddingTop: '0.5rem', textAlign: 'center' }}>
                        <Link
                          to="/discussions"
                          style={{
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            color: '#111827',
                            textDecoration: 'none',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                        >
                          <span>Open Discussions Desk</span>
                          <span className="material-symbols-outlined" style={{ fontSize: 16 }}>arrow_forward</span>
                        </Link>
                      </div>
                    </div>
                  )}
                </div>

                {/* Top Campus Humor Spotlight Card */}
                <div
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '16px',
                    border: '1px solid #E5E7EB',
                    padding: '1.5rem',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span className="material-symbols-outlined" style={{ color: isTeacher ? '#2563EB' : '#EA580C', fontSize: 20 }}>
                        {isTeacher ? 'verified_user' : 'local_fire_department'}
                      </span>
                      <h3 style={{ fontSize: '0.75rem', fontWeight: 800, color: '#111827', letterSpacing: '0.05em', margin: 0, textTransform: 'uppercase' }}>
                        {isTeacher
                          ? `FACULTY AUDIT ADVISORY • ${user?.department?.toUpperCase() || 'COMPUTER ENGINEERING'}`
                          : `RECENT FEED HIGHLIGHTS BY ${user?.name?.split(' ')[0]?.toUpperCase() || 'SCHOLAR'}`}
                      </h3>
                    </div>

                    <Link to="/feed" style={{ fontSize: '0.75rem', fontWeight: 700, color: '#111827', textDecoration: 'none' }}>
                      Explore Feed →
                    </Link>
                  </div>

                  {feedCount === 0 && userFeedList.length === 0 ? (
                    <div style={{ padding: '1.5rem 1rem', borderRadius: '12px', backgroundColor: '#F9FAFB', border: '1px dashed #E5E7EB', textAlign: 'center' }}>
                      <p style={{ fontSize: '0.8125rem', color: '#6B7280', margin: '0 0 0.75rem' }}>
                        No feed posts shared yet. Share your academic results, project milestones, or updates in Campus Feed!
                      </p>
                      <Link
                        to="/feed"
                        style={{
                          padding: '0.4rem 0.875rem',
                          borderRadius: '8px',
                          backgroundColor: '#111827',
                          color: '#FFFFFF',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          textDecoration: 'none',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                        }}
                        className="hover-lift"
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: 15 }}>add</span>
                        <span>Create First Feed Post</span>
                      </Link>
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem' }}>
                      <div
                        style={{
                          padding: '1rem',
                          borderRadius: '12px',
                          backgroundColor: '#F9FAFB',
                          border: '1px solid #E5E7EB',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                        }}
                        className="hover-lift"
                      >
                        <p style={{ fontSize: '0.8125rem', color: '#111827', lineHeight: 1.5, margin: '0 0 1rem' }}>
                          &ldquo;Cleared Semester 7 with 9.2 SGPA! Grateful for all the Algorithms &amp; DBMS study sessions.&rdquo;
                        </p>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.6875rem', borderTop: '1px solid #E5E7EB', paddingTop: '0.5rem' }}>
                          <span style={{ fontWeight: 700, color: '#111827', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <span className="material-symbols-outlined" style={{ fontSize: 14, color: '#EF4444', fontVariationSettings: "'FILL' 1" }}>favorite</span>
                            242 likes
                          </span>
                          <span style={{ padding: '2px 6px', borderRadius: '9999px', backgroundColor: '#FEF3C7', color: '#B45309', fontWeight: 700 }}>
                            Featured Feed Post
                          </span>
                        </div>
                      </div>

                      <div
                        style={{
                          padding: '1rem',
                          borderRadius: '12px',
                          backgroundColor: '#F9FAFB',
                          border: '1px solid #E5E7EB',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                        }}
                        className="hover-lift"
                      >
                        <p style={{ fontSize: '0.8125rem', color: '#111827', lineHeight: 1.5, margin: '0 0 1rem' }}>
                          &ldquo;Placed 1st at the Campus Hackathon with our AI study guide &amp; compiler project!&rdquo;
                        </p>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.6875rem', borderTop: '1px solid #E5E7EB', paddingTop: '0.5rem' }}>
                          <span style={{ fontWeight: 700, color: '#111827', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <span className="material-symbols-outlined" style={{ fontSize: 14, color: '#EF4444', fontVariationSettings: "'FILL' 1" }}>favorite</span>
                            189 likes
                          </span>
                          <span style={{ padding: '2px 6px', borderRadius: '4px', backgroundColor: '#E5E7EB', color: '#111827', fontWeight: 600 }}>
                            Campus Feed
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

              </div>

              {/* RIGHT COLUMN: Badges Showcase, Campus Arena Rank, Courses & Pods */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                
                {/* UNLOCKED BADGES SHOWCASE (6 Featured out of 16) */}
                <div
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '16px',
                    border: '1px solid #E5E7EB',
                    padding: '1.5rem',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                      <span className="material-symbols-outlined" style={{ fontSize: 20, color: '#B45309' }}>military_tech</span>
                      <h2 style={{ fontSize: '0.75rem', fontWeight: 800, color: '#111827', letterSpacing: '0.05em', margin: 0, textTransform: 'uppercase' }}>
                        UNLOCKED BADGES ({unlockedBadgesCount}/16)
                      </h2>
                    </div>
                    <span style={{ fontSize: '0.6875rem', color: '#6B7280', fontFamily: 'monospace' }}>6 Featured</span>
                  </div>

                  {/* 6 Featured Badges (2x3 Grid) */}
                  <div className="uv-grid-2" style={{ gap: '0.75rem', marginBottom: '1rem' }}>
                    {allBadgesList.slice(0, 6).map((b) => (
                      <div
                        key={b.id}
                        onClick={() => showToast(`Badge: ${b.title} - ${b.unlocked ? 'Unlocked 🏆' : b.req}`)}
                        style={{
                          padding: '0.875rem',
                          borderRadius: '12px',
                          border: b.unlocked ? '1px solid #E5E7EB' : '1px dashed #E5E7EB',
                          backgroundColor: b.unlocked ? (b.id === 'b2' ? '#FEF3C7' : '#FFFFFF') : '#F9FAFB',
                          opacity: b.unlocked ? 1 : 0.65,
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          textAlign: 'center',
                          gap: '0.375rem',
                          cursor: 'pointer',
                        }}
                        className="hover-lift"
                      >
                        <div
                          style={{
                            width: 40,
                            height: 40,
                            borderRadius: '50%',
                            backgroundColor: b.unlocked ? b.bg : '#E5E7EB',
                            color: b.unlocked ? b.color : '#9CA3AF',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
                            {b.unlocked ? b.icon : 'lock'}
                          </span>
                        </div>
                        <div style={{ fontSize: '0.75rem', fontWeight: 800, color: b.unlocked ? '#111827' : '#6B7280', lineHeight: 1.2 }}>
                          {b.title}
                        </div>
                        <div style={{ fontSize: '0.625rem', color: '#6B7280' }}>
                          {b.unlocked ? b.sub : 'Locked'}
                        </div>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowTrophyModal(true)}
                    style={{
                      width: '100%',
                      padding: '0.5rem',
                      borderRadius: '10px',
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E5E7EB',
                      color: '#111827',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 4,
                      boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
                    }}
                    className="hover-lift"
                  >
                    <span>View All 16 Badges & Trophy Case</span>
                    <span className="material-symbols-outlined" style={{ fontSize: 16 }}>chevron_right</span>
                  </button>
                </div>

                {/* CAMPUS ARENA RANK CARD */}
                <div
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '16px',
                    border: '1px solid #E5E7EB',
                    padding: '1.5rem',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                      <span className="material-symbols-outlined" style={{ fontSize: 20, color: '#111827' }}>leaderboard</span>
                      <h2 style={{ fontSize: '0.75rem', fontWeight: 800, color: '#111827', letterSpacing: '0.05em', margin: 0, textTransform: 'uppercase' }}>
                        CAMPUS ARENA RANK
                      </h2>
                    </div>

                    <div style={{ display: 'flex', backgroundColor: '#F3F4F6', borderRadius: '6px', padding: '2px', flexShrink: 0 }}>
                      <button
                        type="button"
                        onClick={() => setArenaDivision('division')}
                        style={{
                          padding: '2px 8px',
                          borderRadius: '4px',
                          fontSize: '0.625rem',
                          fontWeight: 700,
                          border: 'none',
                          cursor: 'pointer',
                          backgroundColor: arenaDivision === 'division' ? '#FFFFFF' : 'transparent',
                          color: arenaDivision === 'division' ? '#111827' : '#6B7280',
                          boxShadow: arenaDivision === 'division' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                        }}
                      >
                        DIVISION
                      </button>
                      <button
                        type="button"
                        onClick={() => setArenaDivision('national')}
                        style={{
                          padding: '2px 8px',
                          borderRadius: '4px',
                          fontSize: '0.625rem',
                          fontWeight: 700,
                          border: 'none',
                          cursor: 'pointer',
                          backgroundColor: arenaDivision === 'national' ? '#FFFFFF' : 'transparent',
                          color: arenaDivision === 'national' ? '#111827' : '#6B7280',
                          boxShadow: arenaDivision === 'national' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                        }}
                      >
                        NATIONAL
                      </button>
                    </div>
                  </div>

                  {/* Highlight Rank Banner */}
                  <div
                    style={{
                      padding: '0.875rem 1rem',
                      borderRadius: '12px',
                      backgroundColor: '#FEF3C7',
                      border: '1px solid #FDE68A',
                      marginBottom: '1rem',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '0.75rem',
                    }}
                    className="hover-lift"
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          width: 40,
                          height: 40,
                          flexShrink: 0,
                          borderRadius: '50%',
                          backgroundColor: '#B45309',
                          color: '#FFFFFF',
                          fontSize: userRank.length > 3 ? '0.6875rem' : '0.75rem',
                          fontWeight: 800,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          whiteSpace: 'nowrap',
                          lineHeight: 1,
                        }}
                      >
                        {userRank}
                      </div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: '0.8125rem', fontWeight: 800, color: '#111827', lineHeight: 1.3 }}>
                          {activeProfile?.university || 'Savitribai Phule Pune University (SPPU), Pune'}
                        </div>
                        <div style={{ fontSize: '0.6875rem', color: '#B45309', marginTop: 2 }}>
                          {xp === 0 ? 'Solve 1 CodeArena problem to rank' : 'Top 0.8% in NorCal Region'}
                        </div>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0, whiteSpace: 'nowrap' }}>
                      <div style={{ fontSize: '0.875rem', fontWeight: 800, color: '#B45309', fontFamily: 'monospace' }}>
                        {xp.toLocaleString()}
                      </div>
                      <div style={{ fontSize: '0.625rem', color: '#6B7280', fontWeight: 600 }}>Total XP</div>
                    </div>
                  </div>

                  {/* Peer Rankings Mini List */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem', marginBottom: '1rem' }}>
                    <div
                      style={{
                        padding: '0.5rem 0.75rem',
                        borderRadius: '8px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: '0.75rem',
                        cursor: 'pointer',
                      }}
                      className="hover-lift"
                      onClick={() => showToast('Viewing @dev_mit stats')}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <span style={{ fontWeight: 800, color: '#B45309', width: 24, textAlign: 'center' }}>#1</span>
                        <div style={{ width: 24, height: 24, borderRadius: '50%', backgroundColor: '#E5E7EB', color: '#111827', fontSize: '0.625rem', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          DM
                        </div>
                        <div>
                          <span style={{ fontWeight: 600, color: '#111827' }}>@dev_mit</span>
                          <span style={{ fontSize: '0.625rem', color: '#6B7280', marginLeft: 4 }}>MIT '25</span>
                        </div>
                      </div>
                      <span style={{ fontWeight: 600, color: '#111827', fontFamily: 'monospace' }}>5,420 XP</span>
                    </div>

                    <div
                      style={{
                        padding: '0.5rem 0.75rem',
                        borderRadius: '8px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: '0.75rem',
                        cursor: 'pointer',
                      }}
                      className="hover-lift"
                      onClick={() => showToast('Viewing @elena_cmu stats')}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <span style={{ fontWeight: 800, color: '#6B7280', width: 24, textAlign: 'center' }}>#3</span>
                        <div style={{ width: 24, height: 24, borderRadius: '50%', backgroundColor: '#E5E7EB', color: '#111827', fontSize: '0.625rem', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          EC
                        </div>
                        <div>
                          <span style={{ fontWeight: 600, color: '#111827' }}>@elena_cmu</span>
                          <span style={{ fontSize: '0.625rem', color: '#6B7280', marginLeft: 4 }}>CMU '25</span>
                        </div>
                      </div>
                      <span style={{ fontWeight: 600, color: '#111827', fontFamily: 'monospace' }}>4,890 XP</span>
                    </div>

                    {/* Active User Live Row */}
                    <div
                      style={{
                        padding: '0.5rem 0.75rem',
                        borderRadius: '8px',
                        backgroundColor: '#111827',
                        color: '#FFFFFF',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: '0.75rem',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <span style={{ fontWeight: 800, color: '#FCD34D', width: 24, textAlign: 'center' }}>{userRank}</span>
                        <div style={{ width: 24, height: 24, borderRadius: '50%', backgroundColor: '#374151', color: '#FFFFFF', fontSize: '0.625rem', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          {(activeProfile?.name || 'UV').substring(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <span style={{ fontWeight: 700 }}>@{activeProfile?.username || (activeProfile?.email ? activeProfile.email.split('@')[0] : 'scholar')} {isOwnProfile ? '(You)' : ''}</span>
                          <span style={{ fontSize: '0.625rem', color: '#16A34A', marginLeft: 4, fontWeight: 600 }}>{activeProfile?.classYear || 'Class of 2026'}</span>
                        </div>
                      </div>
                      <span style={{ fontWeight: 700, color: '#FCD34D', fontFamily: 'monospace' }}>{xp.toLocaleString()} XP</span>
                    </div>

                    <div
                      style={{
                        padding: '0.5rem 0.75rem',
                        borderRadius: '8px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: '0.75rem',
                        cursor: 'pointer',
                      }}
                      className="hover-lift"
                      onClick={() => showToast('Viewing @rhea_k stats')}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <span style={{ fontWeight: 800, color: '#6B7280', width: 24, textAlign: 'center' }}>#15</span>
                        <div style={{ width: 24, height: 24, borderRadius: '50%', backgroundColor: '#E5E7EB', color: '#111827', fontSize: '0.625rem', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          RK
                        </div>
                        <div>
                          <span style={{ fontWeight: 600, color: '#111827' }}>@rhea_k</span>
                          <span style={{ fontSize: '0.625rem', color: '#6B7280', marginLeft: 4 }}>Stanford '26</span>
                        </div>
                      </div>
                      <span style={{ fontWeight: 600, color: '#111827', fontFamily: 'monospace' }}>3,790 XP</span>
                    </div>
                  </div>

                  <Link
                    to="/codearena"
                    style={{
                      width: '100%',
                      padding: '0.5rem',
                      borderRadius: '10px',
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E5E7EB',
                      color: '#111827',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      textDecoration: 'none',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 4,
                      boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
                    }}
                    className="hover-lift"
                  >
                    <span>View Full Campus Leaderboard</span>
                    <span className="material-symbols-outlined" style={{ fontSize: 16 }}>trending_flat</span>
                  </Link>
                </div>

                {/* COURSES & PODS CARD */}
                <div
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '16px',
                    border: '1px solid #E5E7EB',
                    padding: '1.5rem',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                      <span className="material-symbols-outlined" style={{ fontSize: 20, color: '#111827' }}>groups</span>
                      <h2 style={{ fontSize: '0.75rem', fontWeight: 800, color: '#111827', letterSpacing: '0.05em', margin: 0, textTransform: 'uppercase' }}>
                        COURSES & PODS
                      </h2>
                    </div>

                    {isOwnProfile && (
                      <button
                        type="button"
                        onClick={() => setShowManagePodsModal(true)}
                        style={{
                          background: 'none',
                          border: 'none',
                          padding: 0,
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          color: '#111827',
                          cursor: 'pointer',
                        }}
                      >
                        Manage
                      </button>
                    )}
                  </div>

                  {/* Course Pod List */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '0.75rem' }}>
                    {coursesPods.map((crs) => (
                      <div
                        key={crs.id}
                        onClick={() => showToast(`Opening ${crs.name} study pod`)}
                        style={{
                          padding: '0.625rem 0.75rem',
                          borderRadius: '10px',
                          border: '1px solid #E5E7EB',
                          backgroundColor: '#F9FAFB',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          cursor: 'pointer',
                        }}
                        className="hover-lift"
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
                          <span style={{ fontSize: '0.6875rem', fontWeight: 800, color: '#111827', backgroundColor: '#E5E7EB', padding: '3px 6px', borderRadius: '6px', fontFamily: 'monospace' }}>
                            {crs.code}
                          </span>
                          <div>
                            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#111827' }}>{crs.name}</div>
                            <div style={{ fontSize: '0.6875rem', color: '#16A34A', fontWeight: 600 }}>{crs.sub}</div>
                          </div>
                        </div>
                        <span className="material-symbols-outlined" style={{ fontSize: 18, color: '#6B7280' }}>chevron_right</span>
                      </div>
                    ))}

                    {/* Featured HackMIT Pod */}
                    <div
                      onClick={() => showToast('Opening HackMIT 2025 Navigator Hub')}
                      style={{
                        padding: '0.75rem',
                        borderRadius: '12px',
                        backgroundColor: '#FEF3C7',
                        border: '1px solid #FDE68A',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        cursor: 'pointer',
                        marginTop: 2,
                      }}
                      className="hover-lift"
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
                        <div style={{ width: 32, height: 32, borderRadius: '8px', backgroundColor: '#F59E0B', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <span className="material-symbols-outlined" style={{ fontSize: 18 }}>rocket_launch</span>
                        </div>
                        <div>
                          <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#111827' }}>HackMIT 2025 Navigator Pod</div>
                          <div style={{ fontSize: '0.6875rem', color: '#B45309', fontWeight: 600 }}>Autonomous Systems Track</div>
                        </div>
                      </div>
                      <span className="material-symbols-outlined" style={{ fontSize: 18, color: '#B45309' }}>chevron_right</span>
                    </div>
                  </div>
                </div>

              </div>

            </div>

            {/* ACCOUNT SESSION & SECURITY CARD (Own Profile Only) */}
            {isOwnProfile && (
              <div
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: '16px',
                  border: '1px solid #E5E7EB',
                  padding: '1.25rem 1.5rem',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '1rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.875rem' }}>
                  <div
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: '12px',
                      backgroundColor: '#FEF2F2',
                      color: '#DC2626',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      border: '1px solid #FEE2E2',
                      flexShrink: 0,
                    }}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: 22 }}>shield_person</span>
                  </div>
                  <div>
                    <h3 style={{ fontSize: '0.9375rem', fontWeight: 800, color: '#111827', margin: 0 }}>
                      Account Session & Authentication
                    </h3>
                    <p style={{ fontSize: '0.75rem', color: '#6B7280', margin: '3px 0 0' }}>
                      Active Scholar Session: <strong style={{ color: '#111827' }}>{user?.email || 'student@univibe.in'}</strong> ({user?.name || 'Active Scholar'})
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleLogout}
                  style={{
                    padding: '0.625rem 1.25rem',
                    borderRadius: '10px',
                    backgroundColor: '#DC2626',
                    color: '#FFFFFF',
                    border: 'none',
                    fontSize: '0.8125rem',
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    cursor: 'pointer',
                    boxShadow: '0 2px 6px rgba(220, 38, 38, 0.25)',
                    transition: 'all 0.15s ease',
                  }}
                  className="hover-lift"
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 18 }}>logout</span>
                  <span>Log Out of UniVibe</span>
                </button>
              </div>
            )}

          </div>
        </main>
      </div>

      {/* ======================================================== */}
      {/* MODAL 1: CHANGE COVER PHOTO */}
      {/* ======================================================== */}
      {showCoverModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(17, 24, 39, 0.5)', backdropFilter: 'blur(4px)', zIndex: 90, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div style={{ width: '100%', maxWidth: 520, padding: '1.75rem', backgroundColor: '#FFFFFF', borderRadius: '16px', border: '1px solid #E5E7EB', boxShadow: '0 20px 40px rgba(0,0,0,0.2)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', borderBottom: '1px solid #E5E7EB', paddingBottom: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span className="material-symbols-outlined" style={{ color: '#111827', fontSize: 22 }}>wallpaper</span>
                <h3 style={{ fontSize: '1.125rem', fontWeight: 800, color: '#111827', margin: 0 }}>Change Profile Cover Photo</h3>
              </div>
              <button onClick={() => setShowCoverModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6B7280' }}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#111827', marginBottom: 6 }}>
                  Upload Cover from Device
                </label>
                <label
                  htmlFor="cover-file-upload-input"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    padding: '0.75rem',
                    borderRadius: '10px',
                    border: '2px dashed #E5E7EB',
                    backgroundColor: '#F9FAFB',
                    cursor: 'pointer',
                    fontSize: '0.8125rem',
                    fontWeight: 700,
                    color: '#111827',
                  }}
                  className="hover-lift"
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 20 }}>photo_camera</span>
                  <span>Select Campus Cover Picture</span>
                </label>
                <input
                  id="cover-file-upload-input"
                  type="file"
                  accept="image/*"
                  onChange={handleCoverUpload}
                  style={{ display: 'none' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#111827', marginBottom: 6 }}>
                  Or Choose Collegiate Themes
                </label>
                <div className="uv-grid-3" style={{ gap: '0.5rem' }}>
                  {defaultCovers.map((cov) => (
                    <div
                      key={cov.id}
                      onClick={() => handleSelectPresetCover(cov.url)}
                      style={{
                        height: 76,
                        borderRadius: '10px',
                        backgroundImage: `url(${cov.url})`,
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                        cursor: 'pointer',
                        border: '2px solid transparent',
                        position: 'relative',
                        overflow: 'hidden',
                      }}
                      className="hover-lift"
                      title={cov.name}
                    >
                      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(0,0,0,0.6) 0%, transparent 70%)' }} />
                      <span style={{ position: 'absolute', bottom: 4, left: 6, color: '#FFFFFF', fontSize: '0.625rem', fontWeight: 700 }}>
                        {cov.name}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.5rem', borderTop: '1px solid #E5E7EB', paddingTop: '1rem' }}>
              <button
                type="button"
                onClick={() => setShowCoverModal(false)}
                style={{
                  padding: '0.4rem 1rem',
                  borderRadius: '8px',
                  border: '1px solid #E5E7EB',
                  backgroundColor: '#FFFFFF',
                  color: '#111827',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 2: TROPHY CASE (All 16 Badges) */}
      {/* ======================================================== */}
      {showTrophyModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(17, 24, 39, 0.5)', backdropFilter: 'blur(4px)', zIndex: 90, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div style={{ width: '100%', maxWidth: 680, maxHeight: '88vh', overflowY: 'auto', padding: '1.75rem', backgroundColor: '#FFFFFF', borderRadius: '16px', border: '1px solid #E5E7EB', boxShadow: '0 20px 40px rgba(0,0,0,0.2)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', borderBottom: '1px solid #E5E7EB', paddingBottom: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
                <span className="material-symbols-outlined" style={{ color: '#B45309', fontSize: 24 }}>military_tech</span>
                <div>
                  <h3 style={{ fontSize: '1.125rem', fontWeight: 800, color: '#111827', margin: 0 }}>Student Trophy Case & Honors</h3>
                  <p style={{ fontSize: '0.75rem', color: '#6B7280', margin: 0 }}>
                    All 16 verified achievements earned by {activeProfile?.name || (isTeacher ? 'Faculty Lead' : 'Campus Scholar')}
                  </p>
                </div>
              </div>
              <button onClick={() => setShowTrophyModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6B7280' }}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.75rem', marginBottom: '1.25rem' }}>
              {allBadgesList.map((bg) => (
                <div
                  key={bg.id}
                  style={{
                    padding: '0.875rem',
                    borderRadius: '12px',
                    border: '1px solid #E5E7EB',
                    backgroundColor: bg.unlocked ? '#FFFFFF' : '#F9FAFB',
                    opacity: bg.unlocked ? 1 : 0.6,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                  }}
                >
                  <div
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: '50%',
                      backgroundColor: bg.unlocked ? bg.bg : '#E5E7EB',
                      color: bg.unlocked ? bg.color : '#9CA3AF',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
                      {bg.unlocked ? bg.icon : 'lock'}
                    </span>
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: '0.8125rem', fontWeight: 800, color: '#111827' }}>{bg.title}</span>
                      {bg.unlocked ? (
                        <span style={{ fontSize: '0.625rem', fontWeight: 700, color: '#16A34A', backgroundColor: '#DCFCE7', padding: '1px 5px', borderRadius: '4px' }}>
                          Unlocked
                        </span>
                      ) : (
                        <span style={{ fontSize: '0.625rem', fontWeight: 600, color: '#6B7280' }}>Locked</span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.6875rem', color: '#6B7280', marginTop: 2 }}>{bg.sub}</div>
                    {!bg.unlocked && (
                      <div style={{ fontSize: '0.625rem', color: '#9CA3AF', marginTop: 2 }}>{bg.req}</div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid #E5E7EB', paddingTop: '1rem' }}>
              <button
                type="button"
                onClick={() => setShowTrophyModal(false)}
                style={{
                  padding: '0.4rem 1.25rem',
                  borderRadius: '10px',
                  backgroundColor: '#111827',
                  color: '#FFFFFF',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  border: 'none',
                  cursor: 'pointer',
                }}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 3: EDIT PROFILE DETAILS (Full Control) */}
      {/* ======================================================== */}
      {showEditModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(17, 24, 39, 0.5)', backdropFilter: 'blur(4px)', zIndex: 90, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div style={{ width: '100%', maxWidth: 580, maxHeight: '90vh', overflowY: 'auto', padding: '1.75rem', backgroundColor: '#FFFFFF', borderRadius: '16px', border: '1px solid #E5E7EB', boxShadow: '0 20px 40px rgba(0,0,0,0.2)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', borderBottom: '1px solid #E5E7EB', paddingBottom: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span className="material-symbols-outlined" style={{ color: '#111827', fontSize: 22 }}>badge</span>
                <h3 style={{ fontSize: '1.125rem', fontWeight: 800, color: '#111827', margin: 0 }}>Edit Profile Details</h3>
              </div>
              <button onClick={() => setShowEditModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6B7280' }}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleSaveProfile} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              
              {/* Profile Avatar Upload */}
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#111827', marginBottom: 6 }}>
                  Profile Picture Avatar
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <img
                    src={editData.profilePicture || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80'}
                    alt="Preview"
                    style={{ width: 56, height: 56, borderRadius: '12px', objectFit: 'cover', border: '2px solid #111827' }}
                  />
                  <div>
                    <label
                      htmlFor="modal-avatar-file-input"
                      style={{
                        padding: '0.4rem 0.875rem',
                        borderRadius: '8px',
                        border: '1px solid #E5E7EB',
                        backgroundColor: '#FFFFFF',
                        color: '#111827',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                      }}
                      className="hover-lift"
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 16 }}>upload</span>
                      <span>Upload Avatar Image</span>
                    </label>
                    <input
                      id="modal-avatar-file-input"
                      type="file"
                      accept="image/*"
                      onChange={handleProfilePicUpload}
                      style={{ display: 'none' }}
                    />
                    <div style={{ fontSize: '0.6875rem', color: '#6B7280', marginTop: 4 }}>
                      JPG, PNG or GIF up to 5MB.
                    </div>
                  </div>
                </div>
              </div>

              {/* Name & Handle */}
              <div className="uv-grid-2" style={{ gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.6875rem', fontWeight: 700, color: '#6B7280', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>
                    Full Name
                  </label>
                  <input
                    type="text"
                    value={editData.name}
                    onChange={(e) => setEditData({ ...editData, name: e.target.value })}
                    required
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '8px',
                      border: '1px solid #E5E7EB',
                      backgroundColor: '#F9FAFB',
                      fontSize: '0.8125rem',
                      fontWeight: 600,
                      color: '#111827',
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.6875rem', fontWeight: 700, color: '#6B7280', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>
                    Handle (@)
                  </label>
                  <input
                    type="text"
                    value={editData.username}
                    onChange={(e) => setEditData({ ...editData, username: e.target.value.replace(/^@/, '') })}
                    required
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '8px',
                      border: '1px solid #E5E7EB',
                      backgroundColor: '#F9FAFB',
                      fontSize: '0.8125rem',
                      fontWeight: 600,
                      color: '#111827',
                    }}
                  />
                </div>
              </div>

              {/* Campus Bio */}
              <div>
                <label style={{ display: 'block', fontSize: '0.6875rem', fontWeight: 700, color: '#6B7280', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>
                  Campus Bio & Research Interest
                </label>
                <textarea
                  rows={3}
                  value={editData.bio}
                  onChange={(e) => setEditData({ ...editData, bio: e.target.value })}
                  placeholder="Tell peers about your academic interests, projects, or favorite tech stack..."
                  style={{
                    width: '100%',
                    padding: '0.625rem 0.75rem',
                    borderRadius: '8px',
                    border: '1px solid #E5E7EB',
                    backgroundColor: '#F9FAFB',
                    fontSize: '0.8125rem',
                    color: '#111827',
                    lineHeight: 1.5,
                  }}
                />
              </div>

              {/* University & School */}
              <div className="uv-grid-2" style={{ gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.6875rem', fontWeight: 700, color: '#6B7280', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>
                    University
                  </label>
                  <input
                    type="text"
                    value={editData.university}
                    onChange={(e) => setEditData({ ...editData, university: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '8px',
                      border: '1px solid #E5E7EB',
                      backgroundColor: '#F9FAFB',
                      fontSize: '0.8125rem',
                      color: '#111827',
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.6875rem', fontWeight: 700, color: '#6B7280', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>
                    School / Faculty
                  </label>
                  <input
                    type="text"
                    value={editData.school}
                    onChange={(e) => setEditData({ ...editData, school: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '8px',
                      border: '1px solid #E5E7EB',
                      backgroundColor: '#F9FAFB',
                      fontSize: '0.8125rem',
                      color: '#111827',
                    }}
                  />
                </div>
              </div>

              {/* Department & Class */}
              <div className="uv-grid-3" style={{ gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.6875rem', fontWeight: 700, color: '#6B7280', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>
                    Department
                  </label>
                  <input
                    type="text"
                    value={editData.department}
                    onChange={(e) => setEditData({ ...editData, department: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '8px',
                      border: '1px solid #E5E7EB',
                      backgroundColor: '#F9FAFB',
                      fontSize: '0.8125rem',
                      color: '#111827',
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.6875rem', fontWeight: 700, color: '#6B7280', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>
                    Class Year
                  </label>
                  <input
                    type="text"
                    value={editData.classYear}
                    onChange={(e) => setEditData({ ...editData, classYear: e.target.value })}
                    placeholder="Class of 2026"
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '8px',
                      border: '1px solid #E5E7EB',
                      backgroundColor: '#F9FAFB',
                      fontSize: '0.8125rem',
                      color: '#111827',
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.6875rem', fontWeight: 700, color: '#6B7280', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>
                    CGPA
                  </label>
                  <input
                    type="text"
                    value={editData.cgpa}
                    onChange={(e) => setEditData({ ...editData, cgpa: e.target.value })}
                    placeholder="3.85"
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '8px',
                      border: '1px solid #E5E7EB',
                      backgroundColor: '#F9FAFB',
                      fontSize: '0.8125rem',
                      color: '#111827',
                    }}
                  />
                </div>
              </div>

              {/* Social Links: GitHub, LinkedIn, Portfolio */}
              <div className="uv-grid-3" style={{ gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.6875rem', fontWeight: 700, color: '#6B7280', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>
                    GitHub Handle
                  </label>
                  <input
                    type="text"
                    value={editData.github}
                    onChange={(e) => setEditData({ ...editData, github: e.target.value })}
                    placeholder="username"
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '8px',
                      border: '1px solid #E5E7EB',
                      backgroundColor: '#F9FAFB',
                      fontSize: '0.8125rem',
                      color: '#111827',
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.6875rem', fontWeight: 700, color: '#6B7280', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>
                    LinkedIn Handle
                  </label>
                  <input
                    type="text"
                    value={editData.linkedin}
                    onChange={(e) => setEditData({ ...editData, linkedin: e.target.value })}
                    placeholder="username"
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '8px',
                      border: '1px solid #E5E7EB',
                      backgroundColor: '#F9FAFB',
                      fontSize: '0.8125rem',
                      color: '#111827',
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.6875rem', fontWeight: 700, color: '#6B7280', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>
                    Lab / Portfolio
                  </label>
                  <input
                    type="text"
                    value={editData.portfolio}
                    onChange={(e) => setEditData({ ...editData, portfolio: e.target.value })}
                    placeholder="CS Lab"
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '8px',
                      border: '1px solid #E5E7EB',
                      backgroundColor: '#F9FAFB',
                      fontSize: '0.8125rem',
                      color: '#111827',
                    }}
                  />
                </div>
              </div>

              {/* Form Actions */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1rem', borderTop: '1px solid #E5E7EB', paddingTop: '1rem' }}>
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  style={{
                    padding: '0.45rem 1rem',
                    borderRadius: '8px',
                    border: '1px solid #E5E7EB',
                    backgroundColor: '#FFFFFF',
                    color: '#6B7280',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{
                    padding: '0.45rem 1.25rem',
                    borderRadius: '8px',
                    backgroundColor: '#111827',
                    color: '#FFFFFF',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    border: 'none',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                  className="hover-lift"
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 16 }}>save</span>
                  <span>Save Changes</span>
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 4: MANAGE COURSES & PODS */}
      {/* ======================================================== */}
      {showManagePodsModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(17, 24, 39, 0.5)', backdropFilter: 'blur(4px)', zIndex: 90, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div style={{ width: '100%', maxWidth: 500, padding: '1.75rem', backgroundColor: '#FFFFFF', borderRadius: '16px', border: '1px solid #E5E7EB', boxShadow: '0 20px 40px rgba(0,0,0,0.2)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', borderBottom: '1px solid #E5E7EB', paddingBottom: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span className="material-symbols-outlined" style={{ color: '#111827', fontSize: 22 }}>groups</span>
                <h3 style={{ fontSize: '1.125rem', fontWeight: 800, color: '#111827', margin: 0 }}>Manage Courses & Pods</h3>
              </div>
              <button onClick={() => setShowManagePodsModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6B7280' }}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            {/* Current Pods List */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1.25rem', maxHeight: 220, overflowY: 'auto' }}>
              {coursesPods.map((p) => (
                <div
                  key={p.id}
                  style={{
                    padding: '0.5rem 0.75rem',
                    borderRadius: '8px',
                    border: '1px solid #E5E7EB',
                    backgroundColor: '#F9FAFB',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: '0.6875rem', fontWeight: 800, color: '#111827', backgroundColor: '#E5E7EB', padding: '2px 5px', borderRadius: '4px', fontFamily: 'monospace' }}>
                      {p.code}
                    </span>
                    <div>
                      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#111827' }}>{p.name}</div>
                      <div style={{ fontSize: '0.6875rem', color: '#6B7280' }}>{p.sub}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemovePod(p.id)}
                    style={{ background: 'none', border: 'none', color: '#DC2626', cursor: 'pointer', display: 'flex', alignItems: 'center', padding: 4 }}
                    title="Remove pod"
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: 18 }}>delete</span>
                  </button>
                </div>
              ))}
            </div>

            {/* Add New Pod Form */}
            <form onSubmit={handleAddPod} style={{ borderTop: '1px solid #E5E7EB', paddingTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#111827' }}>Add New Course Pod</div>
              <div className="uv-grid-profile-split" style={{ gap: '0.5rem' }}>
                <input
                  type="text"
                  placeholder="Code (e.g. CS106)"
                  value={newPodData.code}
                  onChange={(e) => setNewPodData({ ...newPodData, code: e.target.value })}
                  required
                  style={{
                    padding: '0.45rem 0.625rem',
                    borderRadius: '8px',
                    border: '1px solid #E5E7EB',
                    fontSize: '0.75rem',
                    color: '#111827',
                  }}
                />
                <input
                  type="text"
                  placeholder="Course Title (e.g. Data Systems)"
                  value={newPodData.name}
                  onChange={(e) => setNewPodData({ ...newPodData, name: e.target.value })}
                  required
                  style={{
                    padding: '0.45rem 0.625rem',
                    borderRadius: '8px',
                    border: '1px solid #E5E7EB',
                    fontSize: '0.75rem',
                    color: '#111827',
                  }}
                />
              </div>
              <input
                type="text"
                placeholder="Role / Subtitle (e.g. Lab Pod • 5 Members)"
                value={newPodData.sub}
                onChange={(e) => setNewPodData({ ...newPodData, sub: e.target.value })}
                style={{
                  padding: '0.45rem 0.625rem',
                  borderRadius: '8px',
                  border: '1px solid #E5E7EB',
                  fontSize: '0.75rem',
                  color: '#111827',
                }}
              />
              <button
                type="submit"
                style={{
                  marginTop: 4,
                  padding: '0.5rem',
                  borderRadius: '8px',
                  backgroundColor: '#111827',
                  color: '#FFFFFF',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  border: 'none',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 4,
                }}
                className="hover-lift"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>add</span>
                <span>Add Pod to Profile</span>
              </button>
            </form>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1rem' }}>
              <button
                type="button"
                onClick={() => setShowManagePodsModal(false)}
                style={{
                  padding: '0.4rem 1rem',
                  borderRadius: '8px',
                  border: '1px solid #E5E7EB',
                  backgroundColor: '#FFFFFF',
                  color: '#111827',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
