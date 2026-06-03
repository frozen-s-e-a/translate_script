// ===========================================================================
// main —— 菜单命令、SPA 导航、动态加载监听与初始化
// ===========================================================================
GM_registerMenuCommand('🌐 翻译本页', () => translatePage(true));
GM_registerMenuCommand('⚙️ 翻译设置', openSettings);
GM_registerMenuCommand('🗑️ 清除本页译文', clearAllTranslations);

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

let observerTimer = null;
const observer = new MutationObserver(() => {
  if (!CONFIG.enabled || !CONFIG.autoTranslate || running) return;
  clearTimeout(observerTimer);
  observerTimer = setTimeout(() => translatePage(false), 1200);
});

function init() {
  ensureFab();
  initSelection();
  observer.observe(document.body, { childList: true, subtree: true });
  if (CONFIG.autoTranslate) translatePage(false);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
