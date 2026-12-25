// Public, signed-out pages only. Count color in the center of the player in
// memory, excluding captions, channel labels and most controls at the edges.
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { launch } from './browser.mjs';

const { context, popupUrl } = await launch();
const popup = context.pages()[0];
context.setDefaultTimeout(15000);

async function checkPlayer(name, url) {
  const page = await context.newPage();
  try {
    await popup.uncheck('#grayscaleVideos');
    await page.goto(url, {waitUntil:'domcontentloaded',timeout:30000});
    const video = page.locator('video:visible').first();
    await video.waitFor();
    await video.evaluate(v => {
      v.muted = true;
      v.play().catch(() => {});
    });
    await page.waitForFunction(v => v.currentTime > 1 && v.videoWidth > 0, await video.elementHandle());
    await video.evaluate(v => v.pause());
    const box = await video.boundingBox();
    const clip = {
      x: Math.round(box.x + box.width * .25), y: Math.round(box.y + box.height * .3),
      width: Math.round(box.width * .5), height: Math.round(box.height * .4),
    };
    async function countColor(enabled) {
      await popup.setChecked('#grayscaleVideos', enabled);
      await page.waitForFunction(({v,enabled}) =>
        getComputedStyle(v).filter.includes('grayscale(1)') === enabled,
        { v: await video.elementHandle(), enabled });
      const pixels = await sharp(await page.screenshot({clip})).removeAlpha().raw().toBuffer();
      let count = 0;
      for (let i = 0; i < pixels.length; i += 3) {
        const r = pixels[i], g = pixels[i+1], b = pixels[i+2];
        if (Math.max(r,g,b) - Math.min(r,g,b) > 8) count++;
      }
      return count;
    }
    const color = await countColor(false);
    const gray = await countColor(true);
    const restored = await countColor(false);
    console.log(name, 'colored pixels', {color, gray, restored});
    assert.ok(color > 100 && restored > 100, name + ': need a colorful sample');
    assert.ok(gray < Math.min(color, restored) * .01, name + ': expected monochrome playback');
    await popup.check('#grayscaleVideos');
    const time = await video.evaluate(v => { v.play().catch(() => {}); return v.currentTime; });
    await page.waitForFunction(({v,time}) => v.currentTime > time + .2 &&
      getComputedStyle(v).filter.includes('grayscale(1)'), {v:await video.elementHandle(),time});
  } finally {
    await page.close();
  }
}

try {
  await popup.goto(popupUrl);
  await popup.waitForSelector('#grayscaleVideos:enabled');
  for (const [name, url] of [
    ['YouTube', 'https://www.youtube.com/watch?v=rfscVS0vtbw'],
    ['Instagram Reels', 'https://www.instagram.com/reels/'],
  ]) {
    try {
      await checkPlayer(name, url);
    } catch (error) {
      console.error(name, error.message);
      process.exitCode = 1;
    }
  }
} finally {
  await context.close();
}
