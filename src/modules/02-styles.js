// ===========================================================================
// styles —— 注入样式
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
  .${TRANSLATION_CLASS} .ai-tr-retry {
    cursor: pointer; margin-left: 8px; font-size: 0.85em; opacity: 0; user-select:none;
    transition: opacity .15s ease; color:#6e7781;
  }
  .${TRANSLATION_CLASS}:hover .ai-tr-retry { opacity: 0.8; }
  .${TRANSLATION_CLASS} .ai-tr-retry:hover { opacity: 1; color:#2da44e; }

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

  /* 划词翻译：迷你按钮 + 气泡 */
  #ai-tr-sel-btn {
    position: absolute; z-index: 100002; width: 26px; height: 26px; border-radius: 50%;
    background:#2da44e; color:#fff; border:none; cursor:pointer; font-size:13px;
    box-shadow:0 2px 8px rgba(0,0,0,.3); display:flex; align-items:center; justify-content:center;
  }
  .ai-tr-tip {
    position: absolute; z-index: 100002; max-width: 360px;
    background:#1f2328; color:#fff; padding:8px 11px; border-radius:8px; font-size:13px;
    line-height:1.5; box-shadow:0 4px 16px rgba(0,0,0,.35); white-space:pre-wrap;
  }
  .ai-tr-tip.is-loading { color:#c9d1d9; font-style:italic; }
  .ai-tr-tip.is-error { background:#cf222e; }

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
  #ai-tr-modal .checkbox { display:flex; align-items:center; gap:8px; margin-top:8px; }
  #ai-tr-modal .checkbox input { width:auto; }
  #ai-tr-modal .checkbox label { margin:0; }
  #ai-tr-modal .hint { font-weight:400; color:#6e7781; font-size:12px; margin-top:3px; }
  #ai-tr-actions { margin-top: 20px; display:flex; gap:10px; justify-content:flex-end; }
  #ai-tr-actions button { padding: 7px 16px; border-radius: 6px; cursor:pointer; border:1px solid #d0d7de; }
  #ai-tr-actions .primary { background:#2da44e; color:#fff; border-color:#2da44e; }
  .ai-tr-engine-box { display:none; }
  .ai-tr-engine-box.active { display:block; }
`);
