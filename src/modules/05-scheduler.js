// ===========================================================================
// scheduler —— 整页调度（分批 / 并发 / 缓存）与单段重试
// ===========================================================================
let running = false;

async function translatePage(forceAll = false) {
  if (!CONFIG.enabled) return;
  if (running) return;
  if (!currentApiKey()) {
    toast('请先在设置中填写 API Key', true);
    openSettings();
    return;
  }

  if (forceAll) clearAllTranslations();

  const blocks = collectBlocks(document);
  if (!blocks.length) return;

  running = true;
  setFabBusy(true);

  const tasks = [];
  for (const el of blocks) {
    const text = el.innerText.trim();
    const key = hashKey(text);
    const node = renderLoading(el, text);
    if (CACHE.has(key)) {
      renderResult(el, node, CACHE.get(key));
    } else {
      tasks.push({ el, node, text, key });
    }
  }

  // 分批
  const batches = [];
  let cur = [];
  let curChars = 0;
  for (const t of tasks) {
    if (
      cur.length >= CONFIG.batchSize ||
      (curChars + t.text.length > CONFIG.maxCharsPerBatch && cur.length)
    ) {
      batches.push(cur);
      cur = [];
      curChars = 0;
    }
    cur.push(t);
    curChars += t.text.length;
  }
  if (cur.length) batches.push(cur);

  // 并发
  let idx = 0;
  const worker = async () => {
    while (idx < batches.length) {
      const batch = batches[idx++];
      try {
        const out = await translateTexts(batch.map((t) => t.text));
        batch.forEach((t, i) => {
          const tr = out[i] != null ? out[i] : '(无译文)';
          CACHE.set(t.key, tr);
          renderResult(t.el, t.node, tr);
        });
        saveCacheDebounced();
      } catch (e) {
        console.warn('[AI翻译] 批次失败', e);
        batch.forEach((t) => renderError(t.el, t.node, e.message || String(e)));
      }
    }
  };

  await Promise.all(Array.from({ length: Math.max(1, CONFIG.concurrency) }, worker));

  running = false;
  setFabBusy(false);
}

// 单段重试：忽略缓存，重新翻译某一段
async function retranslateBlock(el, node) {
  const text = node.dataset.src;
  if (!text) return;
  if (!currentApiKey()) {
    toast('请先在设置中填写 API Key', true);
    return;
  }
  CACHE.delete(hashKey(text));
  node.className = `${TRANSLATION_CLASS} is-loading`;
  node.textContent = '正在翻译…';
  try {
    const out = await translateTexts([text]);
    const tr = out[0] != null ? out[0] : '(无译文)';
    CACHE.set(hashKey(text), tr);
    saveCacheDebounced();
    renderResult(el, node, tr);
  } catch (e) {
    renderError(el, node, e.message || String(e));
  }
}
