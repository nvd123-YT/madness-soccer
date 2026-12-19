const DB_NAME = "madness-soccer-archive";
const STORE_NAME = "saves";
const SAVE_KEY = "main";
const KEY_INDEX = "chunk-index";
const FALLBACK_KEY = "madness-soccer-save-v1";
const CHUNKED_VERSION = 2;
const MATCH_CHUNK_SIZE = 250;
const RANK_CHUNK_SIZE = 64;

// In-memory record of what is already stored, so later saves write only the
// history chunks that changed instead of copying the whole archive again.
let lastSaved = null;

function matchChunkKey(worldId, index) {
  return String(worldId) + ":m:" + index;
}
function rankChunkKey(worldId, index) {
  return String(worldId) + ":r:" + index;
}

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

function requestValue(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function stripWorld(world) {
  const { matchHistory, ...worldRest } = world ?? {};
  const teams = {};
  for (const [id, team] of Object.entries(worldRest.teams ?? {})) {
    const { rankHistory, ...teamRest } = team;
    teams[id] = teamRest;
  }
  return { ...worldRest, teams };
}

function restoreWorld(stripped, kv) {
  const world = { ...stripped, teams: {} };
  for (const [id, team] of Object.entries(stripped.teams ?? {})) {
    world.teams[id] = { ...team, rankHistory: [] };
  }
  const history = [];
  const matchChunks = [];
  for (let index = 0; ; index += 1) {
    const chunk = kv.get(matchChunkKey(stripped.id, index));
    if (!Array.isArray(chunk)) break;
    matchChunks.push(chunk);
    for (const record of chunk) history.push(record);
  }
  world.matchHistory = history;
  const rankById = new Map();
  const rankChunkIds = [];
  for (let index = 0; ; index += 1) {
    const chunk = kv.get(rankChunkKey(stripped.id, index));
    if (!chunk || typeof chunk !== "object") break;
    const ids = Object.keys(chunk);
    rankChunkIds.push(ids);
    for (const id of ids) {
      const rankHistory = Array.isArray(chunk[id]) ? chunk[id] : [];
      rankById.set(id, rankHistory);
      if (world.teams[id]) world.teams[id].rankHistory = rankHistory;
    }
  }
  return {
    world,
    entry: { worldRef: world, matchChunks, rankById, rankChunkIds }
  };
}

function restorePayload(meta, kv) {
  const worlds = new Map();
  const active = restoreWorld(meta.active, kv);
  worlds.set(meta.active.id, active.entry);
  const archives = (meta.archives ?? []).map((stripped) => {
    const restored = restoreWorld(stripped, kv);
    worlds.set(stripped.id, restored.entry);
    return restored.world;
  });
  const keys = new Set();
  for (const key of kv.keys()) {
    if (key !== SAVE_KEY && key !== KEY_INDEX) keys.add(key);
  }
  lastSaved = { worlds, keys };
  return { schemaVersion: meta.schemaVersion, active: active.world, archives };
}

export async function loadSave() {
  try {
    const db = await openDatabase();
    const meta = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(SAVE_KEY);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error);
    });
    if (meta && meta.chunked === CHUNKED_VERSION) {
      const kv = await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const store = tx.objectStore(STORE_NAME);
        const keysRequest = store.getAllKeys();
        const valuesRequest = store.getAll();
        let keys = null;
        let values = null;
        const tryResolve = () => {
          if (keys === null || values === null) return;
          resolve(new Map(keys.map((key, index) => [key, values[index]])));
        };
        keysRequest.onsuccess = () => { keys = keysRequest.result; tryResolve(); };
        valuesRequest.onsuccess = () => { values = valuesRequest.result; tryResolve(); };
        keysRequest.onerror = () => reject(keysRequest.error);
        valuesRequest.onerror = () => reject(valuesRequest.error);
      });
      db.close();
      return restorePayload(meta, kv);
    }
    db.close();
    if (meta) {
      lastSaved = null;
      return meta;
    }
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

function sameRecords(a, b) {
  if (a === b) return true;
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  for (let index = 0; index < a.length; index += 1) {
    if (a[index] !== b[index]) return false;
  }
  return true;
}

function buildEntry(world) {
  const teams = world.teams ?? {};
  const teamIds = Object.keys(teams).sort();
  const rankById = new Map();
  for (const id of teamIds) rankById.set(id, teams[id]?.rankHistory ?? []);
  const rankChunkIds = [];
  for (let index = 0; index < teamIds.length; index += RANK_CHUNK_SIZE) {
    rankChunkIds.push(teamIds.slice(index, index + RANK_CHUNK_SIZE));
  }
  const history = world.matchHistory ?? [];
  const matchChunks = [];
  for (let index = 0; index < history.length; index += MATCH_CHUNK_SIZE) {
    matchChunks.push(history.slice(index, index + MATCH_CHUNK_SIZE));
  }
  return { worldRef: world, rankById, rankChunkIds, matchChunks };
}

function pushWorldChunks(world, entry, previous, puts, expectedKeys) {
  const worldId = world.id;
  for (let index = 0; index < entry.matchChunks.length; index += 1) {
    const key = matchChunkKey(worldId, index);
    expectedKeys.add(key);
    const chunk = entry.matchChunks[index];
    if (!previous || !sameRecords(previous.matchChunks[index], chunk)) {
      puts.push([key, chunk]);
    }
  }
  for (let index = 0; index < entry.rankChunkIds.length; index += 1) {
    const key = rankChunkKey(worldId, index);
    expectedKeys.add(key);
    const ids = entry.rankChunkIds[index];
    const previousIds = previous?.rankChunkIds[index];
    let changed = !previous || !Array.isArray(previousIds) || previousIds.length !== ids.length;
    if (!changed) {
      for (let i = 0; i < ids.length; i += 1) {
        if (previousIds[i] !== ids[i] ||
          previous.rankById.get(ids[i]) !== entry.rankById.get(ids[i])) {
          changed = true;
          break;
        }
      }
    }
    if (changed) {
      const chunk = {};
      for (const id of ids) chunk[id] = entry.rankById.get(id) ?? [];
      puts.push([key, chunk]);
    }
  }
}

export async function saveSave(value) {
  try {
    const db = await openDatabase();
    const previousKeys = lastSaved
      ? new Set(lastSaved.keys)
      : new Set(await new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, "readonly");
          const req = tx.objectStore(STORE_NAME).get(KEY_INDEX);
          req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
          req.onerror = () => reject(req.error);
        }));
    const worlds = [value.active, ...(value.archives ?? [])].filter(Boolean);
    const entries = new Map();
    const puts = [];
    const expectedKeys = new Set();
    for (const world of worlds) {
      const previous = lastSaved?.worlds.get(world.id) ?? null;
      if (previous && previous.worldRef === world) {
        entries.set(world.id, previous);
        for (const key of previous.matchChunks.keys()) expectedKeys.add(matchChunkKey(world.id, key));
        for (const index of previous.rankChunkIds.keys()) expectedKeys.add(rankChunkKey(world.id, index));
        continue;
      }
      const entry = buildEntry(world);
      entries.set(world.id, entry);
      pushWorldChunks(world, entry, previous, puts, expectedKeys);
    }
    const staleKeys = [];
    for (const key of previousKeys) {
      if (!expectedKeys.has(key)) staleKeys.push(key);
    }
    const meta = {
      schemaVersion: value.schemaVersion,
      chunked: CHUNKED_VERSION,
      active: stripWorld(value.active),
      archives: (value.archives ?? []).map(stripWorld)
    };
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.put(meta, SAVE_KEY);
      store.put([...expectedKeys], KEY_INDEX);
      for (const [key, chunk] of puts) store.put(chunk, key);
      for (const key of staleKeys) store.delete(key);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    db.close();
    lastSaved = { worlds: entries, keys: expectedKeys };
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
    lastSaved = null;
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
