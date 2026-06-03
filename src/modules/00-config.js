// ===========================================================================
// config —— 常量、默认配置与读写
// 注：所有模块构建时会被拼接进同一个 IIFE 作用域，共享这里声明的变量/函数。
// ===========================================================================
const STORE_KEY = 'gh_ai_translate_config_v1';
const CACHE_KEY = 'gh_ai_translate_cache_v1';
const MARK_ATTR = 'data-ai-translated';
const TRANSLATION_CLASS = 'ai-translation-block';

const DEFAULT_CONFIG = {
  enabled: true,
  autoTranslate: true,
  selectionTranslate: true, // 划词翻译（选中文本弹出译按钮）
  hoverTranslate: false,    // 悬停翻译（鼠标停留在段落上显示译文气泡）
  engine: 'openai',         // 'openai' | 'anthropic'
  targetLang: '中文',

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

  batchSize: 12,
  concurrency: 2,
  maxCharsPerBatch: 3000,

  glossary:
    'pull request=Pull Request\n' +
    'commit=提交(commit)\n' +
    'repository=仓库\n' +
    'issue=Issue\n' +
    'merge=合并\n' +
    'fork=Fork',
};

function deepClone(o) {
  return JSON.parse(JSON.stringify(o));
}

function loadConfig() {
  try {
    const raw = GM_getValue(STORE_KEY, null);
    if (!raw) return deepClone(DEFAULT_CONFIG);
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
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

function currentModel() {
  return CONFIG.engine === 'anthropic' ? CONFIG.anthropic.model : CONFIG.openai.model;
}

function currentApiKey() {
  return CONFIG.engine === 'anthropic' ? CONFIG.anthropic.apiKey : CONFIG.openai.apiKey;
}

// 稳定哈希，作为缓存 key（含引擎/模型/目标语言，避免串味）
function hashKey(text) {
  const sig = `${CONFIG.engine}|${currentModel()}|${CONFIG.targetLang}|${text}`;
  let h = 5381;
  for (let i = 0; i < sig.length; i++) h = ((h << 5) + h + sig.charCodeAt(i)) | 0;
  return 'h' + (h >>> 0).toString(36);
}

let CONFIG = loadConfig();
