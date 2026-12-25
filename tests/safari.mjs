import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, rm, mkdir, realpath, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fixture } from './fixture.mjs';

const run = promisify(execFile);
// Give WebKit the canonical bundle path. On macOS /var is a symlink to /private/var.
const dir = await mkdtemp(join(await realpath(tmpdir()), 'darkme-apple-'));
const {server,url} = await fixture();
try {
  const project = await run('xcrun', ['safari-web-extension-packager',resolve('dist/safari'),
    '--project-location',dir,'--app-name','DarkMe','--bundle-identifier','com.example.darkme','--no-open','--no-prompt']);
  console.log(project.stdout,project.stderr);
  if (/not supported/i.test(project.stdout+project.stderr)) throw Error('Safari manifest warning');
  const bundle = join(dir,'DarkMeTest.app');
  const exe = join(bundle,'Contents/MacOS/DarkMeTest');
  await mkdir(join(bundle,'Contents/MacOS'),{ recursive:true });
  await writeFile(join(bundle,'Contents/Info.plist'), `<plist version="1.0"><dict>
    <key>CFBundleExecutable</key><string>DarkMeTest</string>
    <key>CFBundleIdentifier</key><string>com.example.darkme.test</string>
    <key>CFBundlePackageType</key><string>APPL</string>
    <key>LSUIElement</key><true/>
  </dict></plist>`);
  await run('xcrun',['clang','-fobjc-arc','-framework','WebKit','-framework','AppKit','tests/webkit.m','-o',exe]);
  await run('codesign',['--sign','-',bundle]);
  const result = await run(exe,[url,resolve('dist/safari')],{timeout:25000});
  console.log(result.stderr);
  if (result.stderr.includes('sandbox_extension_issue_file_to_process failed')) {
    throw Error('WebKit could not grant sandbox access to the test bundle');
  }
} finally {
  server.close();
  await rm(dir,{recursive:true,force:true});
}
