/**
 * Lưu bản nháp câu chữ ngoại tuyến trong IndexedDB (INV-08).
 * - TTL tối đa 24 giờ.
 * - KHÔNG lưu audio Blob dài hạn; KHÔNG tự động gửi hàng loạt khi mạng trở lại.
 * - Giữ nguyên `requestId` khi người dùng chủ động bấm gửi lại.
 */

export const OFFLINE_DRAFT_TTL_MS = 24 * 60 * 60 * 1000;
const DB_NAME = "smart-wallet-offline-drafts";
const DB_VERSION = 1;
const STORE_NAME = "drafts";

export interface OfflineTextDraft {
  requestId: string;
  text: string;
  createdAt: number;
  expiresAt: number;
}

export function isOfflineDraftExpired(
  draft: OfflineTextDraft,
  nowMs: number = Date.now()
): boolean {
  return draft.expiresAt <= nowMs;
}

function openDraftsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "requestId" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveOfflineTextDraft(
  requestId: string,
  text: string
): Promise<OfflineTextDraft | null> {
  if (typeof indexedDB === "undefined") {
    return null;
  }
  const now = Date.now();
  const draft: OfflineTextDraft = {
    requestId,
    text: text.trim().slice(0, 300),
    createdAt: now,
    expiresAt: now + OFFLINE_DRAFT_TTL_MS,
  };

  const db = await openDraftsDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(draft);
    tx.oncomplete = () => {
      db.close();
      resolve(draft);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function listOfflineTextDrafts(): Promise<OfflineTextDraft[]> {
  if (typeof indexedDB === "undefined") {
    return [];
  }
  const db = await openDraftsDb();
  const now = Date.now();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();

    req.onsuccess = () => {
      const all = (req.result as OfflineTextDraft[]) ?? [];
      const active: OfflineTextDraft[] = [];
      for (const item of all) {
        if (item.expiresAt <= now) {
          store.delete(item.requestId);
        } else {
          active.push(item);
        }
      }
      active.sort((a, b) => b.createdAt - a.createdAt);
      resolve(active);
    };
    tx.oncomplete = () => db.close();
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function deleteOfflineTextDraft(requestId: string): Promise<void> {
  if (typeof indexedDB === "undefined") {
    return;
  }
  const db = await openDraftsDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(requestId);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}
