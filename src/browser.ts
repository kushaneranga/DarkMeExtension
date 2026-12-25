// Firefox and Safari expose promise-based WebExtension APIs under browser.
// Keep the chrome fallback for Chromium versions without that namespace.
declare const browser: typeof chrome | undefined;
export const extensionAPI = typeof browser === 'undefined' ? chrome : browser;
