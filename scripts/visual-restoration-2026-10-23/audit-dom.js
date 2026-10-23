// Read-only browser evidence collector. Run through the browser tool's evaluate API after each UI action.
(() => {
  const rect = node => { const r = node.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom }; };
  const visible = node => !!node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden';
  const one = selector => {
    const node = document.querySelector(selector);
    if (!node) return null;
    const style = getComputedStyle(node);
    return { rect: rect(node), visible: visible(node), backdropFilter: style.backdropFilter, background: style.background, boxShadow: style.boxShadow, color: style.color, borderRadius: style.borderRadius, animationName: style.animationName, transitionDuration: style.transitionDuration };
  };
  const actions = [...document.querySelectorAll('.result-dock .action-button')].map(rect);
  const dock = one('.result-dock');
  const nav = one('.navigation');
  return {
    viewport: { width: innerWidth, height: innerHeight }, theme: document.documentElement.dataset.theme,
    reducedTransparency: matchMedia('(prefers-reduced-transparency: reduce)').matches,
    forcedColors: matchMedia('(forced-colors: active)').matches,
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    blurPreference: document.documentElement.style.getPropertyValue('--blur-radius'),
    noHorizontalOverflow: document.documentElement.scrollWidth <= innerWidth,
    dockAboveShelf: innerWidth >= 760 || dock.rect.bottom <= nav.rect.y,
    dockActionsInOneRow: actions.every(action => Math.abs(action.y - actions[0].y) < 1),
    utilityTargets44: actions.every(action => action.width >= 44 && action.height >= 44),
    output: document.querySelector('.result-dock .result-output').textContent,
    materials: Object.fromEntries(['.editor-card', '.list', '.toolbar', '.toolbar .icon-button', '.result-dock', '.action-copy', '.settings', '.settings-group', '.checkbox', '.switch', '.slider', '.full-result', '.segmented .indicator'].map(selector => [selector, one(selector)])),
  };
})()
