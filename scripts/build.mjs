import { targets, manifestFor } from './targets.mjs';
import { dirname, relative } from 'node:path';
import { build } from 'esbuild';
import { glob, mkdir, readFile, writeFile } from 'node:fs/promises';
import { optimize } from 'svgo';
import { minify as minifyHTML } from 'html-minifier-terser';
import sharp from 'sharp';

// The upstream web API assumes it owns window.chrome and injects an inline script
// into the page. Keep its message bus private and omit that script in Manifest V3.
// Fail loudly if an upgrade changes any of the integration points.
function adaptReader(source) {
  function patch(pattern, replacement) {
    const next = source.replace(pattern, replacement);
    if (next === source) throw new Error('Review Dark Reader integration: ' + pattern);
    source = next;
  }
  patch(/if \(!window\.chrome\) \{\s+window\.chrome = \{\};\s+\}/, 'const chrome = {};');
  patch(/    \{\s+const proxyScript = createOrUpdateScript\("darkreader--proxy"\);[\s\S]*?proxyScript\.remove\(\);\s+\}/, '');
  // Separate text and surface lightness ranges, keeping hue for links and status colors.
  patch('const MIN_FG_LIGHTNESS = 0.55;', 'const MIN_FG_LIGHTNESS = 0.72;');
  // Captions often use semi-transparent black. Preserve fully transparent text.
  patch('function modifyFgHSL({h, s, l, a}, pole) {', `$&
    if (a >= 0.35 && a < 0.75) a = 0.75;`);
  patch('const MAX_BG_LIGHTNESS = 0.4;', 'const MAX_BG_LIGHTNESS = 0.21;');
  // Treat common 48px and 64px toolbar symbols as foreground artwork.
  patch('const SMALL_SVG_THRESHOLD = 32;', 'const SMALL_SVG_THRESHOLD = 64;');
  // Keep each letter of a labeled wordmark on the same foreground palette.
  patch('if (isSVGSmall) {', `if (isSVGSmall || (root.matches('[aria-label], [role="img"]') &&
      root.clientHeight <= 120 && root.clientWidth <= 480)) {`);
  // Current-color symbols (including GitHub's mark) already follow the page
  // text. Rasterizing them for inversion can fail on restricted pages.
  patch('if (shouldAnalyzeSVGAsImage(svg)) {',
    `if (!svg.matches('[fill="currentColor" i], .octicon') && shouldAnalyzeSVGAsImage(svg)) {`);
  patch('function modifyBgHSL({h, s, l, a}, pole) {', `$&
    if (pole.l === 0 && (l >= 0.94 || (l <= 0.13 && s < 0.25))) {
        return {h: 0, s: 0, l: 0, a};
    }`);
  // Catch inaccessible stylesheets, including hosts the library skips before fetching.
  patch(/cssText = await loadText\(element\.href\);\s*\} catch \(err\) \{/, '$&\n                if (!cancelAsyncOperations && element.sheet) onBlockedStylesheet();');
  return "import { onBlockedStylesheet } from './src/fallback.ts';\n" + source;
}

const args = process.argv.slice(2);
const requested = args.filter(arg => arg !== '--package');
const browsers = requested.length ? requested : Object.keys(targets);
for (const name of browsers) {
  if (!Object.hasOwn(targets, name)) throw new Error('Unknown browser: ' + name);
}

// Compile and optimize once. Only the manifest differs by browser.
const files = new Map();
const manifest = JSON.parse(await readFile('public/manifest.json', 'utf8'));
for await (const file of glob('**/*', { cwd: 'public', exclude: ['**/.*'], withFileTypes: true })) {
  if (!file.isFile()) continue;
  const path = relative('public', file.parentPath + '/' + file.name).replaceAll('\\', '/');
  if (['manifest.json', 'popup.css', 'popup.html'].includes(path)) continue;
  const source = await readFile('public/' + path);
  if (path.endsWith('.svg')) {
    const { data } = optimize(source.toString(), { path, plugins: ['removeComments'] });
    files.set(path, Buffer.byteLength(data) < source.length ? data : source);
  } else files.set(path, source);
}
const html = await minifyHTML(await readFile('public/popup.html', 'utf8'), {
  collapseWhitespace: true,
  collapseBooleanAttributes: true,
  removeComments: true,
});
files.set('popup.html', html);
files.set('LICENSE', await readFile('LICENSE'));
files.set('THIRD-PARTY-LICENSES.txt', await readFile('node_modules/darkreader/LICENSE'));
await Promise.all([16, 32, 48, 128].map(async size =>
  files.set(`icon${size}.png`, await sharp('public/moon.svg', { density: 512 })
    .resize(size)
    .png({ compressionLevel: 9 })
    .toBuffer())
));
const result = await build({
  write: false,
  entryPoints: ['src/content.ts', 'src/popup.ts', 'public/popup.css'],
  entryNames: '[name]',
  external: ['*.svg'],
  minify: true,
  bundle: true,
  outdir: 'dist',
  target: 'es2022',
  format: 'iife',
  plugins: [{
    name: 'darkreader-extension',
    setup(build) {
      build.onLoad({ filter: /darkreader\.mjs$/ }, async ({ path }) => ({
        contents: adaptReader(await readFile(path, 'utf8')),
        resolveDir: process.cwd(),
      }));
    },
  }],
});

for (const output of result.outputFiles) files.set(relative('dist', output.path), output.contents);
for (const target of browsers) {
  const folder = 'dist/' + target;
  files.set('manifest.json', JSON.stringify(manifestFor(manifest, target)));
  await Promise.all([...files].map(async ([name, data]) => {
    const path = folder + '/' + name;
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, data);
  }));
  if (args.includes('--package')) {
    const { packageTarget } = await import('./package.mjs');
    await packageTarget(target, files);
  }
  console.log(targets[target], folder, files.size, 'files');
}
