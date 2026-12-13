import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import { DEFAULT_UNIVERSITY } from '../data/universities';
import { getLocalDateStr, getEffectiveStreak, computeNextStreak } from '../utils/streak';
import { API_URL } from '../config/api';
import { clearAuthCache, parseJwtPayload, isSessionTokenValid } from '../utils/authCache';

const AuthContext = createContext();
const API = API_URL;
const THIRTY_DAYS_SEC = 30 * 24 * 60 * 60; // 1 month in seconds

const compactMediaField = (val) => {
  if (typeof val === 'string' && val.startsWith('data:') && val.length > 4096) {
    return '';
  }
  return val;
};

const compactUserForStorage = (u) => {
  if (!u || typeof u !== 'object') return u;
  return {
    ...u,
    profilePicture: compactMediaField(u.profilePicture),
    avatar: compactMediaField(u.avatar),
    coverImage: compactMediaField(u.coverImage),
  };
};

const compactUsersDb = (db) => {
  if (!db || typeof db !== 'object') return {};
  const out = {};
  Object.keys(db).forEach((k) => {
    out[k] = compactUserForStorage(db[k]);
  });
  return out;
};

const safeSetStorage = (key, value) => {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    try {
      const rawDb = localStorage.getItem('uvUsersDb');
      if (rawDb) {
        localStorage.setItem('uvUsersDb', JSON.stringify(compactUsersDb(JSON.parse(rawDb))));
      }
    } catch {}
    try {
      if (key === 'uvUser') {
        localStorage.setItem('uvUser', JSON.stringify(compactUserForStorage(JSON.parse(value))));
        return true;
      }
      if (key === 'uvUsersDb') {
        localStorage.setItem('uvUsersDb', JSON.stringify(compactUsersDb(JSON.parse(value))));
        return true;
      }
      localStorage.setItem(key, value);
      return true;
    } catch {
      try {
        localStorage.removeItem('uvCampusFeed');
        localStorage.removeItem('uvNotes');
        localStorage.setItem(key, value);
        return true;
      } catch {
        return false;
      }
    }
  }
};

const getTodayDateStr = () => getLocalDateStr();

const toBase64Url = (obj) => {
  const json = JSON.stringify(obj);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

export { parseJwtPayload };

export const isTokenValid = isSessionTokenValid;

const createOfflineJwtToken = (userId) => {
  const iat = Math.floor(Date.now() / 1000);
  const exp = iat + THIRTY_DAYS_SEC;
  const header = toBase64Url({ alg: 'HS256', typ: 'JWT' });
  const payload = toBase64Url({ id: String(userId), iat, exp, offline: true });
  return `${header}.${payload}.univibe_local_sig`;
};

const defaultCampusCover = 'https://images.unsplash.com/photo-1541339907198-e08756dedf3f?auto=format&fit=crop&w=1600&q=80';
const defaultAvatarImg = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80';

export const defaultStudentUser = {
  _id: 'user-kiran',
  name: 'Kiran Londhe',
  username: 'kiran_londhe',
  email: 'kiran.londhe@univibe.in',
  role: 'student',
  university: DEFAULT_UNIVERSITY,
  school: 'Department of Computer Engineering',
  department: 'Computer Engineering',
  year: 'Final Year (8th Sem)',
  classYear: 'Class of 2026',
  bio: 'Computer Engineering Scholar at SPPU 🎓. Focused on distributed systems, full-stack development, and campus knowledge sharing.',
  profilePicture: defaultAvatarImg,
  avatar: defaultAvatarImg,
  coverImage: defaultCampusCover,
  github: 'kiran-londhe',
  linkedin: 'kiran-londhe',
  portfolio: '',
  followers: 14,
  following: 8,
  cgpa: '8.85',
  gpa: 3.85,
  xp: 380,
  streak: 0,
  lastProblemSolvedDate: '',
  vaultCount: 4,
  notesUploaded: 4,
  notesAudited: 0,
  feedCount: 2,
  eventsCount: 3,
  discussionsCount: 2,
  problemsSolved: 6,
  solvedProblems: [1, 2, 3],
  verified: true,
};

export const defaultTeacherUser = {
  _id: 'teacher-mehta',
  name: 'Prof. Arjun Mehta',
  username: 'arjun_mehta',
  email: 'mehta@mit.in',
  role: 'teacher',
  university: DEFAULT_UNIVERSITY,
  school: 'Faculty of Computer Engineering & Technology',
  department: 'Computer Engineering',
  designation: 'Senior Professor & Academic Auditor',
  year: 'Faculty Lead / Academic Auditor',
  classYear: 'Faculty Lead',
  bio: 'Senior Faculty & Academic Notes Auditor. Reviewing curriculum compliance, issuing verified seals to notes, and mentoring student engineering pods.',
  profilePicture: defaultAvatarImg,
  avatar: defaultAvatarImg,
  coverImage: defaultCampusCover,
  github: 'prof-mehta',
  linkedin: 'prof-mehta',
  portfolio: '',
  followers: 120,
  following: 15,
  cgpa: '4.00',
  gpa: 4.0,
  xp: 4500,
  streak: 30,
  lastProblemSolvedDate: '',
  vaultCount: 25,
  notesUploaded: 25,
  notesAudited: 18,
  feedCount: 0,
  eventsCount: 8,
  discussionsCount: 14,
  problemsSolved: 40,
  solvedProblems: [],
  verified: true,
};

export const getUsersDb = () => {
  try {
    const raw = localStorage.getItem('uvUsersDb');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        // Normalize any legacy .edu keys to .in
        const normalized = {};
        Object.entries(parsed).forEach(([k, v]) => {
          const newKey = k.endsWith('.edu') ? k.replace(/\.edu$/i, '.in') : k;
          normalized[newKey] = {
            ...v,
            email: v?.email?.endsWith('.edu') ? v.email.replace(/\.edu$/i, '.in') : v?.email,
          };
        });
        return normalized;
      }
    }
  } catch (e) {}

  const initialDb = {
    'kiran.londhe@univibe.in': defaultStudentUser,
    'mukund.patil@dypic.in': {
      _id: 'user-mukund',
      name: 'Mukund Patil',
      username: 'mukund_patil',
      email: 'mukund.patil@dypic.in',
      role: 'student',
      university: 'Dr. D. Y. Patil Institute of Technology (DYPIT), Pune',
      school: 'DYPIC Engineering Faculty',
      department: 'Computer Engineering',
      year: 'Junior (6th Sem)',
      classYear: 'Class of 2026',
      designation: 'Undergraduate Scholar',
      bio: 'Computer Engineering Scholar at DYPIC. Focused on full-stack web applications, algorithmic optimization, and peer-to-peer campus knowledge sharing.',
      profilePicture: defaultAvatarImg,
      avatar: defaultAvatarImg,
      coverImage: defaultCampusCover,
      github: '',
      linkedin: '',
      portfolio: '',
      followers: 0,
      following: 0,
      cgpa: '0.00',
      gpa: 0,
      xp: 0,
      streak: 0,
      lastProblemSolvedDate: '',
      vaultCount: 0,
      notesUploaded: 0,
      notesAudited: 0,
      feedCount: 0,
      eventsCount: 0,
      discussionsCount: 0,
      problemsSolved: 0,
      solvedProblems: [],
      verified: true,
    },
    'mehta@mit.in': defaultTeacherUser,
    'teacher@univibe.in': {
      _id: 'teacher-mukund',
      name: 'Prof. Mukund Patil',
      username: 'prof_mukund',
      email: 'teacher@univibe.in',
      role: 'teacher',
      university: 'Dr. D. Y. Patil Institute of Technology (DYPIT), Pune',
      school: 'DYPIC Faculty Desk',
      department: 'Computer Engineering',
      designation: 'Associate Professor & Academic Auditor',
      year: 'Faculty Lead / Academic Auditor',
      classYear: 'Faculty Lead',
      bio: 'Faculty Lead in Computer Engineering. Evaluating and certifying campus notes.',
      profilePicture: defaultAvatarImg,
      avatar: defaultAvatarImg,
      coverImage: defaultCampusCover,
      github: '',
      linkedin: '',
      portfolio: '',
      followers: 85,
      following: 10,
      cgpa: '4.00',
      gpa: 4.0,
      xp: 3200,
      streak: 15,
      lastProblemSolvedDate: '',
      vaultCount: 15,
      notesUploaded: 15,
      notesAudited: 12,
      feedCount: 0,
      eventsCount: 6,
      discussionsCount: 10,
      problemsSolved: 20,
      solvedProblems: [],
      verified: true,
    },
  };

  safeSetStorage('uvUsersDb', JSON.stringify(compactUsersDb(initialDb)));
  return initialDb;
};

export const saveUserToDb = (userObj) => {
  if (!userObj || !userObj.email) return;
  const db = compactUsersDb(getUsersDb());
  const key = userObj.email.toLowerCase();
  db[key] = compactUserForStorage({ ...(db[key] || {}), ...userObj });
  safeSetStorage('uvUsersDb', JSON.stringify(db));
};

const defaultNotifications = [
  {
    id: 'n1',
    type: 'system',
    icon: 'school',
    color: '#7C3AED',
    bg: '#EDE9FE',
    title: 'Welcome to UniVibe 🎓',
    message: 'Your collegiate digital account is live. Explore verified lecture notes, solve CodeArena problems, and connect with peers.',
    time: 'Just now',
    read: false,
    link: '/dashboard',
  },
];

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => {
    const savedToken = localStorage.getItem('uvToken');
    if (isTokenValid(savedToken)) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${savedToken}`;
      return savedToken;
    }
    localStorage.removeItem('uvToken');
    localStorage.removeItem('uvUser');
    return null;
  });

  const [user, setUser] = useState(() => {
    const savedToken = localStorage.getItem('uvToken');
    if (!isTokenValid(savedToken)) {
      return null;
    }
    const payload = parseJwtPayload(savedToken);
    const saved = localStorage.getItem('uvUser');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.email) {
          if (payload?.id && parsed._id && String(payload.id) !== String(parsed._id)) {
            return null;
          }
          return {
            ...parsed,
            streak: getEffectiveStreak(parsed.streak, parsed.lastProblemSolvedDate),
          };
        }
      } catch (e) {}
    }
    return null;
  });

  const userRef = useRef(user);
  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const justAuthenticatedRef = useRef(false);

  const [authChecking, setAuthChecking] = useState(() => {
    const savedToken = localStorage.getItem('uvToken');
    if (!isTokenValid(savedToken)) return false;
    try {
      const saved = localStorage.getItem('uvUser');
      if (saved) {
        const parsed = JSON.parse(saved);
        const payload = parseJwtPayload(savedToken);
        if (parsed?.email && (!payload?.id || !parsed._id || String(payload.id) === String(parsed._id))) {
          return false; // Already have authorized cached user; verify /auth/me in background
        }
      }
    } catch {}
    return true;
  });
  const [loading] = useState(false);

  // Collapsible Sidebar state (persisted)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    return localStorage.getItem('uvSidebarCollapsed') === 'true';
  });
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [theme, setTheme] = useState(() => {
    return localStorage.getItem('uvTheme') === 'dark' ? 'dark' : 'light';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.classList.toggle('uv-dark', theme === 'dark');
    safeSetStorage('uvTheme', theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      safeSetStorage('uvSidebarCollapsed', String(next));
      return next;
    });
  };

  // Notifications
  const ONE_HOUR_MS = 60 * 60 * 1000;
  const filterExpiredNotifications = useCallback((list) => {
    if (!Array.isArray(list)) return [];
    const now = Date.now();
    return list.filter((n) => {
      if (!n?.read || !n?.readAt) return true;
      const ts = new Date(n.readAt).getTime();
      return Number.isNaN(ts) || now - ts < ONE_HOUR_MS;
    });
  }, []);

  const [notificationsList, setNotificationsList] = useState(() => {
    const saved = localStorage.getItem('uvNotifications');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const now = Date.now();
          return parsed.filter((n) => !n?.read || !n?.readAt || now - new Date(n.readAt).getTime() < ONE_HOUR_MS);
        }
      } catch (e) {}
    }
    return defaultNotifications;
  });

  const [unreadNotifications, setUnreadNotifications] = useState(() => {
    const saved = localStorage.getItem('uvUnreadCount');
    if (saved !== null) return Number(saved);
    return defaultNotifications.filter((n) => !n.read).length;
  });

  useEffect(() => {
    const unread = notificationsList.filter((n) => !n.read).length;
    setUnreadNotifications(unread);
    safeSetStorage('uvUnreadCount', String(unread));
  }, [notificationsList]);

  useEffect(() => {
    const prune = () => {
      setNotificationsList((prev) => {
        const next = filterExpiredNotifications(prev);
        if (next.length !== prev.length) {
          safeSetStorage('uvNotifications', JSON.stringify(next));
          return next;
        }
        return prev;
      });
    };
    prune();
    const timer = setInterval(prune, 30000);
    return () => clearInterval(timer);
  }, [filterExpiredNotifications]);

  const normalizeNotif = useCallback((n) => {
    const typeColorMap = {
      note: { color: '#16A34A', bg: '#DCFCE7', icon: 'verified' },
      warning: { color: '#D97706', bg: '#FEF3C7', icon: 'warning' },
      follow: { color: '#7C3AED', bg: '#EDE9FE', icon: 'person_add' },
      message: { color: '#2563EB', bg: '#EFF6FF', icon: 'chat_bubble' },
      share: { color: '#EA580C', bg: '#FFEDD5', icon: 'share' },
      call: { color: '#16A34A', bg: '#DCFCE7', icon: 'call' },
    };
    const style = typeColorMap[n.type] || { color: '#2563EB', bg: '#EFF6FF', icon: 'notifications' };
    return {
      ...n,
      id: n._id || n.id || 'notif-' + Date.now(),
      time: n.time || (n.createdAt ? new Date(n.createdAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Just now'),
      read: Boolean(n.read),
      readAt: n.readAt || null,
      color: n.color || style.color,
      bg: n.bg || style.bg,
      icon: n.icon || style.icon,
    };
  }, []);

  const addNotification = useCallback((notif) => {
    const newNotif = normalizeNotif({
      id: 'notif-' + Date.now(),
      time: 'Just now',
      read: false,
      ...notif,
    });

    setNotificationsList((prev) => {
      const updated = [newNotif, ...prev];
      safeSetStorage('uvNotifications', JSON.stringify(updated));
      return updated;
    });

    setUnreadNotifications((prev) => {
      const next = prev + 1;
      safeSetStorage('uvUnreadCount', String(next));
      return next;
    });
  }, [normalizeNotif]);

  const prependServerNotification = useCallback((serverNotif) => {
    if (!serverNotif) return;
    const item = normalizeNotif(serverNotif);
    setNotificationsList((prev) => {
      if (prev.some((existing) => String(existing.id) === String(item.id))) return prev;
      const updated = [item, ...prev];
      safeSetStorage('uvNotifications', JSON.stringify(updated));
      return updated;
    });
  }, [normalizeNotif]);

  const syncNotificationsFromServer = useCallback(async () => {
    if (!token || !isTokenValid(token)) return;
    try {
      const { data } = await axios.get(`${API}/notifications`);
      if (Array.isArray(data)) {
        const normalized = data.map(normalizeNotif);
        setNotificationsList(normalized);
        safeSetStorage('uvNotifications', JSON.stringify(normalized));
        const unread = normalized.filter((n) => !n.read).length;
        setUnreadNotifications(unread);
        safeSetStorage('uvUnreadCount', String(unread));
      }
    } catch {}
  }, [token, normalizeNotif]);

  const applyFollowSync = useCallback((payload) => {
    if (!payload) return;
    setUser((prev) => {
      if (!prev || String(prev._id) !== String(payload.userId)) return prev;
      const updated = {
        ...prev,
        ...(payload.followers !== undefined ? { followers: payload.followers } : {}),
        ...(payload.following !== undefined ? { following: payload.following } : {}),
        ...(payload.followerIds !== undefined ? { followerIds: payload.followerIds } : {}),
        ...(payload.followingIds !== undefined ? { followingIds: payload.followingIds } : {}),
      };
      safeSetStorage('uvUser', JSON.stringify(updated));
      saveUserToDb(updated);
      return updated;
    });
  }, []);

  const logout = useCallback(() => {
    const prevUid = userRef.current?._id;
    clearAuthCache(prevUid || null);
    setUser(null);
    setToken(null);
    localStorage.removeItem('uvToken');
    localStorage.removeItem('uvUser');
    delete axios.defaults.headers.common['Authorization'];
  }, []);

  // Verify stored JWT with server on mount / token change
  useEffect(() => {
    if (!token || !isTokenValid(token)) {
      if (token) logout();
      setAuthChecking(false);
      return;
    }

    axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;

    const payload = parseJwtPayload(token);
    // If token was issued offline while server was down, keep client session valid until exp
    if (payload?.offline) {
      setAuthChecking(false);
      return;
    }

    // If user just logged in or registered right now, we already have fresh server user data
    if (justAuthenticatedRef.current) {
      justAuthenticatedRef.current = false;
      setAuthChecking(false);
      syncNotificationsFromServer();
      return;
    }

    const currentUser = userRef.current;
    const hasMatchingCachedUser = Boolean(
      currentUser?.email &&
      (!payload?.id || !currentUser._id || String(payload.id) === String(currentUser._id))
    );

    let cancelled = false;
    if (!hasMatchingCachedUser) {
      setAuthChecking(true);
    }

    axios
      .get(`${API}/auth/me`)
      .then((r) => {
        if (cancelled) return;
        if (r.data && r.data.email) {
          setUser((prev) => {
            const merged = { ...(prev || {}), ...r.data };
            safeSetStorage('uvUser', JSON.stringify(merged));
            saveUserToDb(merged);
            return merged;
          });
          syncNotificationsFromServer();
        }
      })
      .catch((err) => {
        if (cancelled) return;
        // If server explicitly rejects token as invalid/expired (401), log out
        if (err?.response?.status === 401) {
          logout();
        }
      })
      .finally(() => {
        if (!cancelled) setAuthChecking(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token, logout]);

  // Global axios 401 interceptor
  useEffect(() => {
    const interceptor = axios.interceptors.response.use(
      (res) => res,
      (err) => {
        if (err?.response?.status === 401 && !err.config?.url?.includes('/auth/login')) {
          logout();
        }
        return Promise.reject(err);
      }
    );
    return () => axios.interceptors.response.eject(interceptor);
  }, [logout]);

  const clearUnreadNotifications = useCallback(() => {
    const nowIso = new Date().toISOString();
    setUnreadNotifications(0);
    safeSetStorage('uvUnreadCount', '0');
    setNotificationsList((prev) => {
      const updated = prev.map((n) => ({ ...n, read: true, readAt: n.readAt || nowIso }));
      safeSetStorage('uvNotifications', JSON.stringify(updated));
      return updated;
    });
    if (token && isTokenValid(token)) {
      axios.put(`${API}/notifications/read-all`).catch(() => {});
    }
  }, [token]);

  // Profile Edit Handler (followers/following counts cannot be manually edited)
  const updateProfile = async (profileData) => {
    const {
      followers: _ignoredFollowers,
      following: _ignoredFollowing,
      followerIds: _ignoredFollowerIds,
      followingIds: _ignoredFollowingIds,
      ...safeProfileData
    } = profileData || {};

    setUser((prev) => {
      if (!prev) return prev;
      const updated = {
        ...prev,
        ...safeProfileData,
        cgpa: safeProfileData.cgpa !== undefined ? String(safeProfileData.cgpa) : prev.cgpa,
        bio: safeProfileData.bio !== undefined ? safeProfileData.bio : prev.bio,
        profilePicture: safeProfileData.profilePicture !== undefined ? safeProfileData.profilePicture : prev.profilePicture,
        avatar: safeProfileData.profilePicture !== undefined ? safeProfileData.profilePicture : prev.profilePicture,
        coverImage: safeProfileData.coverImage !== undefined ? safeProfileData.coverImage : prev.coverImage,
        github: safeProfileData.github !== undefined ? safeProfileData.github : prev.github,
        linkedin: safeProfileData.linkedin !== undefined ? safeProfileData.linkedin : prev.linkedin,
        portfolio: safeProfileData.portfolio !== undefined ? safeProfileData.portfolio : prev.portfolio,
      };
      safeSetStorage('uvUser', JSON.stringify(updated));
      saveUserToDb(updated);
      return updated;
    });

    if (token && isTokenValid(token)) {
      try {
        await axios.put(`${API}/users/profile`, safeProfileData);
      } catch (e) {
        console.error('Profile sync error:', e);
      }
    }
  };

  // Follow / Unfollow peer action: optimistic instant UI update + server sync
  const followUser = async (targetUserId) => {
    if (!targetUserId || !user || String(targetUserId) === String(user._id)) {
      return null;
    }

    const targetIdStr = String(targetUserId);
    const prevFollowingIds = Array.isArray(user.followingIds) ? [...user.followingIds].map(String) : [];
    const prevFollowingCount = Number(user.following) || 0;
    const wasFollowing = prevFollowingIds.includes(targetIdStr);
    const optimisticIds = wasFollowing
      ? prevFollowingIds.filter((fid) => fid !== targetIdStr)
      : [...prevFollowingIds, targetIdStr];
    const optimisticCount = Math.max(0, prevFollowingCount + (wasFollowing ? -1 : 1));

    // Apply immediately so Follow/Unfollow feels instantaneous
    setUser((prev) => {
      if (!prev) return prev;
      const updated = {
        ...prev,
        following: optimisticCount,
        followingIds: optimisticIds,
      };
      safeSetStorage('uvUser', JSON.stringify(updated));
      saveUserToDb(updated);
      return updated;
    });

    if (token && isTokenValid(token)) {
      try {
        const { data } = await axios.post(`${API}/users/follow/${targetUserId}`);
        if (data && data.success) {
          setUser((prev) => {
            if (!prev) return prev;
            const updated = {
              ...prev,
              following: data.currentUserFollowing ?? prev.following,
              followers: data.currentUserFollowers ?? prev.followers,
              followingIds: data.followingIds ?? prev.followingIds,
            };
            safeSetStorage('uvUser', JSON.stringify(updated));
            saveUserToDb(updated);
            return updated;
          });
          return data;
        }
      } catch (err) {
        if (err?.response) {
          // Roll back optimistic state on explicit server rejection
          setUser((prev) => {
            if (!prev) return prev;
            const rolledBack = {
              ...prev,
              following: prevFollowingCount,
              followingIds: prevFollowingIds,
            };
            safeSetStorage('uvUser', JSON.stringify(rolledBack));
            saveUserToDb(rolledBack);
            return rolledBack;
          });
          throw new Error(err.response.data?.message || 'Unable to follow user');
        }
      }
    }

    return {
      success: true,
      following: !wasFollowing,
      followingIds: optimisticIds,
      currentUserFollowing: optimisticCount,
    };
  };

  // Activity stat increments
  const incrementStat = (statName, amount = 1) => {
    setUser((prev) => {
      if (!prev) return prev;
      const currentVal = Number(prev[statName]) || 0;
      const newVal = Math.max(0, currentVal + amount);

      const updates = {
        [statName]: newVal,
      };

      if (statName === 'notesUploaded') {
        updates.vaultCount = Math.max(0, (Number(prev.vaultCount) || 0) + amount);
      } else if (statName === 'vaultCount') {
        updates.notesUploaded = Math.max(0, (Number(prev.notesUploaded) || 0) + amount);
      } else if (statName === 'feedCount' && amount > 0) {
        updates.xp = (Number(prev.xp) || 0) + 10;
      } else if (statName === 'discussionsCount' && amount > 0) {
        updates.xp = (Number(prev.xp) || 0) + 10;
      }

      const updated = {
        ...prev,
        ...updates,
      };

      safeSetStorage('uvUser', JSON.stringify(updated));
      saveUserToDb(updated);

      if (token && isTokenValid(token) && amount > 0) {
        const typeMap = {
          feedCount: 'feed',
          discussionsCount: 'discussion',
        };
        const activityType = typeMap[statName];
        if (activityType) {
          axios
            .post(`${API}/users/activity`, {
              type: activityType,
              xp: 10,
            })
            .catch(() => {});
        }
      }

      return updated;
    });
  };

  // Award +10 XP to the note author when a teacher verifies an uploaded note
  const awardVerifiedNoteXp = (authorRef, xpAmount = 10) => {
    if (!authorRef) return;
    const authorId = typeof authorRef === 'object' ? authorRef._id : authorRef;
    const authorEmail = typeof authorRef === 'object' ? authorRef.email?.toLowerCase() : null;

    const db = getUsersDb();
    let changed = false;
    Object.keys(db).forEach((key) => {
      const entry = db[key];
      const matchesId = authorId && String(entry?._id) === String(authorId);
      const matchesEmail = authorEmail && String(entry?.email || key).toLowerCase() === authorEmail;
      if (matchesId || matchesEmail) {
        db[key] = { ...entry, xp: (Number(entry.xp) || 0) + xpAmount };
        changed = true;
      }
    });
    if (changed) {
      safeSetStorage('uvUsersDb', JSON.stringify(db));
    }

    setUser((prev) => {
      if (!prev) return prev;
      const matchesCurrent =
        (authorId && String(prev._id) === String(authorId)) ||
        (authorEmail && String(prev.email || '').toLowerCase() === authorEmail);
      if (!matchesCurrent) return prev;
      const updated = { ...prev, xp: (Number(prev.xp) || 0) + xpAmount };
      safeSetStorage('uvUser', JSON.stringify(updated));
      saveUserToDb(updated);
      return updated;
    });
  };

  // CodeArena problem solved increment & daily streak engine
  const markProblemSolved = (problemId, xpEarned = 10, serverStats = null) => {
    setUser((prev) => {
      if (!prev) return prev;

      if (serverStats) {
        const updated = {
          ...prev,
          problemsSolved: serverStats.problemsSolved ?? prev.problemsSolved,
          xp: serverStats.xp ?? prev.xp,
          streak: serverStats.streak ?? prev.streak,
          lastProblemSolvedDate: serverStats.lastProblemSolvedDate ?? prev.lastProblemSolvedDate,
          solvedProblems: Array.isArray(serverStats.solvedProblems)
            ? serverStats.solvedProblems
            : prev.solvedProblems,
        };
        safeSetStorage('uvUser', JSON.stringify(updated));
        saveUserToDb(updated);
        return updated;
      }

      const solvedList = Array.isArray(prev.solvedProblems) ? [...prev.solvedProblems] : [];
      const numId = Number(problemId);
      const isNew = !solvedList.includes(numId);

      if (isNew) {
        solvedList.push(numId);
      }

      const today = getTodayDateStr();
      const nextStreak = computeNextStreak(prev.streak, prev.lastProblemSolvedDate, today);

      const updated = {
        ...prev,
        problemsSolved: (Number(prev.problemsSolved) || 0) + (isNew ? 1 : 0),
        xp: (Number(prev.xp) || 0) + (isNew ? xpEarned : 0),
        streak: nextStreak.streak,
        lastProblemSolvedDate: nextStreak.lastProblemSolvedDate,
        solvedProblems: solvedList,
      };

      safeSetStorage('uvUser', JSON.stringify(updated));
      saveUserToDb(updated);

      if (token && isTokenValid(token) && isNew) {
        axios
          .post(`${API}/users/activity`, {
            type: 'problem',
            problemId: numId,
            xp: xpEarned,
          })
          .catch(() => {});
      }

      return updated;
    });
  };

  const login = async (email, password, selectedUniversity) => {
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!cleanEmail || !password) {
      throw new Error('Please enter both email and password.');
    }

    // 1. Try real server API
    try {
      const { data } = await axios.post(`${API}/auth/login`, { email: cleanEmail, password });
      if (data && data.user && data.token) {
        const enrichedUser = selectedUniversity
          ? { ...data.user, university: data.user.university || selectedUniversity }
          : data.user;
        if (userRef.current?._id && String(userRef.current._id) !== String(enrichedUser._id)) {
          clearAuthCache(userRef.current._id);
        }
        justAuthenticatedRef.current = true;
        axios.defaults.headers.common['Authorization'] = `Bearer ${data.token}`;
        safeSetStorage('uvToken', data.token);
        safeSetStorage('uvUser', JSON.stringify(enrichedUser));
        saveUserToDb(enrichedUser);
        setToken(data.token);
        setUser(enrichedUser);
        return { user: enrichedUser, token: data.token };
      }
    } catch (err) {
      // If server responded with an explicit auth error (401/400), surface it
      if (err?.response) {
        throw new Error(err.response.data?.message || 'Invalid credentials or account not registered.');
      }
    }

    // 2. Network offline fallback: only allow already registered users in local uvUsersDb
    const db = getUsersDb();
    const matchedUser = db[cleanEmail];
    if (!matchedUser) {
      throw new Error('Account not found. Please sign up first.');
    }
    if (matchedUser.password && matchedUser.password !== password) {
      throw new Error('Invalid password.');
    }

    const offlineToken = createOfflineJwtToken(matchedUser._id);
    const { password: _pw, ...rawSafeUser } = matchedUser;
    const safeUser = {
      ...rawSafeUser,
      streak: getEffectiveStreak(rawSafeUser.streak, rawSafeUser.lastProblemSolvedDate),
    };
    if (userRef.current?._id && String(userRef.current._id) !== String(safeUser._id)) {
      clearAuthCache(userRef.current._id);
    }
    justAuthenticatedRef.current = true;
    axios.defaults.headers.common['Authorization'] = `Bearer ${offlineToken}`;
    safeSetStorage('uvToken', offlineToken);
    safeSetStorage('uvUser', JSON.stringify(safeUser));
    setToken(offlineToken);
    setUser(safeUser);
    return { user: safeUser, token: offlineToken };
  };

  const loginAsDemo = async (role = 'student') => {
    const email = role === 'teacher' ? 'mehta@mit.in' : 'kiran.londhe@univibe.in';
    const res = await login(email, 'password123');
    return res.user;
  };

  // User Registration: Starts with 0 default stats, saves to database and issues 30-day JWT
  const register = async (payload) => {
    const cleanEmail = (payload.email || '').trim().toLowerCase();
    const isTeacher = payload.role === 'teacher';

    try {
      const { data } = await axios.post(`${API}/auth/register`, payload);
      if (data && data.user && data.token) {
        if (userRef.current?._id && String(userRef.current._id) !== String(data.user._id)) {
          clearAuthCache(userRef.current._id);
        }
        justAuthenticatedRef.current = true;
        axios.defaults.headers.common['Authorization'] = `Bearer ${data.token}`;
        safeSetStorage('uvToken', data.token);
        safeSetStorage('uvUser', JSON.stringify(data.user));
        saveUserToDb(data.user);
        setToken(data.token);
        setUser(data.user);
        return data;
      }
    } catch (err) {
      if (err?.response) {
        throw new Error(err.response.data?.message || 'Registration failed.');
      }
    }

    // Network offline fallback
    const newUser = {
      _id: 'user-' + Date.now(),
      name: payload.name || (isTeacher ? 'Prof. Faculty Member' : 'Campus Scholar'),
      username: (payload.name || cleanEmail.split('@')[0] || 'scholar')
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, '_'),
      email: cleanEmail,
      password: payload.password,
      role: isTeacher ? 'teacher' : 'student',
      university: payload.university || DEFAULT_UNIVERSITY,
      school: payload.school || (isTeacher ? 'Faculty of Computer Engineering' : 'Department of Computer Engineering'),
      department: payload.department || 'Computer Engineering',
      year: payload.year || payload.semester || (isTeacher ? 'Faculty Lead' : 'Semester 3 (2nd Year)'),
      classYear: payload.gradYear ? `Class of ${payload.gradYear}` : isTeacher ? 'Faculty Lead' : 'Class of 2027',
      designation: payload.designation || (isTeacher ? 'Associate Professor' : 'Undergraduate Student'),
      semester: payload.semester || '',
      gradYear: payload.gradYear || '',
      experience: payload.experience || '',
      phone: payload.phone || '',
      dob: payload.dob || '',
      pronouns: payload.pronouns || '',
      gender: payload.gender || '',
      verificationDocName: payload.verificationDocName || '',
      bio: '',
      profilePicture: defaultAvatarImg,
      avatar: defaultAvatarImg,
      coverImage: defaultCampusCover,
      github: '',
      linkedin: '',
      portfolio: '',
      followers: 0,
      following: 0,
      cgpa: '0.00',
      gpa: 0,
      xp: 0,
      streak: 0,
      lastProblemSolvedDate: '',
      vaultCount: 0,
      notesUploaded: 0,
      notesAudited: 0,
      feedCount: 0,
      eventsCount: 0,
      discussionsCount: 0,
      problemsSolved: 0,
      solvedProblems: [],
      verified: true,
    };

    saveUserToDb(newUser);
    const { password: _pw, ...safeUser } = newUser;
    const offlineToken = createOfflineJwtToken(safeUser._id);
    if (userRef.current?._id && String(userRef.current._id) !== String(safeUser._id)) {
      clearAuthCache(userRef.current._id);
    }
    justAuthenticatedRef.current = true;
    axios.defaults.headers.common['Authorization'] = `Bearer ${offlineToken}`;
    safeSetStorage('uvToken', offlineToken);
    safeSetStorage('uvUser', JSON.stringify(safeUser));
    setToken(offlineToken);
    setUser(safeUser);
    return { user: safeUser, token: offlineToken };
  };

  const isAuthenticated = Boolean(user && isTokenValid(token));

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        token,
        isAuthenticated,
        authChecking,
        loading,
        login,
        loginAsDemo,
        register,
        logout,
        incrementStat,
        awardVerifiedNoteXp,
        markProblemSolved,
        updateProfile,
        followUser,
        unreadNotifications,
        clearUnreadNotifications,
        notificationsList,
        addNotification,
        prependServerNotification,
        syncNotificationsFromServer,
        applyFollowSync,
        sidebarCollapsed,
        toggleSidebar,
        setSidebarCollapsed,
        mobileNavOpen,
        setMobileNavOpen,
        theme,
        setTheme,
        toggleTheme,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
export { API };
