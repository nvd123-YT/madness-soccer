const DB_NAME = "madness-soccer-archive";
const STORE_NAME = "saves";
const SAVE_KEY = "main";
const FALLBACK_KEY = "madness-soccer-save-v1";

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) return reject(new Error("IndexedDB unavailable"));
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
export async function loadSave() {
  try {
    const db = await openDatabase();
    const value = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(SAVE_KEY);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (value) return value;
  } catch (error) {
    console.warn("IndexedDB load unavailable; checking local fallback.", error);
  }
  try {
    const raw = localStorage.getItem(FALLBACK_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
export async function saveSave(value) {
  try {
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(value, SAVE_KEY);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    db.close();
    return "indexeddb";
  } catch (error) {
    console.warn("IndexedDB save unavailable; using local fallback.", error);
    try {
      localStorage.setItem(FALLBACK_KEY, JSON.stringify(value));
      return "local";
    } catch (fallbackError) {
      console.error("Could not persist the simulator save.", fallbackError);
      return "failed";
    }
  }
}


export async function clearSave() {
  let databaseCleared = false;
  let fallbackCleared = false;
  try {
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    db.close();
    databaseCleared = true;
  } catch (error) {
    console.warn("Could not clear IndexedDB simulator data.", error);
  }
  try {
    localStorage.removeItem(FALLBACK_KEY);
    fallbackCleared = true;
  } catch (error) {
    console.warn("Could not clear local fallback simulator data.", error);
  }
  return databaseCleared ? "indexeddb" : fallbackCleared ? "local" : "failed";
}
