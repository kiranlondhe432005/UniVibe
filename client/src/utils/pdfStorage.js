import { API_URL, resolveBackendUrl } from '../config/api';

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

export async function savePdfBlob(noteId, fileOrBlob) {
  if (!noteId || !fileOrBlob) return;
  try {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(fileOrBlob, String(noteId));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (e) {}
}

export async function getPdfBlob(noteId) {
  if (!noteId) return null;
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(String(noteId));
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch (e) {
    return null;
  }
}

export async function getPdfBlobUrl(noteId) {
  const blob = await getPdfBlob(noteId);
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
  } catch (e) {}
}

/**
 * Resolves a usable URL for opening/downloading the exact PDF uploaded for `note`.
 * Priority:
 * 1. Backend server file URL (`/uploads/notes/...` or `/api/notes/:id/file`)
 * 2. IndexedDB stored binary blob (for offline fallback across reloads/accounts)
 * 3. Direct http(s) / data URL if provided (never stale `blob:` URLs unless current)
 */
export async function resolveExactPdfUrl(note) {
  if (!note) return null;

  if (note._id && note.fileUrl && note.fileUrl.startsWith('/uploads')) {
    return `${API_URL}/notes/${note._id}/file`;
  }

  if (note.fileUrl && note.fileUrl.startsWith('/uploads')) {
    return resolveBackendUrl(note.fileUrl);
  }

  if (note._id) {
    const idbUrl = await getPdfBlobUrl(note._id);
    if (idbUrl) return idbUrl;
  }

  if (
    note.fileUrl &&
    note.fileUrl !== '#' &&
    !note.fileUrl.startsWith('blob:')
  ) {
    return note.fileUrl;
  }

  return null;
}
