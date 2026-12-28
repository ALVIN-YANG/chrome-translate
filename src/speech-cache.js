// 只存完整的 DeepSeek PCM。索引没有原文或凭据；本地变速不影响音频内容。
const MAX_BYTES = 32 * 1024 * 1024, MAX_AGE = 7 * 86400000;
const STORE = 'audio';
export async function speechCacheKey({ text, language, config }) {
  const encoded = new TextEncoder().encode(JSON.stringify(['deepseek-pcm-v1', config.key, config.voice, language, text]));
  return crypto.subtle.digest('SHA-256', encoded);
}

async function transaction(mode, run) {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('speech-cache', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE).createIndex('age', ['created', 'size']);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const result = run(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(result?.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

// 只遍历元数据，不读取其他条目的音频。新内容优先，过期项在下次使用时清除。
function prune(store) {
  let bytes = 0;
  const cutoff = Date.now() - MAX_AGE;
  const scan = store.index('age').openKeyCursor(null, 'prev');
  scan.onsuccess = () => {
    const cursor = scan.result;
    if (!cursor) return;
    const [created, size] = cursor.key;
    if (created < cutoff || (bytes += size) > MAX_BYTES) store.delete(cursor.primaryKey);
    cursor.continue();
  };
}

export const speechCache = {
  async get(key) {
    const entry = await transaction('readwrite', store => {
      prune(store);
      return store.get(key);
    });
    if (entry?.created >= Date.now() - MAX_AGE && entry.size === entry.audio?.size) return entry.audio;
  },
  put(key, audio) {
    return transaction('readwrite', store => {
      store.put({ created: Date.now(), size: audio.size, audio }, key);
      prune(store);
    });
  },
  clear() { return transaction('readwrite', store => store.clear()); },
};
