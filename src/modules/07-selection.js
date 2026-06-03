// ===========================================================================
// selection —— 划词翻译 + 悬停翻译
// ===========================================================================
let selBtn = null;   // 选中文本后出现的迷你按钮
let selTip = null;   // 划词译文气泡
let hoverTip = null; // 悬停译文气泡
let hoverTimer = null;
let lastHoverEl = null;

function removeEl(el) {
  if (el && el.parentNode) el.parentNode.removeChild(el);
}
function hideSelBtn() {
  removeEl(selBtn);
  selBtn = null;
}
function hideSelTip() {
  removeEl(selTip);
  selTip = null;
}
function hideHoverTip() {
  removeEl(hoverTip);
  hoverTip = null;
  lastHoverEl = null;
}

// 在指定坐标放置一个气泡，返回元素
function makeTip(x, y, cls) {
  const tip = document.createElement('div');
  tip.className = 'ai-tr-tip ' + (cls || '');
  tip.style.left = x + 'px';
  tip.style.top = y + 'px';
  document.body.appendChild(tip);
  return tip;
}

async function translateOne(text) {
  const key = hashKey(text);
  if (CACHE.has(key)) return CACHE.get(key);
  const out = await translateTexts([text]);
  const tr = out[0] != null ? out[0] : '';
  CACHE.set(key, tr);
  saveCacheDebounced();
  return tr;
}

// --- 划词翻译 ---
function onMouseUp(e) {
  if (!CONFIG.selectionTranslate) return;
  if (selBtn && selBtn.contains(e.target)) return;
  setTimeout(() => {
    const sel = window.getSelection();
    const text = sel ? sel.toString().trim() : '';
    hideSelBtn();
    if (!text || text.length < 2 || !/[A-Za-z]/.test(text)) return;
    if (text.length > 1200) return; // 过长不弹

    selBtn = document.createElement('button');
    selBtn.id = 'ai-tr-sel-btn';
    selBtn.textContent = '译';
    selBtn.title = '翻译选中文本';
    selBtn.style.left = e.pageX + 6 + 'px';
    selBtn.style.top = e.pageY + 6 + 'px';
    selBtn.addEventListener('click', async (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const rect = (() => {
        try {
          return sel.getRangeAt(0).getBoundingClientRect();
        } catch {
          return { left: e.clientX, bottom: e.clientY };
        }
      })();
      const x = window.scrollX + rect.left;
      const y = window.scrollY + rect.bottom + 6;
      hideSelBtn();
      hideSelTip();
      selTip = makeTip(x, y, 'is-loading');
      selTip.textContent = '正在翻译…';
      try {
        const tr = await translateOne(text);
        selTip.className = 'ai-tr-tip';
        selTip.textContent = tr;
      } catch (err) {
        selTip.className = 'ai-tr-tip is-error';
        selTip.textContent = '翻译失败：' + (err.message || err);
      }
    });
    document.body.appendChild(selBtn);
  }, 10);
}

// --- 悬停翻译 ---
function onHoverMove(e) {
  if (!CONFIG.hoverTranslate) return;
  const el = e.target.closest ? e.target.closest(BLOCK_SELECTOR) : null;
  if (!el || el === lastHoverEl) return;
  if (SKIP_ANCESTOR(el)) return;
  clearTimeout(hoverTimer);
  hoverTimer = setTimeout(async () => {
    const text = el.innerText ? el.innerText.trim() : '';
    if (!isTranslatable(text) || text.length > 1200) return;
    lastHoverEl = el;
    const rect = el.getBoundingClientRect();
    hideHoverTip();
    hoverTip = makeTip(window.scrollX + rect.left, window.scrollY + rect.bottom + 4, 'is-loading');
    hoverTip.textContent = '正在翻译…';
    try {
      const tr = await translateOne(text);
      if (!hoverTip) return;
      hoverTip.className = 'ai-tr-tip';
      hoverTip.textContent = tr;
    } catch (err) {
      if (!hoverTip) return;
      hoverTip.className = 'ai-tr-tip is-error';
      hoverTip.textContent = '翻译失败：' + (err.message || err);
    }
  }, 550);
}

function initSelection() {
  document.addEventListener('mouseup', onMouseUp);
  document.addEventListener('mousedown', (e) => {
    if (selBtn && !selBtn.contains(e.target)) hideSelBtn();
    if (selTip && !selTip.contains(e.target)) hideSelTip();
  });
  document.addEventListener('mousemove', onHoverMove);
  document.addEventListener(
    'mouseout',
    (e) => {
      if (hoverTip && lastHoverEl && !lastHoverEl.contains(e.relatedTarget)) {
        clearTimeout(hoverTimer);
        hideHoverTip();
      }
    },
    true
  );
  window.addEventListener('scroll', () => {
    hideSelBtn();
    hideSelTip();
    hideHoverTip();
  }, true);
}
