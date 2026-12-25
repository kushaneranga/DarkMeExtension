import { spawn } from 'node:child_process';
import { mkdtemp, rm, cp, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { once } from 'node:events';
import { fixture } from './fixture.mjs';
import assert from 'node:assert/strict';

const profile = await mkdtemp(resolve(tmpdir(), 'darkme-ff-'));
const binary = process.env.FIREFOX_PATH || (process.platform === 'darwin'
  ? '/Applications/Firefox.app/Contents/MacOS/firefox' : 'firefox');
const {server,url} = await fixture();
const proc = spawn(binary, ['-no-remote','-headless','-profile',profile,'--remote-debugging-port','0']);
const done = once(proc,'exit');
let ws;
const timer = setTimeout(() => proc.kill(), 30000);
try {
  const endpoint = await new Promise((resolve,reject) => {
    done.then(() => reject(Error('Firefox exited')),reject);
    proc.stderr.on('data', data => {
      const match = String(data).match(/WebDriver BiDi listening on (ws:\/\/\S+)/);
      if (match) resolve(match[1]);
    });
  });
  ws = new WebSocket(endpoint + '/session');
  await once(ws, 'open');
  let id = 0;
  async function send(method,params={}) {
    ws.send(JSON.stringify({id:++id,method,params}));
    while (true) {
      const [event] = await once(ws,'message');
      const response = JSON.parse(event.data);
      if (response.id !== id) continue;
      if (response.error) throw Error(method + ': ' + response.message);
      return response.result;
    }
  }
  const {capabilities} = await send('session.new',{capabilities:{}});
  const {extension} = await send('webExtension.install',{extensionData:{type:'path',path:resolve('dist/firefox')}});
  const {context} = await send('browsingContext.create',{type:'tab'});
  await send('browsingContext.navigate',{context,url,wait:'complete'});
  const result = await send('script.evaluate',{target:{context},awaitPromise:true,expression:`
    (async () => {
      for (let i=0; i<100; i++) {
        const css=getComputedStyle(document.body);
        if(css.backgroundColor==='rgb(0, 0, 0)' && css.color==='rgb(255, 255, 255)') return true;
        await new Promise(r=>setTimeout(r,50));
      }
      return false;
    })()`});
  assert.equal(result.result?.value,true,JSON.stringify(result));
  await send('webExtension.uninstall',{extension});
  console.log('Firefox',capabilities.browserVersion,'release extension applied black background and white text');

  // BiDi cannot navigate to moz-extension: popups. Exercise the same storage
  // change from a test-only script in a temporary copy of the extension.
  const copy = resolve(profile,'test-addon');
  await cp('dist/firefox',copy,{recursive:true});
  const manifest = JSON.parse(await readFile(resolve(copy,'manifest.json'),'utf8'));
  manifest.content_scripts.push({ matches:['http://127.0.0.1/*'], js:['toggle.js'], run_at:'document_idle' });
  await writeFile(resolve(copy,'manifest.json'),JSON.stringify(manifest));
  await writeFile(resolve(copy,'toggle.js'),'browser.storage.local.set({grayscaleVideos:true});');
  const testAddon = await send('webExtension.install',{extensionData:{type:'path',path:copy}});
  await send('browsingContext.reload',{context,wait:'complete'});
  const video = await send('script.evaluate',{target:{context},awaitPromise:true,expression:`
    (async () => {
      for (let i=0; i<100; i++) {
        if(getComputedStyle(document.querySelector('video')).filter.includes('grayscale')) return true;
        await new Promise(r=>setTimeout(r,50));
      }
      return false;
    })()`});
  assert.equal(video.result?.value,true,JSON.stringify(video));
  console.log('Firefox video preference applied in test copy');
  await send('webExtension.uninstall',{extension:testAddon.extension});
} finally {
  clearTimeout(timer);
  ws?.close();
  proc.kill();
  await done.catch(()=>{});
  server.close();
  await rm(profile,{recursive:true,force:true});
}
