// ===========================================================================
// dom —— 内容采集与双语对照渲染
// ===========================================================================
const CONTAINER_SELECTORS = [
  '.markdown-body',
  '.comment-body',
  '.repository-content .f4',
  'article',
];

const BLOCK_TAGS = new Set([
  'P', 'LI', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
  'TD', 'TH', 'BLOCKQUOTE', 'DD', 'DT', 'SUMMARY', 'FIGCAPTION',
]);
const BLOCK_SELECTOR = [...BLOCK_TAGS].join(',');

const STANDALONE_SELECTORS = [
  '.js-issue-title',
  'bdi.js-issue-title',
  '.markdown-title',
  '[data-testid="issue-title"]',
];

const SKIP_ANCESTOR = (el) =>
  el.closest('pre, code, kbd, samp, .highlight, .blob-code, math, .ai-translation-block, [data-ai-translated]');

function isTranslatable(text) {
  if (!text) return false;
  const t = text.trim();
  if (t.length < 2) return false;
  if (!/[A-Za-z]/.test(t)) return false;
  const cjk = (t.match(/[一-鿿぀-ヿ가-힯]/g) || []).length;
  if (cjk / t.length > 0.3) return false;
  if (/^https?:\/\/\S+$/.test(t)) return false;
  if (/^[\w./\-@#]+$/.test(t) && !/\s/.test(t)) return false;
  return true;
}

function directTextOf(el) {
  let s = '';
  el.childNodes.forEach((n) => {
    if (n.nodeType === Node.TEXT_NODE) s += n.textContent;
  });
  return s;
}

function collectBlocks(root) {
  const blocks = [];
  const seen = new Set();

  const pushEl = (el) => {
    if (!el || seen.has(el)) return;
    if (el.hasAttribute(MARK_ATTR)) return;
    if (SKIP_ANCESTOR(el)) return;
    const text = el.innerText;
    if (!isTranslatable(text)) return;
    if ([...el.children].some((c) => BLOCK_TAGS.has(c.tagName) || c.querySelector?.(BLOCK_SELECTOR))) {
      const directText = directTextOf(el);
      if (directText.trim().length < 4) return;
    }
    seen.add(el);
    blocks.push(el);
  };

  root.querySelectorAll(CONTAINER_SELECTORS.join(',')).forEach((container) => {
    container.querySelectorAll(BLOCK_SELECTOR).forEach(pushEl);
  });
  root.querySelectorAll(STANDALONE_SELECTORS.join(',')).forEach(pushEl);

  return blocks;
}

// --- 渲染 ---
function renderLoading(el, srcText) {
  el.setAttribute(MARK_ATTR, 'pending');
  const node = document.createElement('span');
  node.className = `${TRANSLATION_CLASS} is-loading`;
  node.textContent = '正在翻译…';
  node.dataset.src = srcText; // 保存原文，供「重试」使用
  el.appendChild(node);
  return node;
}

function buildRetryBtn(el, node) {
  const btn = document.createElement('span');
  btn.className = 'ai-tr-retry';
  btn.textContent = '↻';
  btn.title = '重新翻译这一段';
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    retranslateBlock(el, node);
  });
  return btn;
}

function renderResult(el, node, translation) {
  node.className = TRANSLATION_CLASS;
  node.textContent = '';
  const txt = document.createElement('span');
  txt.className = 'ai-tr-text';
  txt.textContent = translation;
  node.append(txt, buildRetryBtn(el, node));
  el.setAttribute(MARK_ATTR, 'done');
}

function renderError(el, node, msg) {
  node.className = `${TRANSLATION_CLASS} is-error`;
  node.textContent = '';
  const txt = document.createElement('span');
  txt.className = 'ai-tr-text';
  txt.textContent = '翻译失败：' + msg;
  node.append(txt, buildRetryBtn(el, node));
  el.removeAttribute(MARK_ATTR); // 允许整页重翻时重试
}

function clearAllTranslations() {
  document.querySelectorAll(`.${TRANSLATION_CLASS}`).forEach((n) => n.remove());
  document.querySelectorAll(`[${MARK_ATTR}]`).forEach((el) => el.removeAttribute(MARK_ATTR));
}
