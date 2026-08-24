/**
 * Local blob store for uploaded CVs.
 *
 * CV files are base64 PDFs/DOCX that would instantly blow localStorage's ~5MB
 * quota, so the payloads live in IndexedDB while only lightweight metadata is
 * kept in localStorage. This keeps the CV library fully usable offline.
 */

const DB_NAME = 'careerpulse_cv';
const STORE = 'files';
const DB_VERSION = 1;

let dbPromise: Promise<IDBDatabase> | null = null;

const openDB = (): Promise<IDBDatabase> => {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

  return dbPromise;
};

const withStore = async <T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> => {
  const db = await openDB();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = action(tx.objectStore(STORE));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

export const cvStore = {
  async put(id: string, base64: string): Promise<void> {
    try {
      await withStore('readwrite', store => store.put(base64, id));
    } catch (err) {
      console.error('Could not cache CV locally:', err);
    }
  },

  async get(id: string): Promise<string | null> {
    try {
      const value = await withStore<string | undefined>('readonly', store => store.get(id));
      return value ?? null;
    } catch (err) {
      console.error('Could not read cached CV:', err);
      return null;
    }
  },

  async remove(id: string): Promise<void> {
    try {
      await withStore('readwrite', store => store.delete(id));
    } catch (err) {
      console.error('Could not delete cached CV:', err);
    }
  }
};

/** Reads a File into a bare base64 string (no `data:` prefix). */
export const fileToBase64 = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma === -1 ? result : result.slice(comma + 1));
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

/** Turns a stored base64 payload back into an object URL for viewing/downloading. */
export const base64ToBlobUrl = (base64: string, mimeType: string): string => {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return URL.createObjectURL(new Blob([bytes], { type: mimeType }));
};

export const formatFileSize = (bytes: number): string => {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};
