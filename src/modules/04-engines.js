// ===========================================================================
// engines —— AI 翻译引擎（OpenAI 兼容 / Anthropic Claude）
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
  txt = txt.replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
  const start = txt.indexOf('[');
  const end = txt.lastIndexOf(']');
  if (start !== -1 && end !== -1) txt = txt.slice(start, end + 1);
  const arr = JSON.parse(txt);
  if (!Array.isArray(arr)) throw new Error('返回不是数组');
  return arr.map((x) => (x == null ? '' : String(x)));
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

// 统一入口：返回与输入等长的译文数组
async function translateTexts(texts) {
  if (CONFIG.engine === 'anthropic') return translateViaAnthropic(texts);
  return translateViaOpenAI(texts);
}
