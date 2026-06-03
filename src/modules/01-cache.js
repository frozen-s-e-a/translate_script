// ===========================================================================
// cache —— 翻译结果本地缓存（去重、降本）
// ===========================================================================
function loadCache() {
  try {
    const raw = GM_getValue(CACHE_KEY, null);
    return raw
      ? new Map(Object.entries(typeof raw === 'string' ? JSON.parse(raw) : raw))
      : new Map();
  } catch (e) {
    return new Map();
  }
}

let cacheSaveTimer = null;
function saveCacheDebounced() {
  clearTimeout(cacheSaveTimer);
  cacheSaveTimer = setTimeout(() => {
    try {
      const MAX = 5000;
      let entries = [...CACHE.entries()];
      if (entries.length > MAX) entries = entries.slice(entries.length - MAX);
      GM_setValue(CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
    } catch (e) {
      console.warn('[AI翻译] 缓存保存失败', e);
    }
  }, 1500);
}

let CACHE = loadCache();
