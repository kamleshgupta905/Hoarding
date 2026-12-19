import { openDB } from 'idb';

const DB_NAME = 'adh-staff-camera';
const DB_VERSION = 1;
const STORE_NAME = 'pending-photos';
const LEGACY_KEY = 'staff_photo_upload_queue';

let connection;
const getDb = () => connection ??= openDB(DB_NAME, DB_VERSION, {
  blocking() {
    connection?.then(db => db.close());
    connection = undefined;
  },
  terminated() { connection = undefined; },
  upgrade(database) {
    if (!database.objectStoreNames.contains(STORE_NAME)) {
      const store = database.createObjectStore(STORE_NAME, { keyPath: 'id' });
      store.createIndex('capturedAt', 'capturedAt');
    }
  }
}).catch(error => {
  connection = undefined;
  throw error;
});

export const dataUrlToBlob = (dataUrl) => {
  const [metadata, encoded] = String(dataUrl).split(',');
  const mimeType = metadata?.match(/data:([^;]+)/)?.[1] || 'image/jpeg';
  const binary = atob(encoded || '');
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return new Blob([bytes], { type: mimeType });
};

export const blobToDataUrl = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error || new Error('Could not read pending photo.'));
  reader.readAsDataURL(blob);
});

export const migrateLegacyStaffQueue = async () => {
  const raw = localStorage.getItem(LEGACY_KEY);
  if (!raw) return;
  try {
    const legacyItems = JSON.parse(raw);
    const database = await getDb();
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    for (const item of legacyItems) {
      if (!item?.id || !item.fileData) continue;
      await transaction.store.put({
        ...item,
        blob: dataUrlToBlob(item.fileData),
        fileData: undefined,
        preview: undefined
      });
    }
    await transaction.done;
    localStorage.removeItem(LEGACY_KEY);
  } catch (error) {
    console.warn('Legacy staff queue migration skipped:', error);
  }
};

export const getPendingStaffPhotos = async (limit, isEligible) => {
  const database = await getDb();
  const index = database.transaction(STORE_NAME).store.index('capturedAt');
  const photos = [];
  for (let cursor = await index.openCursor(); cursor; cursor = await cursor.continue()) {
    if (!isEligible(cursor.value)) continue;
    photos.push(cursor.value);
    if (photos.length >= limit) break;
  }
  return photos;
};

export const enqueueStaffPhoto = async (item) => {
  const database = await getDb();
  await database.put(STORE_NAME, item);
  return item;
};

// The network may return during detection. Only patch the still-raw record
// inside one transaction, so a late result cannot undo sync or revive a photo.
export async function cacheStaffPhotoTarget(id, target) {
  if (target === undefined) return;
  const database = await getDb();
  const tx = database.transaction(STORE_NAME, 'readwrite');
  const item = await tx.store.get(id);
  if (item?.stamp && item.stamp.target === undefined) {
    item.stamp.target = target;
    await tx.store.put(item);
  }
  await tx.done;
}

export const removePendingStaffPhoto = async (id) => {
  const database = await getDb();
  await database.delete(STORE_NAME, id);
};

export const hasPendingStaffPhoto = async (id) => {
  if (!id) return false;
  const database = await getDb();
  return Boolean(await database.get(STORE_NAME, id));
};

export const countPendingStaffPhotos = async () => {
  const database = await getDb();
  return database.count(STORE_NAME);
};

export async function retryStaffPhotoUpload(upload, canSync) {
  const retryDelays = [0, 550, 1200];
  for (const [index, delay] of retryDelays.entries()) {
    if (delay) await new Promise(resolve => setTimeout(resolve, delay));
    if (!canSync()) return false;
    try {
      await upload();
      return true;
    } catch (error) {
      if (error.retryable === false || index === retryDelays.length - 1) throw error;
    }
  }
  return false;
}
