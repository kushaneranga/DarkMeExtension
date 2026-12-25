// These inline backgrounds encode data, so retain the site's original legend.
export function preserveInlineColors(host: string): string[] {
  return host === 'github.com'
    ? ['[data-component="ProgressBar.Item"]', '[class*="languageDot__"]']
    : [];
}

// Some players show a separate cover while buffering or switching clips.
// Restrict the effect to the media layer, keeping captions and buttons separate.
export function videoCSS(host: string): string {
  let cover = '';
  if (/^(?:(?:www|m)\.)?youtube(?:-nocookie)?\.com$/.test(host)) {
    cover = ', .html5-video-player .ytp-cued-thumbnail-overlay-image';
  } else if (host === 'www.instagram.com' || host === 'instagram.com') {
    cover = ', img:has(+ video), video + img';
  }
  return `
    @keyframes darkme-video {
      from, to { filter: grayscale(1); }
    }
    video${cover} {
      animation: darkme-video 0s both !important;
      animation-composition: add !important;
    }
  `;
}

// Some sites distinguish selected controls using only their background color.
// Give those controls a second visible cue when both surfaces become black.
export function siteCSS(host: string): string {
  if (host === 'mail.google.com') {
    return `
      /* Gmail dims these controls until the pointer enters the message row. */
      tr.zA :is(.oZ-jc, .T-Jo, .apU, .T-KT, [role="checkbox"]):not([aria-disabled="true"]),
      tr.zA :is(.T-KT, [aria-label="Not starred"]):not([aria-disabled="true"]) > :is(img, span, div),
      tr.zA :is(.T-KT, [aria-label="Not starred"]):not([aria-disabled="true"])::before,
      tr.zA :is(.T-KT, [aria-label="Not starred"]):not([aria-disabled="true"])::after {
        opacity: 1 !important;
      }
      tr.zA:hover > td { background-color: #202127 !important; }
      tr.zA:is(.x7, [aria-selected="true"]) > td { background-color: #233854 !important; }
      [role="tab"][aria-selected="true"] {
        box-shadow: inset 0 -5px #92c1ff !important;
      }
      [role="navigation"] .aim.ain .TO {
        background-color: #233854 !important;
      }
      :is(header, [role="banner"]) img:is([src*="logo_gmail" i], [src*="gmail_lockup" i]):not([src*="dark" i]) {
        --darkme-correction: invert(1) hue-rotate(180deg);
        animation: darkme-picture 0s both !important;
        animation-composition: add !important;
      }
    `;
  }
  if (host === 'accounts.google.com') {
    // The multicolor Google wordmark is already readable without the image halo.
    return `
      img[data-darkme-icon="outline"][src*="/googlelogo_color_"] {
        --darkme-correction: drop-shadow(0 0 0 transparent);
      }
    `;
  }
  if (host === 'workspace.google.com') {
    return `
      header button[class*="AiSearchTrigger"] svg path:not([fill="none"]) {
        fill: currentColor !important;
      }
    `;
  }
  if (host === 'www.facebook.com' || host === 'facebook.com' ||
      host === 'www.instagram.com' || host === 'instagram.com') {
    const meta = `
      svg[aria-label*="Meta" i] > path:first-of-type {
        fill: #eff3fa !important;
      }
      [role="button"][aria-disabled="true"] > [role="none"]:first-child:has(span) {
        opacity: .73 !important;
      }
    `;
    if (host.endsWith('facebook.com')) {
      // The QR's black modules are painted onto a transparent canvas. Restore
      // the light backing without reading or changing the actual code.
      return meta + `
        [role="img"][aria-label*="QR" i] > canvas {
          background-color: #fff !important;
        }
      `;
    }
    return meta + `
      /* This gradient paints the headline's letters, not the page background. */
      h1 > span.xg7jpbn {
        background-image: linear-gradient(to right, #ff996f, #ff78aa, #f08afa) !important;
      }
    `;
  }
  if (host === 'www.youtube.com' || host === 'youtube.com') {
    return `
      chip-shape .ytChipShapeChip {
        background-color: #22232a !important;
        color: #f5f5fa !important;
      }
      chip-shape button:hover .ytChipShapeChip { background-color: #393943 !important; }
      chip-shape [aria-selected="true"] .ytChipShapeChip {
        background-color: #393154 !important;
        box-shadow: inset 0 0 0 2px #c7afff !important;
      }
      ytd-guide-entry-renderer[active] #endpoint,
      ytd-mini-guide-entry-renderer[is-active] #endpoint {
        background-color: #29243b !important;
        box-shadow: inset 3px 0 #c7afff !important;
      }
      ytd-search-filter-options-dialog-renderer {
        outline: 1px solid #747481;
      }
    `;
  }
  if (host === 'github.com') {
    return `
      [data-tab-item][aria-current="page"]::after,
      [class*="UnderlineItem-"][aria-current="page"]::after,
      .UnderlineNav-item[aria-current="page"]::after {
        background-color: #ff947d !important;
      }
      [data-component="NavList.Item"][aria-current="page"] {
        box-shadow: inset 3px 0 #77baff !important;
        background-color: #162237 !important;
      }
      button[aria-pressed="true"][class*="SegmentedControl"] {
        box-shadow: inset 0 0 0 1px #9acbff !important;
      }
    `;
  }
  if (host === 'www.google.com' || host === 'google.com') {
    return `
      .RNNXgb:has([name="q"]:focus-visible) { outline: 2px solid #c7afff !important; }
      .RNNXgb [name="q"]:focus-visible { outline: none !important; }
      [role="listbox"] li.sbhl,
      [role="listbox"] [role="option"][aria-selected="true"] {
        background-color: #2c293c !important;
        box-shadow: inset 3px 0 #c7afff !important;
      }
    `;
  }
  return '';
}
