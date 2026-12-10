import axios from 'axios';
import { API } from '../context/AuthContext';

const defaultNotes = [
  {
    _id: 'n1',
    title: 'Data Structures & Algorithms Vault: Graph Algorithms & Dynamic Programming',
    description: 'Complete set of annotated dynamic programming trees, BFS/DFS proofs, and Midterm review recaps.',
    course: 'CS204',
    subject: 'Algorithms',
    university: 'Stanford University',
    professor: 'Prof. Leiserson',
    author: { _id: 'u-auth-1', name: 'Aarav Sharma', university: 'Stanford University', role: 'student' },
    downloads: 4210,
    rating: 4.9,
    ratingCount: 342,
    verified: true,
    status: 'approved',
    pages: 64,
    tags: ['algorithms', 'graphs', 'DP'],
    fileName: 'CS204-Algorithms-Vault.pdf',
    fileSize: '4.8 MB',
    createdAt: new Date(Date.now() - 3600000 * 24 * 3).toISOString(),
  },
  {
    _id: 'n2',
    title: 'Database Management Systems: B+ Trees, Indexing & Normalization Cheatsheet',
    description: 'Stanford DB systems condensed notes with SQL optimization rules and query planning diagrams.',
    course: 'CS301',
    subject: 'Databases',
    university: 'Stanford University',
    professor: 'Dr. Widom',
    author: { _id: 'u-auth-2', name: 'Priya Singh', university: 'Stanford University', role: 'student' },
    downloads: 2940,
    rating: 4.8,
    ratingCount: 218,
    verified: true,
    status: 'approved',
    pages: 48,
    tags: ['databases', 'SQL', 'B-trees'],
    fileName: 'CS301-Databases-Cheatsheet.pdf',
    fileSize: '3.2 MB',
    createdAt: new Date(Date.now() - 3600000 * 24 * 5).toISOString(),
  },
  {
    _id: 'n3',
    title: 'Operating Systems: Concurrency, Semaphores & Virtual Memory Illustrated',
    description: 'UC Berkeley complete diagrammatic memory paging breakdowns with annotated diagrams.',
    course: 'CS210',
    subject: 'Operating Systems',
    university: 'UC Berkeley',
    professor: 'Prof. Patterson',
    author: { _id: 'u-auth-3', name: 'Kevin Lin', university: 'UC Berkeley', role: 'student' },
    downloads: 3820,
    rating: 4.95,
    ratingCount: 401,
    verified: true,
    status: 'approved',
    pages: 72,
    tags: ['OS', 'memory', 'concurrency'],
    fileName: 'CS210-OperatingSystems-Illustrated.pdf',
    fileSize: '5.1 MB',
    createdAt: new Date(Date.now() - 3600000 * 24 * 7).toISOString(),
  },
  {
    _id: 'n4',
    title: 'Machine Learning Fundamentals: Neural Networks, Backprop & Loss Functions',
    description: 'Visual walkthrough of gradient descent, activation functions and CNN architecture diagrams.',
    course: 'AI102',
    subject: 'Machine Learning',
    university: 'Stanford University',
    professor: 'Prof. Ng',
    author: { _id: 'u-auth-4', name: 'Sofia Torres', university: 'Stanford University', role: 'student' },
    downloads: 5100,
    rating: 4.92,
    ratingCount: 512,
    verified: true,
    status: 'approved',
    pages: 90,
    tags: ['ML', 'neural networks', 'AI'],
    fileName: 'AI102-MachineLearning-Core.pdf',
    fileSize: '7.4 MB',
    createdAt: new Date(Date.now() - 3600000 * 24 * 9).toISOString(),
  },
  {
    _id: 'n5',
    title: 'Computer Networks: TCP/IP Stack, Routing Protocols & Socket Programming',
    description: 'Layer-by-layer breakdown of network protocols with coding examples in Python.',
    course: 'CS305',
    subject: 'Networks',
    university: 'MIT',
    professor: 'Prof. Balakrishnan',
    author: { _id: 'u-auth-5', name: 'Devon Ray', university: 'MIT', role: 'student' },
    downloads: 1820,
    rating: 4.7,
    ratingCount: 156,
    verified: false,
    status: 'pending',
    pages: 56,
    tags: ['networking', 'TCP', 'sockets'],
    fileName: 'CS305-ComputerNetworks.pdf',
    fileSize: '3.9 MB',
    createdAt: new Date(Date.now() - 3600000 * 4).toISOString(),
  },
  {
    _id: 'n6',
    title: 'Linear Algebra for ML: Eigenvalues, SVD & Matrix Decomposition',
    description: 'MIT OCW-style notes condensed into clear derivations with visual intuition for key concepts.',
    course: 'MATH201',
    subject: 'Linear Algebra',
    university: 'MIT',
    professor: 'Prof. Strang',
    author: { _id: 'u-auth-6', name: 'Elena Rostova', university: 'MIT', role: 'student' },
    downloads: 3100,
    rating: 4.85,
    ratingCount: 289,
    verified: true,
    status: 'approved',
    pages: 44,
    tags: ['math', 'linear algebra', 'ML'],
    fileName: 'MATH201-LinearAlgebra-Notes.pdf',
    fileSize: '2.8 MB',
    createdAt: new Date(Date.now() - 3600000 * 24 * 12).toISOString(),
  },
];

export function getStoredNotes() {
  const saved = localStorage.getItem('uvNotes');
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch (e) {}
  }
  try {
    localStorage.setItem('uvNotes', JSON.stringify(defaultNotes));
  } catch {}
  return defaultNotes;
}

export function saveStoredNotes(notes) {
  try {
    localStorage.setItem('uvNotes', JSON.stringify(notes));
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
  const merged = Array.isArray(serverNotes) ? [...serverNotes] : [];
  (localNotes || []).forEach((ln) => {
    const alreadyExists = merged.some((m) => String(m._id) === String(ln._id));
    if (!alreadyExists && ln.offlineOnly) {
      merged.push(ln);
    }
  });
  return merged;
}
