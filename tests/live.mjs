// Opt-in, signed-out checks. These pages change, so keep screenshots for visual review.
import { mkdir, writeFile } from 'node:fs/promises';
import { launch } from './browser.mjs';

const sites = {
  gmail: ['https://mail.google.com/mail/?hl=en', 'input[type=email], a[href*="accounts.google.com"]'],
  gmailinfo: ['https://workspace.google.com/intl/en-US/gmail/', 'h1'],
  facebook: ['https://www.facebook.com/', 'input[type=password]'],
  instagram: ['https://www.instagram.com/', 'input[type=password]'],
  x: ['https://x.com/', 'a[href*="/login"], [data-testid="loginButton"]'],
  google: ['https://www.google.com/?hl=en', '[name=q]'],
  youtube: ['https://www.youtube.com/?hl=en', 'ytd-masthead input'],
  videos: ['https://www.youtube.com/results?search_query=typescript', 'ytd-video-renderer'],
  github: ['https://github.com/microsoft/TypeScript', 'a[href*="/TypeScript/tree/"]'],
  issues: ['https://github.com/microsoft/TypeScript/issues', 'a[href*="TypeScript/issues/"]'],
};
const dir = 'test-results/live';
await mkdir(dir, { recursive: true });
const { context, popupUrl } = await launch();
const popup = context.pages()[0];
context.setDefaultTimeout(7000);
await popup.goto(popupUrl);
await popup.waitForSelector('#enabled:enabled');

// Look for low contrast on solid surfaces. Gradients, photography, composited filters
// and non-RGB colors need visual inspection. Only include the current viewport.
function inspect() {
  const results = {text:0, icons:0, controls:0, flags:[], selected:[], labels:[]};
  const parse = color => color.match(/^rgba?\(/) ? color.match(/[\d.]+/g).map(Number) : null;
  const over = (fg, bg, alpha=fg[3]??1) => bg.map((c,i) => fg[i]*alpha+c*(1-alpha));
  function luminance(rgb) {
    const [r,g,b] = rgb.map(v => v <= 10.31475 ? v/3294.6 : ((v/255+.055)/1.055)**2.4);
    return .2126*r+.7152*g+.0722*b;
  }
  function background(el) {
    const layers = [];
    while (el) {
      const style = getComputedStyle(el);
      const color = parse(style.backgroundColor);
      if (style.backgroundImage !== 'none' || !color) return null;
      if (color[3] !== 0) layers.unshift(color);
      if ((color[3]??1) === 1) break;
      el = el.parentElement;
    }
    return layers.reduce((bg,c) => over(c,bg), [255,255,255]);
  }
  const describe = el => el.tagName.toLowerCase() + (el.id ? '#'+el.id : '') +
    [...el.classList].slice(0,3).map(c => '.'+c).join('');
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (r.width <= 1 || r.height <= 1 || r.top >= innerHeight || r.bottom <= 0 || r.right <= 0 || r.left >= innerWidth) continue;
    if (!el.checkVisibility({opacityProperty:true,visibilityProperty:true})) continue;
    const style = getComputedStyle(el);
    if (style.clip === 'rect(0px, 0px, 0px, 0px)' || style.clipPath === 'inset(50%)') continue;
    const label = (el.getAttribute('aria-label') || el.innerText || el.value || el.closest('[aria-label]')?.getAttribute('aria-label') || '').trim().slice(0,65);
    const id = describe(el);
    if (el.matches('button, input, textarea, select, [role=button], a[href], [role=tab]')) {
      results.controls++;
      if (label) results.labels.push(label);
    }
    if (el.matches('[aria-selected=true],[aria-current=page],[aria-pressed=true],[selected],.sbhl,.ytChipShapeActive')) {
      results.selected.push({id,label,background:style.backgroundColor,after:getComputedStyle(el,'::after').backgroundColor});
    }
    const icon = el.matches('svg path,svg circle,svg rect,svg use,svg polygon,svg line,svg polyline');
    const input = el.matches('input:not([type=hidden]),textarea');
    if (!icon && !input && ![...el.childNodes].some(n=>n.nodeType===3 && n.textContent.trim())) continue;
    const bg = background(el);
    if (!bg) continue;
    const raw = icon ? (style.fill === 'none' || r.width < 2 || r.height < 2 ? style.stroke : style.fill)
      : input && !el.value && el.placeholder ? getComputedStyle(el,'::placeholder').color : style.color;
    const fg = parse(raw);
    if (!fg || fg[3] === 0) continue;
    const textBig = parseFloat(style.fontSize) >= (parseInt(style.fontWeight)>=700 ? 18.67 : 24);
    const a = luminance(over(fg, bg, (fg[3]??1)*Number(style.opacity))), b = luminance(bg);
    const ratio = (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
    if (icon) results.icons++; else results.text++;
    if (ratio < (icon || textBig ? 3 : 4.5)) {
      results.flags.push({id,label, parent:describe(el.parentElement),fg:raw,bg:bg.map(Math.round),contrast: +ratio.toFixed(2),xy:[Math.round(r.x), Math.round(r.y)]});
    }
  }
  return results;
}

async function visit(name, [url, ready]) {
  const page = await context.newPage();
  const errors = new Set();
  page.on('pageerror', e => errors.add(e.message.slice(0,120)+'...'+e.message.slice(-80)));
  const report = {};
  async function capture(mode) {
    await page.waitForTimeout(750);
    // Leave the entire phone sign-in panel (including short-lived codes) out of captures.
    const clip = name==='facebook' ? {x:640,y:0,width:640,height:720} : undefined;
    await page.screenshot({path: dir+'/'+name+'-'+mode+'.png',clip,timeout:12000});
    const audit = await page.evaluate(inspect);
    if (name === 'facebook' && mode !== 'off') {
      const qr = page.locator('[role=img][aria-label*="QR" i] > canvas:visible');
      if (await qr.count()) {
        audit.qrBackground = await qr.first().evaluate(el => getComputedStyle(el).backgroundColor);
        if (audit.qrBackground !== 'rgb(255, 255, 255)') throw new Error('QR background is missing');
      }
    }
    report[mode] = audit;
    console.log(name,mode,audit.text,audit.icons,audit.controls,'flags',audit.flags.length);
  }
  try {
    await popup.uncheck('#grayscale');
    await popup.check('#enabled');
    const result = await page.goto(url, {waitUntil:'domcontentloaded',timeout:32000});
    if (!result.ok()) throw new Error('HTTP '+result.status());
    await page.waitForSelector(':is('+ready+'):visible',{timeout:15000});
    console.log(name, new URL(page.url()).hostname, await page.title());
    await page.waitForFunction(()=>getComputedStyle(document.body).backgroundColor==='rgb(0, 0, 0)');
    await page.waitForTimeout(1400);
    await capture('black');
    await popup.check('#grayscale');
    await capture('gray');
    await popup.uncheck('#grayscale');
    await popup.check('[value=soft]');
    await page.waitForFunction(()=>getComputedStyle(document.body).backgroundColor==='rgb(24, 25, 30)');
    await capture('soft');
    await popup.uncheck('#enabled');
    await page.waitForFunction(()=>!document.documentElement.dataset.darkreaderMode);
    await capture('off');
    await popup.check('[value=black]');
    await popup.check('#enabled');
    await page.waitForFunction(()=>getComputedStyle(document.body).backgroundColor==='rgb(0, 0, 0)');
    await page.waitForTimeout(700);
    if (['gmail','facebook','instagram'].includes(name)) {
      await page.locator('input:is([type=email],[type=text],[type=password]):visible, a[href*="accounts.google.com"]:visible').first().focus();
    } else if (name==='gmailinfo') {
      await page.keyboard.press('Tab');
    } else if (name==='x') {
      await page.locator('a[href*="/login"]:visible, [data-testid="loginButton"]:visible').first().click();
      await page.waitForSelector('[role=dialog]:visible, input[autocomplete=username]:visible');
    } else if (name==='google') {
      const search = page.locator('[name=q]:visible').first();
      await search.pressSequentially('TypeScript',{delay:75});
      await page.waitForSelector('[role=option]:visible');
      await page.waitForTimeout(600);
      await search.press('ArrowDown');
      await page.waitForSelector('[role=listbox] li.sbhl:visible, [role=option][aria-selected=true]:visible');
    } else if (name==='youtube') {
      await page.locator('#guide-button button:visible').first().click();
      await page.waitForSelector('ytd-guide-entry-renderer:visible');
    } else if (name==='videos') {
      await page.getByRole('button',{name:/^Search filters$|^Filters$/i}).first().click();
      await page.getByText('Upload date',{exact:true}).first().waitFor();
    } else if (name==='github') {
      await page.getByRole('button',{name:/^Code$/}).first().click();
      await page.getByText('Download ZIP',{exact:true}).first().waitFor();
    } else if (name==='issues') {
      await page.getByRole('button',{name:/^Author$|^Filter by author$/i}).first().click();
      await page.getByPlaceholder('Filter authors').first().waitFor();
    }
    await capture('open');
    if (['github','videos','issues'].includes(name)) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
      await page.mouse.move(15,400);
      await page.mouse.wheel(0, 1250);
      await page.waitForFunction(()=>window.scrollY>100);
      await capture('scroll');
    }
    // A missing label merits review even when the remaining colors pass.
    for (const mode of ['black','gray','soft']) {
      const lost = report.off.labels.filter(label => !report[mode].labels.includes(label));
      if (lost.length) console.warn(name,mode,'Review changed or missing labels:',lost);
      report[mode].missingLabels = lost;
      if (lost.length || report[mode].flags.length) process.exitCode = 1;
    }
  } catch(e) {
    console.error(name, e.message.slice(0,400));
    if (name !== 'facebook') await page.screenshot({path:dir+'/'+name+'-failed.png'}).catch(()=>{});
    process.exitCode = 1;
  } finally {
    report.errors = [...errors].slice(0,6);
    if (errors.size) console.log(name,report.errors);
    await writeFile(dir+'/'+name+'.json',JSON.stringify(report,null,2));
    await page.close();
  }
}
try {
  for (const [name, site] of Object.entries(sites)) {
    if (process.argv.length === 2 || process.argv.includes(name)) await visit(name,site);
  }
} finally {
  await context.close();
}
