/**
 * Dual persistent portrait & settings storage for DREAMSCAPE AI:
 * 1. Disk storage via Vite dev middleware (saves to public/saved-portrait.<ext>)
 *    so the photo stays EVEN across browser cache clears, ports, VS Code restarts, or PC reboots.
 * 2. IndexedDB fallback so persistence also works in static production builds (`dist/`).
 */

const DB_NAME = 'dreamscape_ai_db';
const STORE_NAME = 'portrait';
const PORTRAIT_KEY = 'active_portrait';
const SETTINGS_KEY = 'dreamscape_ai_settings_v1';

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(value) {
  try {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(value, PORTRAIT_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore storage errors
  }
}

async function idbGet() {
  try {
    const db = await openDb();
    const val = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(PORTRAIT_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return val;
  } catch {
    return null;
  }
}

async function idbClear() {
  try {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(PORTRAIT_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}

/**
 * Save uploaded portrait persistently to both project disk (public/) and IndexedDB.
 */
export async function persistPortrait(dataUrl, fileName) {
  await idbSet({ dataUrl, fileName, savedAt: new Date().toISOString() });
  try {
    const res = await fetch('/api/portrait', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataUrl, fileName }),
    });
    if (res.ok) {
      const json = await res.json();
      return { savedToDisk: Boolean(json?.ok), url: json?.url };
    }
  } catch {
    // Static build without dev server — IndexedDB still keeps it saved!
  }
  return { savedToDisk: false };
}

/**
 * Load previously saved portrait (prefers project disk file public/saved-portrait.*).
 */
export async function loadPersistedPortrait() {
  // 1. Check project disk file (works across browser restarts, cache clears, and builds!)
  try {
    const metaRes = await fetch(`/saved-portrait.json?t=${Date.now()}`, { cache: 'no-store' });
    if (metaRes.ok) {
      const meta = await metaRes.json();
      if (meta?.exists && meta?.url) {
        return {
          src: `${meta.url}?t=${Date.now()}`,
          fileName: meta.fileName || 'Saved Portrait',
          source: 'disk',
        };
      }
    }
  } catch {
    // No saved disk file yet
  }

  // 2. Fallback to IndexedDB
  const local = await idbGet();
  if (local?.dataUrl) {
    return {
      src: local.dataUrl,
      fileName: local.fileName || 'Saved Portrait',
      source: 'browser',
    };
  }

  return null;
}

/**
 * Remove saved portrait from both disk and IndexedDB.
 */
export async function clearPersistedPortrait() {
  await idbClear();
  try {
    await fetch('/api/portrait', { method: 'DELETE' });
  } catch {
    // ignore in static build
  }
}

export function saveStudioSettings(settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export function loadStudioSettings(defaults) {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaults;
    return { ...defaults, ...JSON.parse(raw) };
  } catch {
    return defaults;
  }
}
