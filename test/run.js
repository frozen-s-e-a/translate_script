#!/usr/bin/env node
/**
 * 零依赖单元测试。
 *
 * 用户脚本本身没有导出（整体被包进一个 IIFE），所以测试的做法是：
 * 把需要的模块源码（src/modules/*.js）在一个隔离的函数作用域里求值，
 * 末尾 `return` 出待测函数。这样既能直接测内部逻辑，又不必给用户脚本
 * 添加任何测试专用代码。
 *
 * 仅覆盖与浏览器无关的纯逻辑；DOM / 网络 / 交互相关的部分见 test/MANUAL-QA.md。
 *
 * 用法：node test/run.js   （或 npm test）
 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const MOD = path.join(__dirname, '..', 'src', 'modules');
const read = (f) => fs.readFileSync(path.join(MOD, f), 'utf8');

// 在隔离作用域里加载若干模块，返回指定的函数/变量
function load(files, returns, stubs = {}) {
  const names = Object.keys(stubs);
  const vals = Object.values(stubs);
  const body = files.map(read).join('\n\n') + `\n\nreturn { ${returns.join(', ')} };`;
  // eslint-disable-next-line no-new-func
  return new Function(...names, body)(...vals);
}

let pass = 0;
let fail = 0;
function test(name, fn) {
  try {
    fn();
    pass++;
    console.log('  \x1b[32m✓\x1b[0m ' + name);
  } catch (e) {
    fail++;
    console.log('  \x1b[31m✗ ' + name + '\x1b[0m\n      ' + e.message);
  }
}
function group(title, fn) {
  console.log('\n' + title);
  fn();
}

const GM_STUB = { GM_getValue: () => null, GM_setValue: () => {} };

// ---------------------------------------------------------------------------
group('isTranslatable —— 判断哪些文本需要翻译', () => {
  const { isTranslatable } = load(['03-dom.js'], ['isTranslatable']);
  test('正常英文句子 → 翻译', () => assert.strictEqual(isTranslatable('Hello world, this is a doc.'), true));
  test('空字符串 → 跳过', () => assert.strictEqual(isTranslatable(''), false));
  test('纯空白 → 跳过', () => assert.strictEqual(isTranslatable('   '), false));
  test('单个标识符（无空格）→ 跳过', () => assert.strictEqual(isTranslatable('build.js'), false));
  test('纯 URL → 跳过', () => assert.strictEqual(isTranslatable('https://example.com/path'), false));
  test('无拉丁字母（纯中文）→ 跳过', () => assert.strictEqual(isTranslatable('安装并运行这个脚本'), false));
  test('已大部分是中文 → 跳过', () => assert.strictEqual(isTranslatable('这是 React 框架的中文说明文档'), false));
  test('含技术名词的英文句 → 翻译', () => assert.strictEqual(isTranslatable('Run the test suite before merging'), true));
});

// ---------------------------------------------------------------------------
group('hashKey / currentModel —— 缓存键与当前模型', () => {
  const { hashKey, currentModel } = load(['00-config.js'], ['hashKey', 'currentModel'], GM_STUB);
  test('同文本 → 同 key（稳定）', () => assert.strictEqual(hashKey('abc'), hashKey('abc')));
  test('不同文本 → 不同 key', () => assert.notStrictEqual(hashKey('abc'), hashKey('abd')));
  test('key 以 h 开头', () => assert.ok(/^h/.test(hashKey('x'))));
  test('默认引擎 openai → 默认模型 gpt-4o-mini', () => assert.strictEqual(currentModel(), 'gpt-4o-mini'));
});

// ---------------------------------------------------------------------------
group('extractJsonArray —— 容错解析模型返回的 JSON 数组', () => {
  const { extractJsonArray } = load(['00-config.js', '04-engines.js'], ['extractJsonArray'], GM_STUB);
  test('纯 JSON 数组', () => assert.deepStrictEqual(extractJsonArray('["a","b"]'), ['a', 'b']));
  test('被 ```json 包裹', () => assert.deepStrictEqual(extractJsonArray('```json\n["x","y"]\n```'), ['x', 'y']));
  test('前后有多余说明文字', () => assert.deepStrictEqual(extractJsonArray('结果如下：["p","q"] 完毕'), ['p', 'q']));
  test('数字被强制转成字符串', () => assert.deepStrictEqual(extractJsonArray('[1,2]'), ['1', '2']));
  test('空响应 → 抛错', () => assert.throws(() => extractJsonArray('')));
});

// ---------------------------------------------------------------------------
group('buildSystemPrompt —— 技术翻译提示词与术语表注入', () => {
  const { buildSystemPrompt } = load(['00-config.js', '04-engines.js'], ['buildSystemPrompt'], GM_STUB);
  const p = buildSystemPrompt();
  test('包含目标语言（中文）', () => assert.ok(p.includes('中文')));
  test('要求返回等长 JSON 数组', () => assert.ok(p.includes('等长的 JSON 字符串数组')));
  test('注入了术语对照表', () => assert.ok(p.includes('术语对照表')));
  test('包含默认术语条目', () => assert.ok(p.includes('pull request=Pull Request')));
});

// ---------------------------------------------------------------------------
console.log(`\n${fail === 0 ? '\x1b[32m全部通过\x1b[0m' : '\x1b[31m有失败\x1b[0m'}：${pass} passed, ${fail} failed\n`);
process.exit(fail === 0 ? 0 : 1);
