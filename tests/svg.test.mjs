import test from 'node:test';
import assert from 'node:assert/strict';
import { glob, readFile } from 'node:fs/promises';
import sharp from 'sharp';

for await (const file of glob('**/*.svg', { cwd: 'public' })) {
  test(`${file} preserves pixels and transparency after minification`, async () => {
    const source = await readFile(`public/${file}`);
    const built = await readFile(`dist/chromium/${file}`);
    assert.ok(built.length <= source.length);
    for (const density of [72, 144, 288]) {
      const render = svg => sharp(svg, { density }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const before = await render(source);
      const after = await render(built);
      assert.deepEqual(after.info, before.info);
      assert.ok(before.data.equals(after.data), `Pixel mismatch at ${density} DPI`);
    }
  });
}
