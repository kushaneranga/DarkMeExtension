// Check a public HTML video in an isolated profile as well as the local media stream.
import { strict as assert } from 'node:assert';
import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';
import { launch } from './browser.mjs';

const { context, popupUrl } = await launch();
try {
  const [page] = context.pages();
  const popup = await context.newPage();
  await page.bringToFront();
  await popup.goto(popupUrl);
  await page.goto('https://developer.mozilla.org/shared-assets/videos/flower.mp4', {waitUntil:'domcontentloaded',timeout:25000});
  const video = page.locator('video').first();
  await video.waitFor({timeout:10000});
  await video.evaluate(async el=>{
    el.muted = true;
    await el.play();
  });
  await page.waitForFunction(()=>document.querySelector('video').currentTime > .2, null, { timeout: 10000 });
  await video.evaluate(el=>el.pause());
  await mkdir('test-results/live',{recursive:true});
  async function capture(mode) {
    const image = await video.screenshot({path:'test-results/live/player-'+mode+'.png'});
    const pixels = await sharp(image).removeAlpha().raw().toBuffer();
    let count = 0;
    for (let i = 0; i < pixels.length; i += 3) {
      if (Math.abs(pixels[i]-pixels[i+1])>8 || Math.abs(pixels[i]-pixels[i+2])>8) count++;
    }
    console.log(mode, count, 'colored pixels');
    return count;
  }
  assert.ok(await capture('color') > 100);
  await popup.check('#grayscaleVideos',{timeout:6000});
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('video')).filter.includes('grayscale(1)'));
  assert.equal(await capture('gray'),0);
  await popup.uncheck('#grayscaleVideos');
  await page.waitForFunction(()=>!getComputedStyle(document.querySelector('video')).filter.includes('grayscale'));
  assert.ok(await capture('restored') > 100);
} finally {
  await context.close();
}
