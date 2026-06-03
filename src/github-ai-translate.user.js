// ==UserScript==
// @name         GitHub AI 实时翻译 (双语对照)
// @name:en      GitHub AI Translator (Bilingual)
// @namespace    https://github.com/frozen-s-e-a/translate_script
// @version      1.0.0
// @description  实时翻译 GitHub 网页，双语对照展示。内置 OpenAI 兼容接口与 Anthropic Claude，专为技术文档/术语优化，支持自定义术语表。
// @description:en Real-time bilingual translation for GitHub, powered by AI (OpenAI-compatible & Anthropic). Optimized for technical docs with a custom glossary.
// @author       frozen-s-e-a
// @match        https://github.com/*
// @match        https://gist.github.com/*
// @icon         https://github.githubassets.com/favicons/favicon.png
// @grant        GM_xmlhttpRequest
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_deleteValue
// @grant        GM_registerMenuCommand
// @grant        GM_addStyle
// @connect      api.openai.com
// @connect      api.anthropic.com
// @connect      api.deepseek.com
// @connect      open.bigmodel.cn
// @connect      dashscope.aliyuncs.com
// @connect      localhost
// @connect      127.0.0.1
// @connect      *
// @run-at       document-idle
// @license      MIT
// ==/UserScript==

/* eslint-disable no-undef */
(function () {
  'use strict';

  // ===========================================================================
  // 0. 常量与默认配置
  // ===========================================================================
  const STORE_KEY = 'gh_ai_translate_config_v1';
  const CACHE_KEY = 'gh_ai_translate_cache_v1';
  const MARK_ATTR = 'data-ai-translated'; // 已处理标记
  const TRANSLATION_CLASS = 'ai-translation-block';

  const DEFAULT_CONFIG = {
    enabled: true,
    autoTranslate: true,     // 打开页面后自动翻译
    engine: 'openai',        // 'openai' | 'anthropic'
    targetLang: '中文',       // 目标语言（自然语言描述，AI 友好）

    openai: {
      endpoint: 'https://api.openai.com/v1/chat/completions',
      apiKey: '',
      model: 'gpt-4o-mini',
    },
    anthropic: {
      endpoint: 'https://api.anthropic.com/v1/messages',
      apiKey: '',
      model: 'claude-3-5-haiku-latest',
    },

    // 性能 / 成本控制
    batchSize: 12,           // 每次请求最多翻译多少段
    concurrency: 2,          // 并发请求数
    maxCharsPerBatch: 3000,  // 单批字符上限

    // 术语表：每行一条 "原文=译文"，留空则译文跟随原文（即保持不译）
    glossary:
      'pull request=Pull Request\n' +
      'commit=提交(commit)\n' +
      'repository=仓库\n' +
      'issue=Issue\n' +
      'merge=合并\n' +
      'fork=Fork',
  };

  let CONFIG = loadConfig();
  let CACHE = loadCache();

  // ===========================================================================
  // 1. 存储辅助
  // ===========================================================================
  function loadConfig() {
    try {
      const raw = GM_getValue(STORE_KEY, null);
      if (!raw) return deepClone(DEFAULT_CONFIG);
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      // 合并默认值，保证新增字段有默认
      return {
        ...deepClone(DEFAULT_CONFIG),
        ...parsed,
        openai: { ...DEFAULT_CONFIG.openai, ...(parsed.openai || {}) },
        anthropic: { ...DEFAULT_CONFIG.anthropic, ...(parsed.anthropic || {}) },
      };
    } catch (e) {
      console.warn('[AI翻译] 配置读取失败，使用默认值', e);
      return deepClone(DEFAULT_CONFIG);
    }
  }

  function saveConfig() {
    GM_setValue(STORE_KEY, JSON.stringify(CONFIG));
  }

  function loadCache() {
    try {
      const raw = GM_getValue(CACHE_KEY, null);
      return raw ? new Map(Object.entries(typeof raw === 'string' ? JSON.parse(raw) : raw)) : new Map();
    } catch (e) {
      return new Map();
    }
  }

  let cacheSaveTimer = null;
  function saveCacheDebounced() {
    clearTimeout(cacheSaveTimer);
    cacheSaveTimer = setTimeout(() => {
      try {
        // 限制缓存条数，避免无限膨胀
        const MAX = 5000;
        let entries = [...CACHE.entries()];
        if (entries.length > MAX) entries = entries.slice(entries.length - MAX);
        GM_setValue(CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
      } catch (e) {
        console.warn('[AI翻译] 缓存保存失败', e);
      }
    }, 1500);
  }

  function deepClone(o) {
    return JSON.parse(JSON.stringify(o));
  }

  // 简单稳定哈希，用于缓存 key
  function hashKey(text) {
    const sig = `${CONFIG.engine}|${currentModel()}|${CONFIG.targetLang}|${text}`;
    let h = 5381;
    for (let i = 0; i < sig.length; i++) h = ((h << 5) + h + sig.charCodeAt(i)) | 0;
    return 'h' + (h >>> 0).toString(36);
  }

  function currentModel() {
    return CONFIG.engine === 'anthropic' ? CONFIG.anthropic.model : CONFIG.openai.model;
  }

  // ===========================================================================
  // 2. 样式
  // ===========================================================================
  GM_addStyle(`
    .${TRANSLATION_CLASS} {
      display: block;
      margin-top: 2px;
      padding: 2px 0 2px 8px;
      border-left: 3px solid #2da44e;
      color: #1f6feb;
      font-size: 0.96em;
      line-height: 1.5;
      opacity: 0.96;
    }
    .${TRANSLATION_CLASS}.is-loading { color: #8c959f; font-style: italic; border-left-color:#d0d7de; }
    .${TRANSLATION_CLASS}.is-error  { color: #cf222e; border-left-color:#cf222e; }

    /* 悬浮按钮 */
    #ai-tr-fab {
      position: fixed; right: 18px; bottom: 18px; z-index: 99999;
      width: 46px; height: 46px; border-radius: 50%;
      background: #2da44e; color: #fff; border: none; cursor: pointer;
      box-shadow: 0 2px 8px rgba(0,0,0,.25); font-size: 18px;
      display: flex; align-items: center; justify-content: center;
      transition: transform .15s ease;
    }
    #ai-tr-fab:hover { transform: scale(1.08); }
    #ai-tr-fab.busy { background:#bf8700; animation: ai-tr-spin 1s linear infinite; }
    @keyframes ai-tr-spin { to { transform: rotate(360deg); } }

    /* 设置面板 */
    #ai-tr-modal-bg {
      position: fixed; inset: 0; background: rgba(0,0,0,.45); z-index: 100000;
      display: flex; align-items: center; justify-content: center;
    }
    #ai-tr-modal {
      background: var(--color-canvas-default, #fff); color: var(--color-fg-default, #1f2328);
      width: min(560px, 92vw); max-height: 88vh; overflow-y: auto;
      border-radius: 10px; padding: 20px 22px; box-shadow: 0 8px 40px rgba(0,0,0,.3);
      font-size: 14px;
    }
    #ai-tr-modal h2 { margin: 0 0 14px; font-size: 18px; }
    #ai-tr-modal label { display:block; margin: 12px 0 4px; font-weight: 600; }
    #ai-tr-modal input[type=text],
    #ai-tr-modal input[type=password],
    #ai-tr-modal select,
    #ai-tr-modal textarea {
      width: 100%; box-sizing: border-box; padding: 7px 9px;
      border: 1px solid var(--color-border-default,#d0d7de); border-radius: 6px;
      background: var(--color-canvas-subtle,#f6f8fa); color: inherit; font-size: 13px;
    }
    #ai-tr-modal textarea { resize: vertical; min-height: 72px; font-family: monospace; }
    #ai-tr-modal .row { display:flex; gap:12px; }
    #ai-tr-modal .row > div { flex:1; }
    #ai-tr-modal .checkbox { display:flex; align-items:center; gap:8px; }
    #ai-tr-modal .checkbox input { width:auto; }
    #ai-tr-modal .checkbox label { margin:0; }
    #ai-tr-modal .hint { font-weight:400; color:#6e7781; font-size:12px; margin-top:3px; }
    #ai-tr-actions { margin-top: 20px; display:flex; gap:10px; justify-content:flex-end; }
    #ai-tr-actions button { padding: 7px 16px; border-radius: 6px; cursor:pointer; border:1px solid #d0d7de; }
    #ai-tr-actions .primary { background:#2da44e; color:#fff; border-color:#2da44e; }
    .ai-tr-engine-box { display:none; }
    .ai-tr-engine-box.active { display:block; }
  `);

  // ===========================================================================
  // 3. 需要翻译的内容选择器（GitHub 主要正文区域）
  // ===========================================================================
  // 容器级选择器：在这些容器内部抓取段落级元素
  const CONTAINER_SELECTORS = [
    '.markdown-body',          // README / wiki / issue & PR 正文 & 评论
    '.comment-body',
    '.repository-content .f4', // 仓库简介下方描述
    'article',
  ];

  // 段落级目标标签（在容器内）
  const BLOCK_TAGS = new Set([
    'P', 'LI', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
    'TD', 'TH', 'BLOCKQUOTE', 'DD', 'DT', 'SUMMARY', 'FIGCAPTION',
  ]);

  // 这些祖先元素内的文本跳过（代码、公式等）
  const SKIP_ANCESTOR = (el) =>
    el.closest('pre, code, kbd, samp, .highlight, .blob-code, math, .ai-translation-block, [data-ai-translated]');

  // 独立选择器（直接翻译这些元素本身）
  const STANDALONE_SELECTORS = [
    '.js-issue-title',                 // Issue/PR 标题
    'bdi.js-issue-title',
    '.markdown-title',
    '[data-testid="issue-title"]',
  ];

  // ===========================================================================
  // 4. 文本采集
  // ===========================================================================
  function isTranslatable(text) {
    if (!text) return false;
    const t = text.trim();
    if (t.length < 2) return false;
    // 至少包含一个拉丁字母
    if (!/[A-Za-z]/.test(t)) return false;
    // 已经主要是 CJK 的就不翻
    const cjk = (t.match(/[一-鿿぀-ヿ가-힯]/g) || []).length;
    if (cjk / t.length > 0.3) return false;
    // 纯 URL / 纯标识符跳过
    if (/^https?:\/\/\S+$/.test(t)) return false;
    if (/^[\w./\-@#]+$/.test(t) && !/\s/.test(t)) return false;
    return true;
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
      // 跳过包含子块的容器（只翻最内层段落，避免重复）
      if ([...el.children].some((c) => BLOCK_TAGS.has(c.tagName) || c.querySelector?.([...BLOCK_TAGS].join(',')))) {
        // 含有子块，交给子块处理；但若直接文本占比高仍处理
        const directText = directTextOf(el);
        if (directText.trim().length < 4) return;
      }
      seen.add(el);
      blocks.push(el);
    };

    // 容器内段落
    root.querySelectorAll(CONTAINER_SELECTORS.join(',')).forEach((container) => {
      container.querySelectorAll([...BLOCK_TAGS].join(',')).forEach(pushEl);
    });
    // 独立元素
    root.querySelectorAll(STANDALONE_SELECTORS.join(',')).forEach(pushEl);

    return blocks;
  }

  function directTextOf(el) {
    let s = '';
    el.childNodes.forEach((n) => {
      if (n.nodeType === Node.TEXT_NODE) s += n.textContent;
    });
    return s;
  }

  // ===========================================================================
  // 5. 渲染译文（双语对照）
  // ===========================================================================
  function renderLoading(el) {
    el.setAttribute(MARK_ATTR, 'pending');
    const node = document.createElement('span');
    node.className = `${TRANSLATION_CLASS} is-loading`;
    node.textContent = '正在翻译…';
    node.dataset.aiFor = '1';
    el.appendChild(node);
    return node;
  }

  function renderResult(el, node, translation) {
    node.classList.remove('is-loading', 'is-error');
    node.textContent = translation;
    el.setAttribute(MARK_ATTR, 'done');
  }

  function renderError(el, node, msg) {
    node.classList.remove('is-loading');
    node.classList.add('is-error');
    node.textContent = '翻译失败：' + msg;
    el.removeAttribute(MARK_ATTR); // 允许重试
  }

  function clearAllTranslations() {
    document.querySelectorAll(`.${TRANSLATION_CLASS}`).forEach((n) => n.remove());
    document.querySelectorAll(`[${MARK_ATTR}]`).forEach((el) => el.removeAttribute(MARK_ATTR));
  }

  // ===========================================================================
  // 6. 翻译引擎
  // ===========================================================================
  function buildSystemPrompt() {
    const glossaryLines = (CONFIG.glossary || '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const glossaryText = glossaryLines.length
      ? '\n\n术语对照表（必须严格遵守，左侧原文统一译为右侧）：\n' + glossaryLines.join('\n')
      : '';

    return (
      `你是一名资深技术翻译，专门翻译 GitHub 上的开源项目文档、Issue、PR 与代码注释。` +
      `请将用户提供的文本翻译成${CONFIG.targetLang}。\n\n` +
      `要求：\n` +
      `1. 准确传达技术含义，语言自然流畅，符合中文技术社区的表达习惯。\n` +
      `2. 保留代码、命令、API 名称、函数名、变量名、文件路径、URL、占位符等原文不译。\n` +
      `3. 约定俗成的技术名词可保留英文或采用业界通用译法（如 commit、pull request、token），不要生硬直译。\n` +
      `4. 保持原文的标点与大小写风格，不要添加解释、注释或额外内容。\n` +
      `5. 输入是一个 JSON 字符串数组，请按相同顺序返回等长的 JSON 字符串数组，只返回该 JSON 数组，不要包裹在 markdown 代码块中。` +
      glossaryText
    );
  }

  function gmFetch(options) {
    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        method: options.method || 'POST',
        url: options.url,
        headers: options.headers,
        data: options.body,
        timeout: 60000,
        onload: (res) => resolve(res),
        onerror: () => reject(new Error('网络请求失败')),
        ontimeout: () => reject(new Error('请求超时')),
      });
    });
  }

  function extractJsonArray(content) {
    if (!content) throw new Error('空响应');
    let txt = content.trim();
    // 去掉可能的 ```json 包裹
    txt = txt.replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
    const start = txt.indexOf('[');
    const end = txt.lastIndexOf(']');
    if (start !== -1 && end !== -1) txt = txt.slice(start, end + 1);
    const arr = JSON.parse(txt);
    if (!Array.isArray(arr)) throw new Error('返回不是数组');
    return arr.map((x) => (x == null ? '' : String(x)));
  }

  async function translateViaOpenAI(texts) {
    const { endpoint, apiKey, model } = CONFIG.openai;
    if (!apiKey) throw new Error('未配置 OpenAI API Key');
    const body = JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        { role: 'system', content: buildSystemPrompt() },
        { role: 'user', content: JSON.stringify(texts) },
      ],
    });
    const res = await gmFetch({
      url: endpoint,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + apiKey },
      body,
    });
    if (res.status < 200 || res.status >= 300) {
      throw new Error(`HTTP ${res.status} ${shortBody(res.responseText)}`);
    }
    const data = JSON.parse(res.responseText);
    const content = data.choices?.[0]?.message?.content;
    return extractJsonArray(content);
  }

  async function translateViaAnthropic(texts) {
    const { endpoint, apiKey, model } = CONFIG.anthropic;
    if (!apiKey) throw new Error('未配置 Anthropic API Key');
    const body = JSON.stringify({
      model,
      max_tokens: 4096,
      temperature: 0.2,
      system: buildSystemPrompt(),
      messages: [{ role: 'user', content: JSON.stringify(texts) }],
    });
    const res = await gmFetch({
      url: endpoint,
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body,
    });
    if (res.status < 200 || res.status >= 300) {
      throw new Error(`HTTP ${res.status} ${shortBody(res.responseText)}`);
    }
    const data = JSON.parse(res.responseText);
    const content = (data.content || []).map((b) => b.text || '').join('');
    return extractJsonArray(content);
  }

  function shortBody(t) {
    if (!t) return '';
    try {
      const j = JSON.parse(t);
      return (j.error?.message || j.message || t).slice(0, 160);
    } catch {
      return t.slice(0, 160);
    }
  }

  async function translateBatchTexts(texts) {
    if (CONFIG.engine === 'anthropic') return translateViaAnthropic(texts);
    return translateViaOpenAI(texts);
  }

  // ===========================================================================
  // 7. 调度（分批 + 并发 + 缓存）
  // ===========================================================================
  let running = false;

  async function translatePage(forceAll = false) {
    if (!CONFIG.enabled) return;
    if (running) return;
    const apiKey = CONFIG.engine === 'anthropic' ? CONFIG.anthropic.apiKey : CONFIG.openai.apiKey;
    if (!apiKey) {
      toast('请先在设置中填写 API Key', true);
      openSettings();
      return;
    }

    if (forceAll) clearAllTranslations();

    const blocks = collectBlocks(document);
    if (!blocks.length) return;

    running = true;
    setFabBusy(true);

    // 为每个 block 建立任务，先查缓存
    const tasks = [];
    for (const el of blocks) {
      const text = el.innerText.trim();
      const key = hashKey(text);
      const node = renderLoading(el);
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

    // 并发执行
    let idx = 0;
    const worker = async () => {
      while (idx < batches.length) {
        const batch = batches[idx++];
        try {
          const out = await translateBatchTexts(batch.map((t) => t.text));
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

    const workers = Array.from({ length: Math.max(1, CONFIG.concurrency) }, worker);
    await Promise.all(workers);

    running = false;
    setFabBusy(false);
  }

  // ===========================================================================
  // 8. UI：悬浮按钮 + Toast
  // ===========================================================================
  function ensureFab() {
    if (document.getElementById('ai-tr-fab')) return;
    const fab = document.createElement('button');
    fab.id = 'ai-tr-fab';
    fab.title = '翻译本页（单击）/ 设置（右键）';
    fab.textContent = '译';
    fab.addEventListener('click', () => translatePage(false));
    fab.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      openSettings();
    });
    document.body.appendChild(fab);
  }

  function setFabBusy(b) {
    const fab = document.getElementById('ai-tr-fab');
    if (fab) fab.classList.toggle('busy', b);
  }

  function toast(msg, isError) {
    const t = document.createElement('div');
    t.textContent = msg;
    t.style.cssText = `position:fixed;left:50%;bottom:80px;transform:translateX(-50%);
      background:${isError ? '#cf222e' : '#1f2328'};color:#fff;padding:9px 16px;border-radius:6px;
      z-index:100001;font-size:13px;box-shadow:0 2px 10px rgba(0,0,0,.3)`;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2600);
  }

  // ===========================================================================
  // 9. 设置面板
  // ===========================================================================
  function openSettings() {
    if (document.getElementById('ai-tr-modal-bg')) return;
    const bg = document.createElement('div');
    bg.id = 'ai-tr-modal-bg';
    bg.innerHTML = `
      <div id="ai-tr-modal">
        <h2>🌐 GitHub AI 翻译设置</h2>

        <div class="checkbox"><input type="checkbox" id="tr-enabled"><label for="tr-enabled">启用翻译</label></div>
        <div class="checkbox"><input type="checkbox" id="tr-auto"><label for="tr-auto">打开页面自动翻译</label></div>

        <label>目标语言</label>
        <input type="text" id="tr-lang" placeholder="中文">

        <label>翻译引擎</label>
        <select id="tr-engine">
          <option value="openai">OpenAI 兼容接口（OpenAI / DeepSeek / Ollama / 智谱 等）</option>
          <option value="anthropic">Anthropic Claude</option>
        </select>

        <div class="ai-tr-engine-box" data-engine="openai">
          <label>API 地址 (Endpoint)</label>
          <input type="text" id="oa-endpoint" placeholder="https://api.openai.com/v1/chat/completions">
          <div class="hint">兼容任何 OpenAI 格式接口，例如 DeepSeek、智谱、本地 Ollama (http://localhost:11434/v1/chat/completions)。</div>
          <label>API Key</label>
          <input type="password" id="oa-key" placeholder="sk-...">
          <label>模型</label>
          <input type="text" id="oa-model" placeholder="gpt-4o-mini">
        </div>

        <div class="ai-tr-engine-box" data-engine="anthropic">
          <label>API 地址 (Endpoint)</label>
          <input type="text" id="an-endpoint" placeholder="https://api.anthropic.com/v1/messages">
          <label>API Key</label>
          <input type="password" id="an-key" placeholder="sk-ant-...">
          <label>模型</label>
          <input type="text" id="an-model" placeholder="claude-3-5-haiku-latest">
        </div>

        <label>术语表（每行 <code>原文=译文</code>，确保技术名词翻译一致）</label>
        <textarea id="tr-glossary" placeholder="pull request=Pull Request"></textarea>

        <div class="row">
          <div>
            <label>每批段落数</label>
            <input type="text" id="tr-batch" placeholder="12">
          </div>
          <div>
            <label>并发请求数</label>
            <input type="text" id="tr-conc" placeholder="2">
          </div>
        </div>

        <div id="ai-tr-actions">
          <button id="tr-clearcache">清空缓存</button>
          <button id="tr-cancel">取消</button>
          <button class="primary" id="tr-save">保存并翻译</button>
        </div>
      </div>`;
    document.body.appendChild(bg);

    // 填充当前值
    const $ = (id) => bg.querySelector('#' + id);
    $('tr-enabled').checked = CONFIG.enabled;
    $('tr-auto').checked = CONFIG.autoTranslate;
    $('tr-lang').value = CONFIG.targetLang;
    $('tr-engine').value = CONFIG.engine;
    $('oa-endpoint').value = CONFIG.openai.endpoint;
    $('oa-key').value = CONFIG.openai.apiKey;
    $('oa-model').value = CONFIG.openai.model;
    $('an-endpoint').value = CONFIG.anthropic.endpoint;
    $('an-key').value = CONFIG.anthropic.apiKey;
    $('an-model').value = CONFIG.anthropic.model;
    $('tr-glossary').value = CONFIG.glossary;
    $('tr-batch').value = CONFIG.batchSize;
    $('tr-conc').value = CONFIG.concurrency;

    const syncEngineBox = () => {
      const eng = $('tr-engine').value;
      bg.querySelectorAll('.ai-tr-engine-box').forEach((box) => {
        box.classList.toggle('active', box.dataset.engine === eng);
      });
    };
    syncEngineBox();
    $('tr-engine').addEventListener('change', syncEngineBox);

    const close = () => bg.remove();
    bg.addEventListener('click', (e) => {
      if (e.target === bg) close();
    });
    $('tr-cancel').addEventListener('click', close);

    $('tr-clearcache').addEventListener('click', () => {
      CACHE = new Map();
      GM_deleteValue(CACHE_KEY);
      toast('缓存已清空');
    });

    $('tr-save').addEventListener('click', () => {
      CONFIG.enabled = $('tr-enabled').checked;
      CONFIG.autoTranslate = $('tr-auto').checked;
      CONFIG.targetLang = $('tr-lang').value.trim() || '中文';
      CONFIG.engine = $('tr-engine').value;
      CONFIG.openai.endpoint = $('oa-endpoint').value.trim();
      CONFIG.openai.apiKey = $('oa-key').value.trim();
      CONFIG.openai.model = $('oa-model').value.trim();
      CONFIG.anthropic.endpoint = $('an-endpoint').value.trim();
      CONFIG.anthropic.apiKey = $('an-key').value.trim();
      CONFIG.anthropic.model = $('an-model').value.trim();
      CONFIG.glossary = $('tr-glossary').value;
      CONFIG.batchSize = parseInt($('tr-batch').value, 10) || DEFAULT_CONFIG.batchSize;
      CONFIG.concurrency = parseInt($('tr-conc').value, 10) || DEFAULT_CONFIG.concurrency;
      saveConfig();
      close();
      toast('设置已保存');
      translatePage(true);
    });
  }

  // ===========================================================================
  // 10. 菜单命令 & SPA 导航处理
  // ===========================================================================
  GM_registerMenuCommand('🌐 翻译本页', () => translatePage(true));
  GM_registerMenuCommand('⚙️ 翻译设置', openSettings);
  GM_registerMenuCommand('🗑️ 清除本页译文', clearAllTranslations);

  // GitHub 用 Turbo/pjax，监听导航事件
  let navTimer = null;
  function onNavigate() {
    clearTimeout(navTimer);
    navTimer = setTimeout(() => {
      ensureFab();
      if (CONFIG.autoTranslate) translatePage(false);
    }, 800);
  }
  document.addEventListener('turbo:load', onNavigate);
  document.addEventListener('pjax:end', onNavigate);
  window.addEventListener('popstate', onNavigate);

  // 监听后续动态加载（懒加载评论、展开 diff 等）
  let observerTimer = null;
  const observer = new MutationObserver(() => {
    if (!CONFIG.enabled || !CONFIG.autoTranslate || running) return;
    clearTimeout(observerTimer);
    observerTimer = setTimeout(() => translatePage(false), 1200);
  });

  // ===========================================================================
  // 11. 初始化
  // ===========================================================================
  function init() {
    ensureFab();
    observer.observe(document.body, { childList: true, subtree: true });
    if (CONFIG.autoTranslate) translatePage(false);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
