import { API_URL, resolveBackendUrl } from '../config/api';
import { dedupeRequest, isSessionTokenValid } from './authCache';

const DB_NAME = 'univibe_pdf_store';
const STORE_NAME = 'pdfs';

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      return reject(new Error('IndexedDB not supported'));
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function savePdfBlob(noteId, fileOrBlob, fileUrl = '') {
  if (!noteId || !fileOrBlob) return;
  try {
    const db = await openDb();
    const record = {
      blob: fileOrBlob,
      fileUrl: fileUrl || '',
      savedAt: Date.now(),
    };
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record, String(noteId));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {}
}

export async function getPdfBlob(noteId, expectedFileUrl = null) {
  if (!noteId) return null;
  try {
    const db = await openDb();
    const record = await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(String(noteId));
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
    if (!record) return null;

    // Backwards-compatible with legacy raw Blob entries
    if (record instanceof Blob) {
      return record;
    }

    if (record.blob instanceof Blob) {
      if (expectedFileUrl && record.fileUrl && record.fileUrl !== expectedFileUrl) {
        return null; // File was replaced on server; invalidate stale local blob
      }
      return record.blob;
    }

    return null;
  } catch {
    return null;
  }
}

export async function getPdfBlobUrl(noteId, expectedFileUrl = null) {
  const blob = await getPdfBlob(noteId, expectedFileUrl);
  if (!blob) return null;
  return URL.createObjectURL(blob);
}

export async function deletePdfBlob(noteId) {
  if (!noteId) return;
  try {
    const db = await openDb();
    await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(String(noteId));
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {}
}

/**
 * Returns the cached PDF Blob from IndexedDB if present, otherwise fetches it
 * with the active Bearer JWT, caches it in IndexedDB on the laptop, and returns it.
 */
export async function fetchAndCachePdfBlob(note) {
  if (!note?._id) return null;

  let token = null;
  try {
    token = localStorage.getItem('uvToken');
  } catch {}
  if (!isSessionTokenValid(token)) {
    return null;
  }

  // 1. Check local IndexedDB cache first (instant 0ms load, no server hit)
  const cachedBlob = await getPdfBlob(note._id, note.fileUrl || null);
  if (cachedBlob) {
    return cachedBlob;
  }

  // 2. Fetch once from server with Authorization header and cache locally
  if (note.fileUrl && note.fileUrl.startsWith('/uploads')) {
    return dedupeRequest(`pdf:${String(note._id)}:${note.fileUrl}`, async () => {
      const headers = { Authorization: `Bearer ${token}` };
      let resp = await fetch(`${API_URL}/notes/${note._id}/file`, { headers }).catch(() => null);
      if (!resp || !resp.ok) {
        resp = await fetch(resolveBackendUrl(note.fileUrl), { headers }).catch(() => null);
      }
      if (!resp || !resp.ok) {
        return null;
      }
      const blob = await resp.blob();
      if (!blob || blob.size === 0) return null;
      await savePdfBlob(note._id, blob, note.fileUrl);
      return blob;
    });
  }

  return null;
}

/**
 * Resolves a usable URL for opening/rendering the exact PDF uploaded for `note`.
 * Enforces an active authorized session before serving local cache or fetching.
 */
export async function resolveExactPdfUrl(note) {
  if (!note) return null;

  let token = null;
  try {
    token = localStorage.getItem('uvToken');
  } catch {}
  if (!isSessionTokenValid(token)) {
    return null;
  }

  const blob = await fetchAndCachePdfBlob(note);
  if (blob) {
    return URL.createObjectURL(blob);
  }

  if (
    note.fileUrl &&
    note.fileUrl !== '#' &&
    !note.fileUrl.startsWith('blob:') &&
    !note.fileUrl.startsWith('/uploads')
  ) {
    return note.fileUrl;
  }

  return null;
}
