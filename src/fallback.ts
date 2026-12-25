// Stylesheets without CORS access still affect the page, but their rules can't be
// read by the theme engine. Check rendered colors only on pages with that problem.
const surface = 'data-darkme-surface';
const ink = 'data-darkme-ink';
let stopFallback: (() => void) | undefined;

export function onBlockedStylesheet() {
  stopFallback ??= watchUnstyledColors();
}

export function clearFallback() {
  stopFallback?.();
  stopFallback = undefined;
}

export function fallbackCSS(background: string, text: string) {
  return `
    [${surface}] { background-color: ${background} !important; }
    [${ink}] { color: ${text} !important; }
    a[${ink}], a [${ink}] { color: #9acbff !important; }
  `;
}

function luminance(css: string, foreground: boolean) {
  const rgb = /^rgba?\((\d+), (\d+), (\d+)(?:, ([.\d]+))?\)$/.exec(css);
  if (!rgb) return null;
  const alpha = Number(rgb[4] ?? 1);
  // Preserve hidden text and faint decorative overlays. Estimate the visible
  // ink of translucent captions over a black surface before testing contrast.
  if (alpha < (foreground ? 0.35 : 0.5)) return null;
  function linear(value: string) {
    const c = Number(value) / 255 * alpha;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }
  return 0.2126 * linear(rgb[1]!) + 0.7152 * linear(rgb[2]!) + 0.0722 * linear(rgb[3]!);
}

function watchUnstyledColors() {
  const pending = new Set<HTMLElement>();
  let frame = 0;
  function enqueue(node: Node) {
    if (node instanceof HTMLElement && !node.matches('head, head *, script, style, link, meta, template')) {
      pending.add(node);
    }
    if (pending.size && !frame) frame = requestAnimationFrame(flush);
  }

  function flush() {
    const batch: HTMLElement[] = [];
    for (const el of pending) {
      pending.delete(el);
      if (!el.isConnected) continue;
      batch.push(el);
      for (const child of el.children) enqueue(child);
      if (batch.length === 400) break;
    }
    // Group DOM reads and writes to avoid a style recalculation per element.
    for (const el of batch) {
      el.removeAttribute(surface);
      el.removeAttribute(ink);
    }
    const changes = batch.map(el => {
      const style = getComputedStyle(el);
      const bg = luminance(style.backgroundColor, false) ?? 0;
      const fg = luminance(style.color, true) ?? 1;
      const brighten = fg < 0.27;
      // Allow for the softer off-white text when choosing a dark surface.
      const contrast = ((brighten ? 0.85 : fg) + 0.05) / (bg + 0.05);
      return { el, darken: bg > 0.18 || contrast < 4.5, brighten };
    });
    for (const { el, darken, brighten } of changes) {
      if (darken) el.setAttribute(surface, '');
      if (brighten) el.setAttribute(ink, '');
    }
    frame = pending.size ? requestAnimationFrame(flush) : 0;
  }

  const observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'attributes') enqueue(record.target);
      else record.addedNodes.forEach(enqueue);
    }
  });
  observer.observe(document.documentElement, {
    subtree: true, childList: true, attributeFilter: ['class', 'style'],
  });
  enqueue(document.documentElement);
  return () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    for (const el of document.querySelectorAll(`[${surface}], [${ink}]`)) {
      el.removeAttribute(surface);
      el.removeAttribute(ink);
    }
  };
}
