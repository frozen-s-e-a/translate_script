// ===========================================================================
// ui —— 悬浮按钮、Toast、设置面板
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

function openSettings() {
  if (document.getElementById('ai-tr-modal-bg')) return;
  const bg = document.createElement('div');
  bg.id = 'ai-tr-modal-bg';
  bg.innerHTML = `
    <div id="ai-tr-modal">
      <h2>🌐 GitHub AI 翻译设置</h2>

      <div class="checkbox"><input type="checkbox" id="tr-enabled"><label for="tr-enabled">启用翻译</label></div>
      <div class="checkbox"><input type="checkbox" id="tr-auto"><label for="tr-auto">打开页面自动翻译</label></div>
      <div class="checkbox"><input type="checkbox" id="tr-sel"><label for="tr-sel">划词翻译（选中文本后弹出翻译按钮）</label></div>
      <div class="checkbox"><input type="checkbox" id="tr-hover"><label for="tr-hover">悬停翻译（鼠标停在段落上显示译文气泡）</label></div>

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
        <div class="hint">兼容任何 OpenAI 格式接口。DeepSeek: https://api.deepseek.com/chat/completions ；本地 Ollama: http://localhost:11434/v1/chat/completions 。</div>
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

  const $ = (id) => bg.querySelector('#' + id);
  $('tr-enabled').checked = CONFIG.enabled;
  $('tr-auto').checked = CONFIG.autoTranslate;
  $('tr-sel').checked = CONFIG.selectionTranslate;
  $('tr-hover').checked = CONFIG.hoverTranslate;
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
    CONFIG.selectionTranslate = $('tr-sel').checked;
    CONFIG.hoverTranslate = $('tr-hover').checked;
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
