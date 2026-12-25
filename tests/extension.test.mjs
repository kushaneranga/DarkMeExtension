import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';
import { launch } from './browser.mjs';

const sample = `<!doctype html>
<style>
  body { margin: 2rem; font: 18px/1.6 system-ui; background: #fff; color: #000; }
  article { background: #f7f8fa; color: #191919; padding: 1rem; }
  a { color: blue; }
  button { color: white; background: #00af75; padding: .75rem; border: none; }
  input { background: white; color: black; padding: .75rem; }
  .muted { color: #777; }
  .caption { color: rgba(0, 0, 0, .4); }
  .night { background: #161616; color: #fff; }
</style>
<article>
  <h1>Night reading</h1>
  <p>Text with <a href="#more">a link</a> and a <span class="muted">muted caption</span>.</p>
  <p class="night">Already dark</p>
  <p class="caption">Semi-transparent caption</p>
  <p style="background-color: white;color: black">Inline styles</p>
  <input placeholder="Your name"> <button>Continue</button>
  <img src="/image.svg" width="80" height="50" alt="Landscape">
  <img id="blur" style="filter:blur(3px)" src="/image.svg" width="80" height="50" alt="Blurred">
  <video></video>
</article>
<iframe src="https://embed.test/frame"></iframe>`;

function contrast(a, b) {
  function luminance(color) {
    const [r,g,b] = color.match(/\d+/g).map(value => {
      const c = Number(value) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  const first = luminance(a), second = luminance(b);
  return (Math.max(first, second) + .05) / (Math.min(first, second) + .05);
}

const black = 'rgb(0, 0, 0)', white = 'rgb(255, 255, 255)';
const style = (page, selector, key) => page.locator(selector).evaluate((el, k) => getComputedStyle(el)[k], key);
const waitStyle = (page, selector, key, value) => page.waitForFunction(
  ([s, k, v]) => getComputedStyle(document.querySelector(s))[k] === v, [selector, key, value], {timeout: 4000}
);

test('extension settings and readable web pages', async t => {
  const { context, popupUrl } = await launch();
  t.after(() => context.close());
  context.setDefaultTimeout(5000);
  const errors = [];
  context.on('weberror', error => errors.push(error.error().message));
  await context.route('https://**/*', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/image.svg') return route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="50"><rect width="80" height="50" fill="orange"/></svg>',
    });
    return route.fulfill({
      contentType: 'text/html',
      headers: { 'Content-Security-Policy': "script-src 'none'" },
      body: url.pathname === '/frame' ? '<body style="background:white;color:black">Frame</body>' : sample,
    });
  });
  const page = context.pages()[0];
  await page.goto('https://reader.test/');
  await waitStyle(page, 'body', 'backgroundColor', black);
  const frame = page.frames().find(frame => frame.url().includes('embed.test'));
  await waitStyle(frame, 'body', 'backgroundColor', black);
  const popup = await context.newPage();
  await page.bringToFront();
  await popup.goto(popupUrl);
  await popup.waitForSelector('#enabled:enabled');
  await mkdir('test-results', { recursive: true });
  await popup.locator('body').screenshot({ path: 'test-results/popup.png', animations: 'disabled' });
  await page.screenshot({ path: 'test-results/website.png' });
  assert.equal(await popup.textContent('#host'), 'reader.test');
  assert.equal(await style(page, 'body', 'color'), white);
  assert.equal(await style(page, 'article', 'backgroundColor'), black);
  assert.equal(await style(page, 'img:first-of-type', 'filter'), 'none');
  assert.notEqual(await style(page, 'a', 'color'), await style(page, 'article', 'color'));
  assert.equal(await style(page, '.caption', 'color'), 'rgba(255, 255, 255, 0.75)');
  await page.locator('input').focus();
  assert.equal(await style(page, 'input', 'outlineStyle'), 'solid');
  for (const selector of ['article', '.muted', 'a', '.night', 'input', 'button', 'p[style]']) {
    const foreground = await style(page, selector, 'color');
    let background = await style(page, selector, 'backgroundColor');
    if (background === 'rgba(0, 0, 0, 0)') background = black;
    assert.ok(contrast(foreground, background) >= 4.5, `${selector}: ${foreground} on ${background}`);
  }
  await page.evaluate(() => {
    const p = document.createElement('div');
    p.style.cssText = 'background: #fff; color: #000';
    p.id = 'inserted';
    p.textContent = 'Dynamically inserted';
    document.body.append(p);
  });
  await waitStyle(page, '#inserted', 'color', white);
  await waitStyle(page, '#inserted', 'backgroundColor', black);

  await popup.check('#grayscale');
  await waitStyle(page, 'img', 'filter', 'grayscale(1)');
  await waitStyle(page, '#blur', 'filter', 'blur(3px) grayscale(1)');
  const pixels = await sharp(await page.locator('img:first-of-type').screenshot()).raw().toBuffer();
  assert.ok(pixels[0] > 50 && pixels[0] < 250 && pixels[0] === pixels[1] && pixels[1] === pixels[2]);
  assert.equal(await style(page, 'video', 'filter'), 'none');
  assert.equal(await style(page, 'a', 'filter'), 'none');
  await popup.check('[value=soft]');
  await waitStyle(page, 'body', 'backgroundColor', 'rgb(24, 25, 30)');
  await waitStyle(page, 'input', 'backgroundColor', 'rgb(24, 25, 30)');
  await popup.uncheck('#siteEnabled');
  await waitStyle(page, 'body', 'backgroundColor', white);
  await waitStyle(frame, 'body', 'backgroundColor', white);
  assert.equal(await style(page, 'img:first-of-type', 'filter'), 'none');
  assert.equal(await style(page, '#blur', 'filter'), 'blur(3px)');
  assert.equal(await style(page, 'body', 'color'), black);
  await page.reload();
  const other = await context.newPage();
  await other.goto('https://other.test/');
  await waitStyle(other, 'img', 'filter', 'grayscale(1)');
  assert.equal(await style(page, 'body', 'backgroundColor'), white);
  await popup.check('#siteEnabled');
  await waitStyle(page, 'img', 'filter', 'grayscale(1)');
  await popup.uncheck('#enabled');
  await waitStyle(page, 'body', 'backgroundColor', white);
  await waitStyle(other, 'body', 'backgroundColor', white);
  await popup.check('#enabled');
  await popup.uncheck('#grayscale');
  await waitStyle(other, 'img', 'filter', 'none');
  await waitStyle(other, 'body', 'backgroundColor', 'rgb(24, 25, 30)');
  assert.deepEqual(errors, []);
});

test('unreadable cross-origin styles keep text visible and restore correctly', async t => {
  const { context, popupUrl } = await launch();
  t.after(() => context.close());
  context.setDefaultTimeout(5000);
  await context.route('https://cdn.test/style.css', route => route.fulfill({
    contentType: 'text/css',
    body: `.card { background-color: white; color: #111; } .summary { color: black; }
      .hint { color: rgba(0,0,0,.4) } .hidden { color: transparent }
      .badge { background: #707070; color: #999 }`,
  }));
  await context.route('https://reading.test/', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><link href="https://cdn.test/style.css" rel="stylesheet"><div class="card">Text</div><p class="summary">Summary</p>',
  }));
  const page = context.pages()[0];
  await page.goto('https://reading.test/');
  await waitStyle(page, '.card', 'backgroundColor', black);
  await waitStyle(page, '.summary', 'color', white);
  await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<section class="card">More</section>'));
  await waitStyle(page, 'section', 'color', white);
  await page.evaluate(() => document.body.insertAdjacentHTML('beforeend',
    '<span class="hint">Hint</span><span class="hidden">Hidden</span><span class="badge">Badge</span>'));
  await waitStyle(page, '.hint', 'color', white);
  assert.equal(await style(page, '.hidden', 'color'), 'rgba(0, 0, 0, 0)');
  assert.ok(contrast(await style(page, '.badge', 'color'), await style(page, '.badge', 'backgroundColor')) >= 4.5);
  const popup = await context.newPage();
  await popup.goto(popupUrl);
  await popup.uncheck('#enabled');
  await waitStyle(page, '.card', 'backgroundColor', white);
  await waitStyle(page, '.summary', 'color', black);
  assert.equal(await style(page, '.hint', 'color'), 'rgba(0, 0, 0, 0.4)');
  assert.equal(await page.locator('[data-darkme-surface], [data-darkme-ink]').count(), 0);
  await popup.check('#enabled');
  await waitStyle(page, 'section', 'color', white);
});

test('icons, logos, and controls stay legible in color and grayscale', async t => {
  const { context, popupUrl } = await launch();
  t.after(() => context.close());
  context.setDefaultTimeout(5000);
  await context.route('https://**/*', route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('.svg')) {
      const color = url.pathname === '/orange.svg' ? '#ff8800' : '#111';
      return route.fulfill({
        contentType: 'image/svg+xml',
        body: `<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36">
          <path fill="${color}" d="M18 2 34 18 18 34 2 18Z"/></svg>`,
      });
    }
    return route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><meta charset="utf-8"><style>
        body {background:white;color:black;font:16px system-ui}
        nav {display:flex;gap:20px;align-items:center;padding:15px;width:max-content}
        button {border:0;background:transparent;display:flex;align-items:center}
        .icon-star::before {content:"★";color:orange;font-size:34px}
        .mask-icon {width:32px;height:32px;mask:url(/dark.svg) center/contain;background-color:black}
        .spinner {animation: spin 2s infinite linear}
        @keyframes spin {to { transform:rotate(360deg) }}
      </style><nav>
        <button aria-label="Home"><svg id="home" width="32" height="32" viewBox="0 0 32 32">
          <path d="M1 14 16 1 31 14H27V30H19V20H13V30H5V14Z"/></svg></button>
        <svg id="search" width="32" height="32" fill="none" stroke="#000" stroke-width="3">
          <circle cx="13" cy="13" r="10"/><path d="m21 21 9 9"/></svg>
        <svg id="big" width="48" height="48"><circle fill="#000" cx="24" cy="24" r="21"/></svg>
        <img id="logo" src="/dark.svg" alt="Site logo">
        <img id="colored" src="/orange.svg" alt="Brand">
        <img id="remote" src="https://cdn.test/dark.svg" alt="Remote icon">
        <span class="mask-icon"></span>
        <i class="icon-star"></i>
        <svg class="spinner" width="32" height="32"><circle cx="16" cy="16" r="12" fill="none" stroke="red" stroke-width="4" stroke-dasharray="57 25"/></svg>
        <input type="checkbox" checked>
        <a href="/go">Read more</a>
      </nav>`,
    });
  });
  const page = context.pages()[0];
  await page.goto('https://symbols.test/');
  const popup = await context.newPage();
  await page.bringToFront();
  await popup.goto(popupUrl);
  await popup.waitForSelector('#enabled:enabled');
  await waitStyle(page, '#logo', 'filter', 'invert(1)');
  await mkdir('test-results', { recursive: true });
  const nav = page.locator('nav');
  await nav.screenshot({ path: 'test-results/icons.png' });
  for (const [selector, paint] of [['#home path', 'fill'], ['#search circle', 'stroke'],
    ['#big circle', 'fill'], ['.mask-icon', 'backgroundColor']]) {
    const color = await style(page, selector, paint);
    assert.ok(contrast(color, black) >= 3, `${selector} has low contrast: ${color}`);
  }
  assert.equal(await style(page, '#search circle', 'fill'), 'none');
  assert.equal(await style(page, '#colored', 'filter'), 'none');
  assert.match(await style(page, '#remote', 'filter'), /drop-shadow/);
  await popup.check('#grayscale');
  await waitStyle(page, '#logo', 'filter', 'invert(1) grayscale(1)');
  for (const selector of ['#colored', '.spinner', '.mask-icon', '.icon-star', '#home']) {
    await waitStyle(page, selector, 'filter', 'grayscale(1)');
  }
  assert.equal(await style(page, '.spinner', 'animationName'), 'spin');
  assert.equal(await style(page, 'a', 'filter'), 'none');
  await nav.screenshot({ path: 'test-results/icons-gray.png' });
  await page.evaluate(() => document.querySelector('#colored').src = '/dark.svg');
  await waitStyle(page, '#colored', 'filter', 'invert(1) grayscale(1)');
  await page.evaluate(() => document.querySelector('#colored').src = '/orange.svg');
  await waitStyle(page, '#colored', 'filter', 'grayscale(1)');
  await popup.uncheck('#enabled');
  await waitStyle(page, '#logo', 'filter', 'none');
  await waitStyle(page, '#home path', 'fill', black);
  assert.equal(await page.locator('[data-darkme-icon]').count(), 0);
});

test('large logo letters, selected filters, keyboard focus and active tabs remain visible', async t => {
  const { context } = await launch();
  t.after(() => context.close());
  context.setDefaultTimeout(5000);
  await context.route('https://**/*', route => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><style>
      body { color: black; background: white }
      [data-tab-item]::after { content: ""; background: #fd8c73; }
      .ytChipShapeChip { background: white }
    </style>
    <svg aria-label="Example" width="275" height="90"><path fill="#3384ff" d="M0 0h45v80H0Z"/></svg>
    <div class="RNNXgb"><input name="q"></div>
    <ul role="listbox"><li class="sbhl">First option</li></ul>
    <i data-component="ProgressBar.Item" style="background-color:rgb(0, 173, 216)"></i>
    <chip-shape><button aria-selected="true"><span class="ytChipShapeChip">All</span></button></chip-shape>
    <a data-tab-item="issues" aria-current="page">Issues</a>`,
  }));
  const page = context.pages()[0];
  for (const domain of ['www.google.com','www.youtube.com','github.com']) {
    await page.goto('https://' + domain);
    await waitStyle(page,'body','backgroundColor',black);
    await page.waitForSelector('style.darkreader--override', {state:'attached'});
    if (domain === 'www.google.com') {
      await page.locator('input').focus();
      await waitStyle(page,'.RNNXgb','outlineStyle','solid');
      assert.ok(contrast(await style(page,'svg path','fill'),black) >= 3);
      assert.match(await style(page,'li','boxShadow'), /inset/);
    } else if (domain === 'www.youtube.com') {
      assert.match(await style(page,'span','boxShadow'), /inset/);
      assert.equal(await style(page,'li','boxShadow'),'none');
    } else {
      const underline = await page.locator('a').evaluate(el=>getComputedStyle(el,'::after').backgroundColor);
      assert.ok(contrast(underline,black) >= 3);
      assert.equal(await style(page,'i','backgroundColor'),'rgb(0, 173, 216)');
      assert.equal(await style(page,'span','boxShadow'),'none');
    }
  }
});

test('video grayscale is independent, persists and leaves playback and captions intact', async t => {
  const { context, popupUrl } = await launch();
  t.after(() => context.close());
  context.setDefaultTimeout(6500);
  await context.route('https://player.test/**', route => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html>
      <style>video { display:block; filter: brightness(.95); } body { margin: 0; }</style>
      <video muted controls width="480" height="270"></video>
      <img alt="Poster" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10'%3E%3C/svg%3E">
      <button id="play">Pause</button>`,
  }));
  const page = context.pages()[0];
  await page.goto('https://player.test/');
  const popup = await context.newPage();
  await page.bringToFront();
  await popup.goto(popupUrl);
  await popup.waitForSelector('#grayscaleVideos:enabled');
  assert.equal(await popup.isChecked('#grayscaleVideos'), false);
  const video = page.locator('video');
  // Use a real, locally generated media stream. Check rendered pixels as well as CSS.
  await page.evaluate(async () => {
    const player = document.querySelector('video');
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 270;
    const ctx = canvas.getContext('2d');
    function frame(ms) {
      const gradient = ctx.createLinearGradient(0,0,480,270);
      gradient.addColorStop(0,'#1937c4');
      gradient.addColorStop(1,'#dc297c');
      ctx.fillStyle = gradient;
      ctx.fillRect(0,0,480,270);
      ctx.beginPath();
      ctx.arc(240+Math.sin(ms/600)*72,90,38,0,Math.PI*2);
      ctx.fillStyle = '#ffc946';
      ctx.fill();
      requestAnimationFrame(frame);
    }
    frame(0);
    player.srcObject = canvas.captureStream(24);
    const track = player.addTextTrack('captions','English','en');
    track.mode = 'showing';
    track.addCue(new VTTCue(0,600,'Captions stay readable'));
    document.querySelector('#play').onclick = () => player.paused ? player.play() : player.pause();
    await player.play();
  });
  await page.waitForFunction(()=>document.querySelector('video').currentTime > .1);
  await page.mouse.move(200,120);
  await mkdir('test-results', {recursive:true});
  async function pixels(mode) {
    const shot = await video.screenshot({path:'test-results/video-'+mode+'.png'});
    if (mode === 'gray') {
      const aboveControls = await sharp(shot).extract({left:165,top:170,width:150,height:24}).raw().toBuffer();
      assert.ok(aboveControls.some(c=>c>160), 'Caption should be visible above controls');
    }
    const pixel = await sharp(shot).extract({left:55,top:60,width:1,height:1}).raw().toBuffer();
    return Math.max(...pixel)-Math.min(...pixel);
  }
  assert.ok(await pixels('color') > 30);
  await popup.check('#grayscaleVideos');
  await waitStyle(page,'video','filter','brightness(0.95) grayscale(1)');
  assert.equal(await style(page,'img','filter'),'none');
  assert.equal(await style(page,'button','filter'),'none');
  assert.ok(await pixels('gray') < 3);
  await page.mouse.move(600,400);
  await page.waitForTimeout(3000);
  const captionShot = await video.screenshot({path:'test-results/video-captions.png'});
  const caption = await sharp(captionShot).extract({left:150,top:238,width:180,height:32}).raw().toBuffer();
  assert.ok(caption.some(c=>c > 160), 'Light caption text should be visible');
  const time = await video.evaluate(el=>el.currentTime);
  await page.waitForFunction(t => document.querySelector('video').currentTime > t + .2, time);
  assert.ok(await video.evaluate(el => el.controls && el.textTracks[0].activeCues.length === 1));
  await page.click('#play');
  assert.ok(await video.evaluate(el=>el.paused));
  await page.click('#play');
  await popup.reload();
  await popup.waitForSelector('#grayscaleVideos:checked');
  await popup.check('#grayscale');
  await waitStyle(page,'img','filter','grayscale(1)');
  await popup.uncheck('#grayscaleVideos');
  await waitStyle(page,'video','filter','brightness(0.95)');
  assert.equal(await style(page,'img','filter'),'grayscale(1)');
  assert.ok(await pixels('restored') > 30);
  await popup.check('#grayscaleVideos');
  await page.evaluate(() => document.body.append(document.createElement('video')));
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('video:last-child')).filter.includes('grayscale'));
  await popup.uncheck('#siteEnabled');
  await waitStyle(page,'video','filter','brightness(0.95)');
  assert.equal(await style(page,'img','filter'),'none');
});

test('social sign-in controls and Gmail search retain contrast and restore site styles', async t => {
  const { context, popupUrl } = await launch();
  t.after(() => context.close());
  context.setDefaultTimeout(5000);
  await context.route('https://**/*', route => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><style>
      body { color: black; background: white }
      [role=none] { opacity: .4; }
      h1 span { background-image: linear-gradient(to right,#231103,#770051); background-clip:text }
    </style>
    <div role="img" aria-label="QR code"><canvas width="20" height="20"></canvas></div>
    <svg aria-label="Meta logo"><path d="M0 0h30v30H0Z" fill="#1c2b33"/></svg>
    <div role="button" aria-disabled="true"><div role="none"><span>Log in</span></div></div>
    <h1><span class="xg7jpbn">Sample headline</span></h1>
    <header><button class="AiSearchTrigger_searchTriggerButton"><svg><path d="M0 0h30v30H0Z" fill="#191919"/></svg></button></header>`,
  }));
  const page = context.pages()[0];
  const popup = await context.newPage();
  await page.bringToFront();
  await popup.goto(popupUrl);
  await popup.waitForSelector('#enabled:enabled');
  for (const host of ['www.facebook.com','www.instagram.com','workspace.google.com']) {
    await popup.check('#enabled');
    await page.goto('https://' + host);
    await waitStyle(page,'body','backgroundColor',black);
    if (host === 'workspace.google.com') {
      await waitStyle(page,'header path','fill',white);
    } else {
      await waitStyle(page,'[role=none]','opacity','0.73');
      assert.equal(await page.locator('[role=button]').getAttribute('aria-disabled'),'true');
      await waitStyle(page,'[aria-label="Meta logo"] path','fill','rgb(239, 243, 250)');
      if (host === 'www.facebook.com') await waitStyle(page,'canvas','backgroundColor',white);
      else assert.match(await style(page,'h1 span','backgroundImage'),/255, 153, 111/);
    }
    await popup.uncheck('#enabled');
    await waitStyle(page,'body','backgroundColor',white);
    assert.equal(await style(page,'canvas','backgroundColor'),'rgba(0, 0, 0, 0)');
    assert.equal(await style(page,'[role=none]','opacity'),'0.4');
  }
});

test('Gmail inbox controls remain visible without hovering or selecting messages', async t => {
  const { context, popupUrl } = await launch();
  t.after(() => context.close());
  context.setDefaultTimeout(5000);
  await context.route('https://**/*', route => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><style>
      body { background: white; color: black; }
      .apU, .T-KT, .T-Jo, .T-KT > span { opacity: .2 }
    </style>
    <header><img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'%3E%3Ctitle%3Elogo_gmail_lockup%3C/title%3E%3C/svg%3E"></header>
    <div role="tab" aria-selected="true">Primary</div>
    <table><tr class="zA"><td><div role="checkbox" class="T-Jo"></div></td>
    <td class="apU"><span class="T-KT" role="button" aria-label="Not starred"><span>☆</span></span></td>
    <td>Sample message</td></tr></table>`,
  }));
  const page = context.pages()[0];
  await page.goto('https://mail.google.com/mail/');
  await waitStyle(page, '.T-KT', 'opacity', '1');
  assert.equal(await style(page, '.apU', 'opacity'), '1');
  assert.equal(await style(page, '.T-KT > span', 'opacity'), '1');
  assert.equal(await style(page, '.T-Jo', 'opacity'), '1');
  assert.match(await style(page, '[role=tab]', 'boxShadow'), /inset/);
  assert.match(await style(page, 'header img', 'filter'), /invert/);
  await page.locator('tr').hover();
  await waitStyle(page, 'td:last-child', 'backgroundColor', 'rgb(32, 33, 39)');
  await page.locator('tr').evaluate(el => el.setAttribute('aria-selected','true'));
  await waitStyle(page, 'td:last-child', 'backgroundColor', 'rgb(35, 56, 84)');
  const popup = await context.newPage();
  await popup.goto(popupUrl);
  await popup.check('#grayscale');
  await waitStyle(page, 'header img', 'filter', 'invert(1) hue-rotate(180deg) grayscale(1)');
  await popup.uncheck('#enabled');
  await waitStyle(page, '.T-KT', 'opacity', '0.2');
  assert.equal(await style(page, '[role=tab]', 'boxShadow'), 'none');
});

test('YouTube and Instagram players filter new clips and covers without affecting overlay buttons', async t => {
  const { context, popupUrl } = await launch();
  t.after(() => context.close());
  context.setDefaultTimeout(5000);
  await context.route('https://**/*', route => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html>
    <div class="html5-video-player">
      <div class="ytp-cued-thumbnail-overlay-image"></div>
      <img id="cover"><video playsinline muted></video><button>Play</button>
    </div><img id="avatar">`,
  }));
  const page = context.pages()[0];
  const popup = await context.newPage();
  await popup.goto(popupUrl);
  for (const host of ['www.youtube.com', 'www.instagram.com', 'www.youtube-nocookie.com']) {
    await page.goto('https://' + host);
    const instagram = host === 'www.instagram.com';
    const cover = instagram ? '#cover' : '.ytp-cued-thumbnail-overlay-image';
    await popup.check('#grayscaleVideos');
    await waitStyle(page, 'video', 'filter', 'grayscale(1)');
    assert.equal(await style(page, cover, 'filter'), 'grayscale(1)');
    assert.equal(await style(page, '#avatar', 'filter'), 'none');
    assert.equal(await style(page, 'button', 'filter'), 'none');
    await page.locator('video').evaluate(el => el.replaceWith(document.createElement('video')));
    await waitStyle(page, 'video', 'filter', 'grayscale(1)');
    await popup.uncheck('#grayscaleVideos');
    await waitStyle(page, 'video', 'filter', 'none');
    assert.equal(await style(page, cover, 'filter'), 'none');
  }
});

test('global video setting follows open tabs and respects the outer site in embedded players', async t => {
  const { context, popupUrl } = await launch();
  t.after(() => context.close());
  context.setDefaultTimeout(5000);
  await context.route('https://**/*', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><video></video>' + (route.request().url() === 'https://reader.test/'
      ? '<iframe src="https://www.youtube.com/embed/demo"></iframe>' : ''),
  }));
  const reader = context.pages()[0];
  await reader.goto('https://reader.test/');
  const embedded = reader.frame({url: 'https://www.youtube.com/embed/demo'});
  assert.ok(embedded);
  const other = await context.newPage();
  await other.goto('https://www.instagram.com/reels/');
  const popup = await context.newPage();
  await reader.bringToFront();
  await popup.goto(popupUrl);
  await popup.waitForSelector('#siteEnabled:enabled');
  assert.equal(await popup.textContent('#host'), 'reader.test');
  async function verify(readerEnabled, otherEnabled) {
    await Promise.all([reader, embedded, other].map(target =>
      waitStyle(target, 'video', 'filter', (target === other ? otherEnabled : readerEnabled) ? 'grayscale(1)' : 'none')));
  }
  await popup.check('#grayscaleVideos');
  await verify(true, true);
  await popup.uncheck('#siteEnabled');
  await verify(false, true);
  await popup.uncheck('#enabled');
  await verify(false, false);
  await popup.check('#enabled');
  await verify(false, true);
  await popup.check('#siteEnabled');
  await verify(true, true);
  await popup.uncheck('#grayscaleVideos');
  await verify(false, false);
});
