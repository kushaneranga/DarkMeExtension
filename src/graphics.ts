// SVG defaults to black, even when its surrounding button has white text.
// Keep explicit paints, hollow shapes, animated spinners, and nested SVGs intact.
export function graphicsCSS(grayscale: boolean) {
  return `
    :where(svg:not(svg svg, [fill], [data-darkreader-inline-invert])) { fill: currentColor; }
    :where(input[type="checkbox"], input[type="radio"], input[type="range"], progress) {
      accent-color: #bba6ff;
    }
    @keyframes darkme-picture {
      from, to { filter: var(--darkme-correction, ) ${grayscale ? 'grayscale(1)' : ''}; }
    }
    img[data-darkme-icon="dark"] { --darkme-correction: invert(1); }
    img[data-darkme-icon="outline"] {
      --darkme-correction: drop-shadow(0 0 1px white) drop-shadow(0 0 1px white);
    }
    ${grayscale ? 'img, input[type="image"]' : 'img[data-darkme-icon]'} {
      animation: darkme-picture 0s both !important;
      animation-composition: add !important;
    }
    ${grayscale ? `
      /* Leave the animation property free for rotating or pulsing icons. */
      svg[data-darkreader-inline-invert] { filter: invert(1) hue-rotate(180deg) grayscale(1); }
      :where(svg:not(svg svg), [role="img"]:not(img, input, video, canvas, :has(video)),
        :is(i, span):is([class*="material-icons"], [class*="material-symbols"]),
        :empty:not(img, input, video, canvas, svg, svg *):is(
          .icon, .logo, .fa, [class^="icon-"], [class*=" icon-"], [class*="fa-"],
          [class$="-icon"], [style*="mask" i], [style*="background" i][style*="url(" i]
        )
      ) { filter: grayscale(1); }
    ` : ''}
  `;
}

const marker = 'data-darkme-icon';
const sampleSize = 32;

// Only lift monochrome ink with a transparent surround. A dark photo, a colored
// badge, or a white mark on a dark tile should keep its original pixels.
function needsInversion(pixels: Uint8ClampedArray): boolean {
  let clear = 0, ink = 0, dark = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const alpha = pixels[i + 3]!;
    if (alpha < 32) clear++;
    if (alpha < 96) continue;
    ink++;
    const r = pixels[i]!, g = pixels[i + 1]!, b = pixels[i + 2]!;
    const peak = Math.max(r, g, b);
    if (peak <= 105 && peak - Math.min(r, g, b) <= 32) dark++;
  }
  return clear >= 24 && ink >= 4 && dark / ink >= 0.96;
}

export function watchIcons() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = sampleSize;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return () => {};

  const check = (img: HTMLImageElement) => {
    img.removeAttribute(marker);
    if (!img.complete || !img.naturalWidth) return;
    const file = img.currentSrc.startsWith('data:') ? '' : img.currentSrc.split(/[?#]/, 1)[0]?.split('/').pop();
    const namedIcon = /icon|logo|wordmark|glyph/i.test([img.className, img.alt, file].join(' '));
    if (!namedIcon && (img.naturalWidth > 512 || img.naturalHeight > 256)) return;
    const outline = () => {
      if (namedIcon || (img.naturalWidth <= 64 && img.naturalHeight <= 64)) {
        img.setAttribute(marker, 'outline');
      }
    };
    if (img.crossOrigin === null && /^https?:/.test(img.currentSrc)
        && new URL(img.currentSrc).origin !== location.origin) {
      outline();
      return;
    }
    try {
      ctx.clearRect(0, 0, sampleSize, sampleSize);
      ctx.drawImage(img, 0, 0, sampleSize, sampleSize);
      if (needsInversion(ctx.getImageData(0, 0, sampleSize, sampleSize).data)
          && !getComputedStyle(img).filter.includes('invert(')) {
        img.setAttribute(marker, 'dark');
      }
    } catch {
      // A cross-origin icon can be displayed even when its pixels cannot be read.
      // Reset the tainted canvas before checking the next image.
      canvas.width = sampleSize;
      outline();
    }
  };

  function onImage(event: Event) {
    if (event.target instanceof HTMLImageElement) check(event.target);
  }
  document.addEventListener('load', onImage, true);
  document.addEventListener('error', onImage, true);
  for (const image of document.images) check(image);
  return () => {
    document.removeEventListener('load', onImage, true);
    document.removeEventListener('error', onImage, true);
    for (const img of document.querySelectorAll(`img[${marker}]`)) img.removeAttribute(marker);
  };
}
