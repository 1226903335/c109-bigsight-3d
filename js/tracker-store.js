/**
 * Comic Market 109 · Unified Persistent Progress & Cloud Sync Store (v46)
 *
 * Features:
 * 1. Per-day independent 3-state corporate booth tracker ('todo' | 'skip' | 'done')
 *    - All 54 corporate booths track independently per day (`<code>@d<day>`) so Day 1 core booths
 *      can be re-collected on Day 2 cleanly, while still showing cross-day "已领过" hints!
 *    - Legacy cross-day bare keys (`<code>`) auto-migrate to Day 1 (`<code>@d1`).
 * 2. Local Dual-Write Persistence: synchronous localStorage + asynchronous IndexedDB mirror + navigator.storage.persist()
 * 3. Zero-Server Backup & Transfer: compact #sync=... recovery URL / code + JSON file export/import
 * 4. Private GitHub Gist Cloud Sync: token-only auto-discovery, conflict-free per-key timestamp merge, offline queue + online auto-flush
 */

const LS_STATE_KEY = 'c109_tracker_state_v2';
const LS_LEGACY_PLAN_KEY = 'c109_bigsight_dayplan_done_v1';
const LS_GIST_CFG_KEY = 'c109_gist_sync_cfg_v1';
const IDB_NAME = 'c109_bigsight_db';
const IDB_STORE = 'kv';
const IDB_KEY = 'tracker_state_v2';
const GIST_FILENAME = 'c109-bigsight-progress.json';

export const DAILY_CORP_CODES = new Set(['1451', '1324']);

export function isDailyCorp(code) {
  return DAILY_CORP_CODES.has(String(code || ''));
}

export function getCorpKey(code, day = 1) {
  const c = String(code || '');
  return `${c}@d${day || 1}`;
}

function normalizeCorpStorageKey(k) {
  const s = String(k || '');
  if (!s) return s;
  return s.includes('@d') ? s : `${s}@d1`;
}

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64) {
  const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
  const std = b64.replace(/-/g, '+').replace(/_/g, '/') + pad;
  const bin = atob(std);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function openIDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IDB open failed'));
  });
}

async function idbGet(key) {
  try {
    const db = await openIDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function idbSet(key, val) {
  try {
    const db = await openIDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(val, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return true;
  } catch {
    return false;
  }
}

const GIST_TIMEOUT_MS = 20000;
const SYNC_RETRY_SECONDS = [15, 30, 60, 120, 300];

/** One GitHub call. Errors that go away by themselves (no signal, timeout, busy server) carry `retry: true`. */
async function gistRequest(url, init, failText) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), GIST_TIMEOUT_MS);
  let resp;
  let data = null;
  try {
    // no-store: GitHub lets browsers reuse an answer for a minute, which would hide what another device just wrote
    resp = await fetch(url, { ...init, cache: 'no-store', signal: ctl.signal });
    if (resp.ok) data = await resp.json();
  } catch {
    const err = new Error('连不上 GitHub（没有信号或网络太慢）');
    err.retry = true;
    throw err;
  } finally {
    clearTimeout(timer);
  }
  if (!resp.ok && resp.status !== 404) {
    const err = new Error(resp.status === 401 ? 'GitHub Token 无效或已过期，请重新粘贴' : failText(resp.status));
    const limited = resp.status === 403 && (resp.headers.get('retry-after') || resp.headers.get('x-ratelimit-remaining') === '0');
    err.retry = resp.status >= 500 || resp.status === 429 || resp.status === 409 || !!limited;
    throw err;
  }
  return { ok: resp.ok, status: resp.status, data };
}

export class TrackerStore {
  constructor() {
    this.state = this._loadFromLocalStorage();
    this.gistCfg = this._loadGistConfig();
    this.storagePersisted = null; // null | true | false
    this.idbReady = false;
    this.cloudStatus = 'idle'; // 'idle' | 'syncing' | 'ok' | 'offline_queued' | 'error'
    this.cloudMessage = '';
    this.pendingCloudSync = false;
    this._syncTimer = null;
    this._retryTimer = null;
    this._retryCount = 0;
    this._syncInFlight = null;
    this._syncWaiting = false;
    this._listeners = new Set();
    this._favourites = null; // { exportFull(), exportCompact(), merge(raw) } – the booth list kept by the app

    if (typeof window !== 'undefined') {
      const syncPending = () => {
        if (this.pendingCloudSync && this.gistCfg.token && this.gistCfg.autoSync) {
          this.syncWithGist({ silent: true }).catch(() => {});
        }
      };
      window.addEventListener('online', syncPending);
      // Phones stop timers while the screen is off: catch up as soon as the page is looked at again
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') syncPending();
      });
    }
  }

  subscribe(fn) {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  /** Let the app's favourites travel with every backup and sync */
  bindFavourites(adapter) {
    this._favourites = adapter;
  }

  noteFavouritesChanged() {
    this._scheduleAutoSync();
  }

  _emit(reason = 'change') {
    for (const fn of this._listeners) {
      try {
        fn(reason, this);
      } catch {
        // Ignore listener errors
      }
    }
  }

  _emptyState() {
    return {
      version: 2,
      updatedAt: 0,
      corp: {}, // { [corpKey]: { s: 'todo'|'skip'|'done', t: ms } }
      planDone: {}, // { [stopId]: ms } (non-corporate stops)
      planUndone: {}, // { [stopId]: ms } un-checked stops: without this record a merge would bring the old check-off back
    };
  }

  _normalizeState(raw) {
    const out = this._emptyState();
    if (!raw || typeof raw !== 'object') return out;
    out.updatedAt = Number(raw.updatedAt) || 0;
    if (raw.corp && typeof raw.corp === 'object') {
      for (const [rawKey, v] of Object.entries(raw.corp)) {
        const k = normalizeCorpStorageKey(rawKey);
        let entry = null;
        if (typeof v === 'string') {
          if (v === 'done' || v === 'skip') entry = { s: v, t: out.updatedAt || Date.now() };
        } else if (v && typeof v === 'object' && (v.s === 'done' || v.s === 'skip' || v.s === 'todo')) {
          entry = { s: v.s, t: Number(v.t) || out.updatedAt || Date.now() };
        }
        if (entry && (!out.corp[k] || entry.t >= (out.corp[k].t || 0))) {
          out.corp[k] = entry;
        }
      }
    }
    if (raw.planDone && typeof raw.planDone === 'object') {
      if (Array.isArray(raw.planDone)) {
        for (const id of raw.planDone) out.planDone[String(id)] = out.updatedAt || Date.now();
      } else {
        for (const [k, v] of Object.entries(raw.planDone)) {
          if (v) out.planDone[k] = Number(v) || out.updatedAt || Date.now();
        }
      }
    }
    if (raw.planUndone && typeof raw.planUndone === 'object') {
      for (const [k, v] of Object.entries(raw.planUndone)) {
        const ts = Number(v) || 0;
        if (ts <= 0) continue;
        if ((out.planDone[k] || 0) > ts) continue;
        delete out.planDone[k];
        out.planUndone[k] = ts;
      }
    }
    return out;
  }

  _loadFromLocalStorage() {
    try {
      const raw = localStorage.getItem(LS_STATE_KEY);
      if (raw) {
        return this._normalizeState(JSON.parse(raw));
      }
    } catch {
      // Fall through to legacy migration
    }
    const migrated = this._emptyState();
    try {
      const legRaw = localStorage.getItem(LS_LEGACY_PLAN_KEY);
      const legArr = legRaw ? JSON.parse(legRaw) : [];
      if (Array.isArray(legArr) && legArr.length > 0) {
        const now = Date.now();
        migrated.updatedAt = now;
        for (const id of legArr) {
          const m = String(id).match(/^d(\d)_(?:corp|unsched|p\d)_(\d{3,4})$/);
          if (m) {
            const key = getCorpKey(m[2], Number(m[1]));
            migrated.corp[key] = { s: 'done', t: now };
          } else {
            migrated.planDone[String(id)] = now;
          }
        }
        try {
          localStorage.setItem(LS_STATE_KEY, JSON.stringify(migrated));
        } catch {
          // ignore
        }
      }
    } catch {
      // ignore
    }
    return migrated;
  }

  _persistLocal() {
    this.state.updatedAt = Date.now();
    try {
      localStorage.setItem(LS_STATE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore quota errors
    }
    idbSet(IDB_KEY, this.state).then((ok) => {
      if (ok) this.idbReady = true;
    });
  }

  async initAsync() {
    // 1. Request persistent storage from browser so OS/Chrome does not auto-evict under pressure
    try {
      if (navigator.storage && typeof navigator.storage.persist === 'function') {
        const already = typeof navigator.storage.persisted === 'function' ? await navigator.storage.persisted() : false;
        this.storagePersisted = already || (await navigator.storage.persist());
      }
    } catch {
      this.storagePersisted = false;
    }

    // 2. Reconcile with IndexedDB mirror (recovers data if localStorage was wiped!)
    try {
      const idbVal = await idbGet(IDB_KEY);
      if (idbVal) {
        this.idbReady = true;
        const normalized = this._normalizeState(idbVal);
        const changed = this._mergeIntoLocal(normalized);
        if (changed) {
          try {
            localStorage.setItem(LS_STATE_KEY, JSON.stringify(this.state));
          } catch {
            // ignore
          }
          this._emit('idb_restored');
        }
      } else {
        const ok = await idbSet(IDB_KEY, this.state);
        this.idbReady = ok;
      }
    } catch {
      // ignore
    }

    // 3. Auto-pull from private GitHub Gist if configured & online
    if (this.gistCfg.token && this.gistCfg.autoSync && typeof navigator !== 'undefined' && navigator.onLine) {
      this.syncWithGist({ silent: true }).catch(() => {});
    }

    this._emit('init');
  }

  // ==================== CORPORATE 3-STATE API ====================

  getCorpStatus(code, day = 1) {
    const key = getCorpKey(code, day);
    return this.state.corp[key]?.s || 'todo';
  }

  getCorpOtherDaysDone(code, currentDay = 1) {
    const cur = Number(currentDay) || 1;
    const days = [];
    for (const d of [1, 2, 3]) {
      if (d === cur) continue;
      if (this.getCorpStatus(code, d) === 'done') days.push(d);
    }
    return days;
  }

  setCorpStatus(code, status, day = 1) {
    const valid = status === 'done' || status === 'skip' ? status : 'todo';
    const key = getCorpKey(code, day);
    const prev = this.state.corp[key]?.s || 'todo';
    if (prev === valid) return false;
    // Always later than the state it replaces, even if that came from a device whose clock runs ahead
    this.state.corp[key] = { s: valid, t: Math.max(Date.now(), (this.state.corp[key]?.t || 0) + 1) };
    this._persistLocal();
    this._scheduleAutoSync();
    this._emit('corp_change');
    return true;
  }

  cycleCorpStatus(code, day = 1) {
    const cur = this.getCorpStatus(code, day);
    const next = cur === 'todo' ? 'done' : cur === 'done' ? 'skip' : 'todo';
    this.setCorpStatus(code, next, day);
    return next;
  }

  getCorpStatusMapForDay(codes, day = 1) {
    const map = {};
    for (const c of codes) {
      map[String(c)] = this.getCorpStatus(c, day);
    }
    return map;
  }

  getCorpCounts(codes, day = 1) {
    let done = 0;
    let skip = 0;
    let todo = 0;
    for (const c of codes) {
      const s = this.getCorpStatus(c, day);
      if (s === 'done') done++;
      else if (s === 'skip') skip++;
      else todo++;
    }
    return { done, skip, todo, total: codes.length };
  }

  // ==================== DAY PLAN STOP STATUS API ====================

  isPlanStopDone(stop, day = 1) {
    if (!stop) return false;
    if (stop.corpCode && stop.kind !== 'event') {
      return this.getCorpStatus(stop.corpCode, stop.day || day) === 'done';
    }
    return !!this.state.planDone[stop.id];
  }

  getPlanStopStatus(stop, day = 1) {
    if (!stop) return 'todo';
    if (stop.corpCode && stop.kind !== 'event') {
      return this.getCorpStatus(stop.corpCode, stop.day || day);
    }
    return this.state.planDone[stop.id] ? 'done' : 'todo';
  }

  setPlanStopDone(stop, isDone, day = 1) {
    if (!stop) return;
    if (stop.corpCode && stop.kind !== 'event') {
      this.setCorpStatus(stop.corpCode, isDone ? 'done' : 'todo', stop.day || day);
      return;
    }
    const { planDone, planUndone } = this.state;
    const ts = Math.max(Date.now(), (planDone[stop.id] || 0) + 1, (planUndone[stop.id] || 0) + 1);
    if (isDone) {
      planDone[stop.id] = ts;
      delete planUndone[stop.id];
    } else if (planDone[stop.id]) {
      delete planDone[stop.id];
      planUndone[stop.id] = ts;
    }
    this._persistLocal();
    this._scheduleAutoSync();
    this._emit('plan_change');
  }

  setPlanStopSkipped(stop, day = 1) {
    if (!stop) return;
    if (stop.corpCode && stop.kind !== 'event') {
      this.setCorpStatus(stop.corpCode, 'skip', stop.day || day);
    }
  }

  getCompletedStopIdSet(plan) {
    const set = new Set();
    if (!plan || !plan.stops) return set;
    for (const s of plan.stops) {
      if (this.isPlanStopDone(s, plan.day)) set.add(s.id);
    }
    return set;
  }

  // ==================== MERGE / BACKUP LINK / JSON EXPORT-IMPORT ====================

  _mergeIntoLocal(incoming) {
    this._lastMergeKept = 0; // incoming check-offs that lost to a later change made on this device
    if (!incoming || typeof incoming !== 'object') return false;
    let changed = false;

    for (const [k, v] of Object.entries(incoming.corp || {})) {
      const local = this.state.corp[k];
      if (!local || (v.t || 0) > (local.t || 0)) {
        if (!local || local.s !== v.s) changed = true;
        this.state.corp[k] = { s: v.s, t: v.t || Date.now() };
      } else if (v.s !== 'todo' && v.s !== local.s) {
        this._lastMergeKept++;
      }
    }
    // Plan stops: whichever happened last wins, checking off or un-checking
    const { planDone, planUndone } = this.state;
    for (const [k, ts] of Object.entries(incoming.planDone || {})) {
      if (planUndone[k] && ts <= planUndone[k]) {
        this._lastMergeKept++;
        continue;
      }
      if (!planDone[k] || ts > planDone[k]) {
        if (!planDone[k]) changed = true;
        planDone[k] = ts || Date.now();
        delete planUndone[k];
      }
    }
    for (const [k, ts] of Object.entries(incoming.planUndone || {})) {
      if (ts <= (planUndone[k] || 0) || (planDone[k] || 0) > ts) continue;
      if (planDone[k]) changed = true;
      delete planDone[k];
      planUndone[k] = ts;
    }
    if ((incoming.updatedAt || 0) > (this.state.updatedAt || 0)) {
      this.state.updatedAt = incoming.updatedAt;
    }
    return changed;
  }

  exportCompactPayload() {
    const d = [];
    const s = [];
    for (const [k, v] of Object.entries(this.state.corp)) {
      if (v.s === 'done') d.push(k);
      else if (v.s === 'skip') s.push(k);
    }
    const p = Object.keys(this.state.planDone);
    const obj = { v: 2, t: this.state.updatedAt || Date.now(), d, s, p };
    if (this._favourites) obj.c = this._favourites.exportCompact();
    return toBase64Url(JSON.stringify(obj));
  }

  exportRecoveryUrl() {
    const code = this.exportCompactPayload();
    const base = typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '';
    return `${base}#sync=${code}`;
  }

  exportFullJson() {
    return JSON.stringify(
      {
        app: 'c109-bigsight-3d',
        exportedAt: new Date().toISOString(),
        ...this.state,
        ...(this._favourites ? this._favourites.exportFull() : {}),
      },
      null,
      2
    );
  }

  _decodeImportText(rawText) {
    const txt = (rawText || '').trim();
    if (!txt) throw new Error('请输入恢复链接、进度码或 JSON 内容');

    let parsed = null;
    const hashMatch = txt.match(/#sync=([A-Za-z0-9\-_]+)/);
    if (hashMatch) {
      parsed = JSON.parse(fromBase64Url(hashMatch[1]));
    } else if (txt.startsWith('{')) {
      parsed = JSON.parse(txt);
    } else {
      parsed = JSON.parse(fromBase64Url(txt));
    }
    return parsed;
  }

  _stateFromImport(parsed) {
    // Handle compact format { v: 2, t, d: [], s: [], p: [] }
    if (parsed && (Array.isArray(parsed.d) || Array.isArray(parsed.s) || Array.isArray(parsed.p))) {
      const ts = Number(parsed.t) || Date.now();
      const out = this._emptyState();
      out.updatedAt = ts;
      for (const k of parsed.d || []) out.corp[normalizeCorpStorageKey(k)] = { s: 'done', t: ts };
      for (const k of parsed.s || []) out.corp[normalizeCorpStorageKey(k)] = { s: 'skip', t: ts };
      for (const id of parsed.p || []) out.planDone[String(id)] = ts;
      return out;
    }
    return this._normalizeState(parsed);
  }

  importFromText(rawText, mode = 'merge') {
    const raw = this._decodeImportText(rawText);
    const incoming = this._stateFromImport(raw);
    this._lastMergeKept = 0;
    if (mode === 'replace') {
      this.state = incoming;
    } else {
      // For merge, bump imported timestamps slightly if needed so imported non-todo entries win over untouched local defaults
      this._mergeIntoLocal(incoming);
    }
    const fav = this._favourites ? this._favourites.merge(raw) : null;
    this._persistLocal();
    this._scheduleAutoSync();
    this._emit('import');
    let doneCnt = 0;
    let skipCnt = 0;
    for (const v of Object.values(this.state.corp)) {
      if (v.s === 'done') doneCnt++;
      else if (v.s === 'skip') skipCnt++;
    }
    return {
      corpDone: doneCnt,
      corpSkip: skipCnt,
      planDone: Object.keys(this.state.planDone).length,
      favourites: fav ? fav.total : 0,
      keptLocal: this._lastMergeKept + (fav ? fav.kept : 0),
    };
  }

  resetAll() {
    // Record every item as un-checked, or the next sync would restore it all
    const next = this._emptyState();
    const now = Date.now();
    for (const [k, v] of Object.entries(this.state.corp)) next.corp[k] = { s: 'todo', t: Math.max(now, (v.t || 0) + 1) };
    next.planUndone = { ...this.state.planUndone };
    for (const [k, ts] of Object.entries(this.state.planDone)) next.planUndone[k] = Math.max(now, ts + 1);
    this.state = next;
    this._persistLocal();
    this._scheduleAutoSync();
    this._emit('reset');
  }

  // ==================== PRIVATE GITHUB GIST CLOUD SYNC ====================

  _loadGistConfig() {
    try {
      const raw = localStorage.getItem(LS_GIST_CFG_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return {
        token: parsed.token || '',
        gistId: parsed.gistId || '',
        autoSync: parsed.autoSync !== false,
        lastSyncAt: parsed.lastSyncAt || 0,
      };
    } catch {
      return { token: '', gistId: '', autoSync: true, lastSyncAt: 0 };
    }
  }

  saveGistConfig(partial) {
    this.gistCfg = { ...this.gistCfg, ...partial };
    try {
      localStorage.setItem(LS_GIST_CFG_KEY, JSON.stringify(this.gistCfg));
    } catch {
      // ignore
    }
    this._emit('gist_cfg');
  }

  clearGistConfig() {
    this.gistCfg = { token: '', gistId: '', autoSync: true, lastSyncAt: 0 };
    this.cloudStatus = 'idle';
    this.cloudMessage = '';
    this.pendingCloudSync = false;
    this._stopRetry();
    if (this._syncTimer) clearTimeout(this._syncTimer);
    this._syncTimer = null;
    try {
      localStorage.removeItem(LS_GIST_CFG_KEY);
    } catch {
      // ignore
    }
    this._emit('gist_cfg');
  }

  _scheduleAutoSync() {
    if (!this.gistCfg.token || !this.gistCfg.autoSync) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.pendingCloudSync = true;
      this.cloudStatus = 'offline_queued';
      this.cloudMessage = '离线已存本机，联网后自动同步至 Gist';
      this._emit('cloud_status');
      return;
    }
    if (this._syncTimer) clearTimeout(this._syncTimer);
    this._syncTimer = setTimeout(() => {
      this._syncTimer = null;
      this.syncWithGist({ silent: true }).catch(() => {});
    }, 2500);
  }

  _stopRetry() {
    if (this._retryTimer) clearTimeout(this._retryTimer);
    this._retryTimer = null;
    this._retryCount = 0;
  }

  /** Try again later, waiting longer each time. Returns the wait in seconds. */
  _scheduleRetry() {
    const wait = SYNC_RETRY_SECONDS[Math.min(this._retryCount, SYNC_RETRY_SECONDS.length - 1)];
    this._retryCount++;
    if (this._retryTimer) clearTimeout(this._retryTimer);
    this._retryTimer = setTimeout(() => {
      this._retryTimer = null;
      this.syncWithGist({ silent: true }).catch(() => {});
    }, wait * 1000);
    return wait;
  }

  /** One sync at a time: two running together would each overwrite what the other just wrote */
  async syncWithGist({ silent = false } = {}) {
    if (this._syncInFlight) {
      if (silent && this._syncWaiting) return null; // the sync already waiting will carry this change too
      this._syncWaiting = true;
      while (this._syncInFlight) await this._syncInFlight.catch(() => {});
      this._syncWaiting = false;
    }
    const run = this._runGistSync({ silent });
    this._syncInFlight = run;
    try {
      return await run;
    } finally {
      this._syncInFlight = null;
    }
  }

  async _runGistSync({ silent }) {
    const token = (this.gistCfg.token || '').trim();
    if (!token) {
      if (!silent) throw new Error('请先填写仅含 gist 权限的 GitHub Token');
      return null;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.pendingCloudSync = true;
      this.cloudStatus = 'offline_queued';
      this.cloudMessage = '当前离线，记录已安全存入本机，恢复网络后自动云同步';
      this._emit('cloud_status');
      return null;
    }

    this.cloudStatus = 'syncing';
    this.cloudMessage = '正在与私有 GitHub Gist 双向合并…';
    this._emit('cloud_status');

    const headers = {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };

    try {
      let gistId = (this.gistCfg.gistId || '').trim();

      // Auto-discover existing sync gist so a second device only needs the Token!
      if (!gistId) {
        const authFail = (status) =>
          status >= 500 || status === 429
            ? `GitHub 暂时没有响应 (HTTP ${status})`
            : `GitHub 鉴权失败 (HTTP ${status})，请确认 Token 勾选了 gist 权限`;
        const listResp = await gistRequest('https://api.github.com/gists?per_page=100', { headers }, authFail);
        if (!listResp.ok) throw new Error(authFail(listResp.status));
        const gists = listResp.data;
        const found = Array.isArray(gists) ? gists.find((g) => g.files && g.files[GIST_FILENAME]) : null;
        if (found) {
          gistId = found.id;
        }
      }

      if (gistId) {
        const getResp = await gistRequest(
          `https://api.github.com/gists/${encodeURIComponent(gistId)}`,
          { headers },
          (status) => `拉取 Gist 失败 (HTTP ${status})`
        );
        if (getResp.status === 404) {
          gistId = '';
        } else {
          const gistData = getResp.data;
          const fileObj = gistData.files && gistData.files[GIST_FILENAME];
          if (fileObj && fileObj.content) {
            let remoteRaw = null;
            try {
              remoteRaw = JSON.parse(fileObj.content);
            } catch {
              // Ignore malformed remote JSON, will overwrite cleanly below
            }
            if (remoteRaw) {
              this._mergeIntoLocal(this._normalizeState(remoteRaw));
              if (this._favourites) this._favourites.merge(remoteRaw);
              this._persistLocal();
            }
          }
        }
      }

      const payloadBody = JSON.stringify({
        description: 'C109 Tokyo Big Sight 3D Map · 53社企业摊与3日进度私有云同步',
        public: false,
        files: {
          [GIST_FILENAME]: {
            content: this.exportFullJson(),
          },
        },
      });

      const writeFail = (status) => `写入私有 Gist 失败 (HTTP ${status})`;
      const writeResp = await gistRequest(
        gistId ? `https://api.github.com/gists/${encodeURIComponent(gistId)}` : 'https://api.github.com/gists',
        { method: gistId ? 'PATCH' : 'POST', headers, body: payloadBody },
        writeFail
      );
      if (!writeResp.ok) throw new Error(writeFail(writeResp.status));

      if ((this.gistCfg.token || '').trim() !== token) return null; // disconnected while the call was running
      const saved = writeResp.data;
      const now = Date.now();
      this.saveGistConfig({ gistId: saved.id || gistId, lastSyncAt: now });
      this.pendingCloudSync = false;
      this._stopRetry();
      this.cloudStatus = 'ok';
      this.cloudMessage = `云同步完成 (${new Date(now).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })})`;
      this._emit('cloud_synced');
      return { gistId: saved.id || gistId, htmlUrl: saved.html_url || '' };
    } catch (err) {
      if ((this.gistCfg.token || '').trim() !== token) return null;
      this.cloudStatus = 'error';
      this.cloudMessage = err.message || '云同步失败';
      if (err.retry && this.gistCfg.autoSync) {
        this.pendingCloudSync = true;
        const wait = this._scheduleRetry();
        this.cloudMessage += `。进度已存在本机，约 ${wait < 60 ? `${wait} 秒` : `${wait / 60} 分钟`}后自动重试`;
      }
      this._emit('cloud_status');
      if (!silent) throw err;
      return null;
    }
  }
}
