# GitHub AI 实时翻译（双语对照）

一个用 AI 实时翻译 GitHub 网页的油猴脚本。**双语对照**展示（原文下方插入译文），内置 **OpenAI 兼容接口** 与 **Anthropic Claude** 两套引擎，可在设置里随时切换。

专门针对技术文档优化：传统翻译（谷歌 / 微软 / 有道）在英文技术文档里经常把术语、API 名、变量名乱译，本脚本通过 **专用技术翻译提示词 + 可自定义术语表**，让 AI 保持技术名词准确、代码标识符不被翻译。

## 截图效果

原文段落下方会插入一条带绿色竖线的中文译文，原文保留不变。Issue / PR 标题、README、Wiki、评论等正文区域都会被翻译；代码块、命令、行内 `code` 自动跳过。

## 功能特性

- ✅ **双语对照**：保留原文，下方追加译文，技术文档对照阅读最实用
- ✅ **AI 引擎可切换**：OpenAI 兼容接口（OpenAI / DeepSeek / 智谱 / 本地 Ollama / 各类中转）+ Anthropic Claude
- ✅ **术语表**：`原文=译文` 逐行配置，保证全篇术语翻译一致
- ✅ **技术翻译提示词**：自动保留代码、API、函数名、路径、URL、占位符不译
- ✅ **划词翻译**：选中任意文本，弹出「译」按钮，点一下在气泡里看译文
- ✅ **悬停翻译**：鼠标停在段落上即显示译文气泡（可在设置中开启）
- ✅ **单段重试**：鼠标移到任一条译文上会出现 `↻`，点它忽略缓存重翻这一段
- ✅ **批量 + 并发 + 缓存**：多段合并成一次请求，结果本地缓存，省 token、省请求、翻过的不再重复翻
- ✅ **SPA 适配**：GitHub 用 Turbo/pjax 切页，脚本监听导航与动态加载，自动重新翻译
- ✅ **智能跳过**：代码块、纯标识符、纯 URL、已是中文的内容不翻译

## 安装

1. 浏览器安装用户脚本管理器：[Tampermonkey](https://www.tampermonkey.net/)（推荐）或 Violentmonkey。
2. 安装脚本：打开构建产物 [`dist/github-ai-translate.user.js`](dist/github-ai-translate.user.js)，点击 GitHub 页面右上角的 **Raw** 按钮，Tampermonkey 会自动弹出安装窗口；或新建脚本把文件内容整体粘贴进去。
3. 安装后访问任意 GitHub 页面，右下角会出现绿色 **「译」** 悬浮按钮。

> `dist/` 是由 `src/modules/` 构建出来的单文件产物，安装请用 `dist/` 这个文件；改源码请改 `src/modules/`（见下文「开发与构建」）。

## 使用

| 操作 | 说明 |
|------|------|
| **左键点击悬浮按钮** | 翻译当前页面 |
| **右键点击悬浮按钮** | 打开设置面板 |
| **选中文本 → 点「译」** | 划词翻译，气泡显示译文 |
| **鼠标移到译文上 → 点 `↻`** | 重新翻译这一段（忽略缓存） |
| Tampermonkey 菜单 → 🌐 翻译本页 | 强制重新翻译 |
| Tampermonkey 菜单 → ⚙️ 翻译设置 | 打开设置 |
| Tampermonkey 菜单 → 🗑️ 清除本页译文 | 移除译文 |

### 首次配置

右键悬浮按钮打开设置：

1. **翻译引擎**：选 OpenAI 兼容接口或 Anthropic Claude。
2. 填入对应的 **API 地址、API Key、模型**。
3. （可选）编辑 **术语表**，每行一条 `原文=译文`。
4. **保存并翻译**。

#### OpenAI 兼容接口示例

| 服务 | Endpoint | 模型示例 |
|------|----------|----------|
| OpenAI | `https://api.openai.com/v1/chat/completions` | `gpt-4o-mini` |
| DeepSeek | `https://api.deepseek.com/chat/completions` | `deepseek-chat` |
| 智谱 GLM | `https://open.bigmodel.cn/api/paas/v4/chat/completions` | `glm-4-flash` |
| 本地 Ollama | `http://localhost:11434/v1/chat/completions` | `qwen2.5` |

> 本地 Ollama 等 `http://` 接口，首次请求 Tampermonkey 会询问是否允许跨域连接，选「总是允许」即可。

#### Anthropic Claude 示例

- Endpoint：`https://api.anthropic.com/v1/messages`
- 模型：`claude-3-5-haiku-latest`（便宜快）或 `claude-3-5-sonnet-latest`（质量更高）

> 脚本通过 `anthropic-dangerous-direct-browser-access` 头在浏览器直连 Anthropic。API Key 仅保存在你本地的 Tampermonkey 存储中，不会上传到任何第三方。

## 术语表说明

术语表解决「同一个技术名词全篇译法不统一 / 被乱译」的问题。每行格式：

```
pull request=Pull Request
repository=仓库
commit=提交(commit)
```

左侧出现的原文会被强制统一翻译成右侧内容。把你常读项目里的专有名词加进去，效果立竿见影。

## 工作原理

1. 在 GitHub 正文容器（`.markdown-body`、`.comment-body`、Issue/PR 标题等）内抓取段落级元素。
2. 过滤掉代码块、纯标识符、纯 URL、已是中文的内容。
3. 多段文本打包成 JSON 数组，配合「技术翻译系统提示词 + 术语表」一次请求翻译。
4. 译文按原顺序插回每段下方，并写入本地缓存。

## 隐私

- API Key 与翻译缓存只存储在浏览器本地（Tampermonkey 的 `GM_setValue`）。
- 翻译请求直接从你的浏览器发往你配置的 API 服务商，脚本作者无法接触你的数据。

## 配置项参考

| 配置 | 默认值 | 说明 |
|------|--------|------|
| 每批段落数 | 12 | 单次请求合并的段落数量，越大越省请求 |
| 并发请求数 | 2 | 同时发起的请求数，受 API 速率限制约束 |
| 单批字符上限 | 3000 | 超过则自动拆批 |
| 划词翻译 | 开 | 选中文本弹出翻译按钮 |
| 悬停翻译 | 关 | 鼠标停在段落上显示译文气泡（会按需调用 API，注意成本） |

## 开发与构建

源码按职责拆分为多个模块，构建时零依赖拼接成单个用户脚本。

```
src/
├── meta.txt              # 油猴元数据头（@match / @grant / @connect …）
└── modules/
    ├── 00-config.js      # 常量、默认配置、读写、缓存 key 计算
    ├── 01-cache.js       # 翻译结果本地缓存
    ├── 02-styles.js      # 注入样式
    ├── 03-dom.js         # 内容采集 + 双语对照渲染 + 重试按钮
    ├── 04-engines.js     # OpenAI / Anthropic 翻译引擎
    ├── 05-scheduler.js   # 整页调度（分批/并发/缓存）+ 单段重试
    ├── 06-ui.js          # 悬浮按钮 / Toast / 设置面板
    ├── 07-selection.js   # 划词翻译 + 悬停翻译
    └── 08-main.js        # 菜单命令 / SPA 导航 / 初始化
build.js                  # 零依赖构建脚本（按文件名顺序拼接进一个 IIFE）
dist/
└── github-ai-translate.user.js   # 构建产物（安装用这个）
```

构建（无需 `npm install`，只要本机有 Node）：

```bash
npm run build      # 或：node build.js
```

构建脚本会把模块拼接进同一个 IIFE 作用域，输出到 `dist/`，并自动用 `node --check` 校验产物语法。修改 `src/modules/` 后重新构建即可。

### 测试

```bash
npm test           # 运行零依赖单元测试（test/run.js）
```

- 自动化测试覆盖纯逻辑：文本筛选 `isTranslatable`、缓存键 `hashKey`、模型返回的 JSON 容错解析 `extractJsonArray`、技术翻译提示词与术语表注入 `buildSystemPrompt`。
- 依赖浏览器/网络的交互（双语渲染、划词、悬停、重试、SPA、真实接口调用）见手动测试清单 [`test/MANUAL-QA.md`](test/MANUAL-QA.md)，合并前建议逐项走一遍。

## 许可证

MIT
