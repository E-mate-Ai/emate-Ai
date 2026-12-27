export type SavedFile = { id: string; name: string };
async function transaction<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>
) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('emate-study-files', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('files');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction('files', mode);
      const request = action(tx.objectStore('files'));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
export const storeFile = (id: string, blob: Blob) =>
  transaction('readwrite', (s) => s.put(blob, id));
export const removeFile = (id: string) => transaction('readwrite', (s) => s.delete(id));
export async function downloadStored(file: SavedFile) {
  const blob = await transaction('readonly', (s) => s.get(file.id));
  if (!(blob instanceof Blob)) throw Error('File unavailable on this device');
  const { downloadFile } = await import('../documentExport');
  downloadFile(blob, file.name);
}
