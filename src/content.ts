import { extensionAPI } from './browser';
import * as reader from 'darkreader';
import { clearFallback, fallbackCSS } from './fallback';
import { graphicsCSS, watchIcons } from './graphics';
import { preserveInlineColors, siteCSS, videoCSS } from './sites';
import { getHost, watchSettings, type Settings } from './settings';

const palettes = {
  black: { background: '#000000', text: '#ffffff' },
  soft: { background: '#18191e', text: '#eeedf5' },
};

// Use the outer page's preference for embedded content, including cross-origin frames.
const ancestors = location.ancestorOrigins;
const host = getHost(ancestors?.[ancestors.length - 1] || location.href);
let current = '';
let stopIcons: (() => void) | undefined;

function restore() {
  stopIcons?.();
  stopIcons = undefined;
  clearFallback();
  if (reader.isEnabled()) reader.disable();
  current = '';
}

function apply(settings: Settings) {
  if (!settings.enabled || !settings.siteEnabled) {
    restore();
    return;
  }
  const key = settings.appearance + settings.grayscale + settings.grayscaleVideos;
  if (key === current) return;
  const { background, text } = palettes[settings.appearance];
  const css = `
    ${fallbackCSS(background, text)}
    ${window === window.top ? `html:root, html:root body { background-color: ${background} !important; }` : ''}
    :where(input, textarea, select, button, [contenteditable="true"]) {
      caret-color: currentColor;
    }
    :where(input, textarea)::placeholder { color: #b6b5bf !important; opacity: 1 !important; }
    :focus-visible { outline: 2px solid #c7afff !important; outline-offset: 2px; }
    /* Keep native subtitles above the playback bar while it is in use. */
    video[controls]:is(:hover, :focus-visible, :paused)::-webkit-media-text-track-container {
      transform: translateY(max(-80px, -30%)) !important;
    }
    ${graphicsCSS(settings.grayscale)}
    ${settings.grayscaleVideos ? videoCSS(location.hostname) : ''}
    ${siteCSS(location.hostname)}
  `;
  reader.enable({
    darkSchemeBackgroundColor: background,
    darkSchemeTextColor: text,
    selectionColor: '#5937a1',
    styleSystemControls: true,
  }, { css, ignoreInlineStyle: preserveInlineColors(location.hostname) });
  stopIcons ??= watchIcons();
  current = key;
}

if (document instanceof HTMLDocument) {
  extensionAPI.runtime.onMessage.addListener((message, _sender, respond) => {
    if (message === 'darkme:host') respond(host);
  });
  // Fetch styles only with the page's ordinary CORS access. No privileged network proxy.
  reader.setFetchMethod(async url => {
    const response = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!response.ok) throw new Error('Asset unavailable');
    return response;
  });
  const start = () => watchSettings(host, apply, restore);
  if (document.documentElement) start();
  else {
    const observer = new MutationObserver(() => {
      if (!document.documentElement) return;
      observer.disconnect();
      start();
    });
    observer.observe(document, { childList: true });
  }
}
