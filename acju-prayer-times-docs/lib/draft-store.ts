/** Keeps the Photocraft autosave in this browser. Files are too big for localStorage. */
const DB = 'poster-admin';
const STORE = 'files';

export interface SavedWork {
  name: string;
  file: Blob;
  at: number;
}

function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(STORE, mode);
      const request = work(tx.objectStore(STORE));
      tx.oncomplete = () => {
        db.close();
        resolve(request.result);
      };
      tx.onerror = tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}

export const saveWork = (work: SavedWork) => run('readwrite', (s) => s.put(work, 'photocraft')).then(() => undefined);
export const loadWork = () => run<SavedWork | undefined>('readonly', (s) => s.get('photocraft')).catch(() => undefined);
