const KEY = 'lane-survivor:v1';
const defaults = (calm) => ({ best: 0, bestWave: 0, settings: { sound: true, music: true, shake: !calm, numbers: true } });

// Private browsing can make localStorage throw, so every access is guarded.
// `calm` is the system's reduced-motion setting; a saved choice still wins.
export function loadSave(store = safeStore(), calm = false) {
  const base = defaults(calm);
  try {
    const raw = JSON.parse(store?.getItem(KEY) ?? '{}') ?? {};
    const num = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
    return {
      best: num(raw.best), bestWave: num(raw.bestWave),
      settings: Object.fromEntries(Object.entries(base.settings).map(([k, d]) => [k, typeof raw.settings?.[k] === 'boolean' ? raw.settings[k] : d])),
    };
  } catch {
    return base;
  }
}

export function writeSave(save, store = safeStore()) {
  try {
    store?.setItem(KEY, JSON.stringify(save));
  } catch { /* the run still counts for this session */ }
}

// Safe to call again for the same run, as happens after a revive.
export function recordRun(save, { score, wave }) {
  save.best = Math.max(save.best, score);
  save.bestWave = Math.max(save.bestWave, wave);
}

// The game used to live at lane-survivor.web.app. That address now sends players
// here with their save in the link, since a browser keeps saves per address.
export function adoptOldSave(hash, store = safeStore()) {
  const raw = new URLSearchParams(hash.slice(1)).get('save');
  if (!raw) return false;
  const old = loadSave({ getItem: () => raw });
  let save = old;
  try { if (store?.getItem(KEY)) save = loadSave(store); } catch { /* nothing saved here */ }
  recordRun(save, { score: old.best, wave: old.bestWave });
  writeSave(save, store);
  return true;
}

function safeStore() {
  try { return globalThis.localStorage; } catch { return null; }
}
