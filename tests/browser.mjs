import { chromium } from 'playwright-core';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';

export async function launch() {
  const path = resolve('dist/chromium');
  const brave = '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser';
  const context = await chromium.launchPersistentContext('', {
    executablePath: process.env.CHROMIUM_PATH || (existsSync(brave) ? brave : undefined),
    channel: 'chromium',
    headless: true,
    ignoreDefaultArgs: ['--disable-extensions'],
    args: [`--disable-extensions-except=${path}`, `--load-extension=${path}`, '--no-first-run'],
  });
  // Chromium derives the ID of an unpacked extension from its absolute path.
  const id = createHash('sha256').update(path, process.platform === 'win32' ? 'utf16le' : 'utf8')
    .digest('hex').slice(0, 32).replace(/./g, digit => String.fromCharCode(97 + parseInt(digit, 16)));
  return { context, popupUrl: `chrome-extension://${id}/popup.html` };
}
