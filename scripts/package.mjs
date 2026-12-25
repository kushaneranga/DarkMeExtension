import { mkdir, writeFile } from 'node:fs/promises';
import { zipSync, strToU8 } from 'fflate';
import { targets } from './targets.mjs';

// Package only the files produced by this build, excluding stale files in dist.
export async function packageTarget(target, files) {
  const entries = Object.fromEntries([...files].map(([name, data]) =>
    [name, typeof data === 'string' ? strToU8(data) : data]));
  const zip = zipSync(entries, { level: 9 });
  await mkdir('releases', { recursive: true });
  const archive = `releases/DarkMe-${targets[target]}.zip`;
  await writeFile(archive, zip);
  console.log('Created', archive);
}
