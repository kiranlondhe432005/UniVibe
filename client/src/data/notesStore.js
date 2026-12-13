const DEMO_NOTE_IDS = new Set(['n1', 'n2', 'n3', 'n4', 'n5', 'n6']);

export function getStoredNotes() {
  const saved = localStorage.getItem('uvNotes');
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return parsed.filter((n) => n && !DEMO_NOTE_IDS.has(String(n._id)));
      }
    } catch (e) {}
  }
  return [];
}

export function getCachedServerNotes() {
  if (typeof localStorage === 'undefined') return [];
  if (localStorage.getItem('uvNotesSource') !== 'server') return [];
  return getStoredNotes();
}

export function saveStoredNotes(notes) {
  try {
    const clean = Array.isArray(notes)
      ? notes.filter((n) => n && !DEMO_NOTE_IDS.has(String(n._id)))
      : [];
    localStorage.setItem('uvNotes', JSON.stringify(clean));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('uvNotesUpdated'));
    }
  } catch {}
}

// Filter notes for the current user:
// - Teachers see verified notes, their own notes, and notes assigned specifically to them
// - Students see verified notes + ONLY their own pending/rejected notes
export function filterNotesForUser(allNotes, currentUser) {
  if (!currentUser) return allNotes.filter((n) => n.verified);
  const currentUserId = String(currentUser._id || '');
  if (currentUser.role === 'teacher') {
    return allNotes.filter((n) => {
      if (n.verified) return true;
      const authorId = String(n.author?._id || n.author || '');
      const assignedId = String(n.assignedTeacher?._id || n.assignedTeacher || '');
      return (authorId && authorId === currentUserId) || (assignedId && assignedId === currentUserId);
    });
  }

  return allNotes.filter((n) => {
    if (n.verified) return true;
    const authorId = String(n.author?._id || n.author || '');
    return authorId !== '' && authorId === currentUserId;
  });
}

// Get non-verified notes assigned to a specific teacher for the audit desk
export function getPendingAuditNotes(allNotes, teacherId = null) {
  return allNotes.filter((n) => {
    if (n.verified) return false;
    if (!teacherId) return true;
    const assignedId = String(n.assignedTeacher?._id || n.assignedTeacher || '');
    return assignedId === String(teacherId);
  });
}

// Merge server-persisted notes with only truly offline-created notes (never re-inject stale demo notes)
export function mergeServerAndLocalNotes(serverNotes, localNotes) {
  const merged = Array.isArray(serverNotes)
    ? serverNotes.filter((n) => n && !DEMO_NOTE_IDS.has(String(n._id)))
    : [];
  (localNotes || []).forEach((ln) => {
    const alreadyExists = merged.some((m) => String(m._id) === String(ln._id));
    if (!alreadyExists && ln.offlineOnly && !DEMO_NOTE_IDS.has(String(ln._id))) {
      merged.push(ln);
    }
  });
  return merged;
}
