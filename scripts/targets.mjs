export const targets = { chromium: 'Chromium', firefox: 'Firefox', safari: 'Safari' };

export function manifestFor(base, target) {
  if (target === 'safari') {
    // Apple's packager rejects match_about_blank. Keep ordinary web frames.
    return { ...base, content_scripts: base.content_scripts.map(({ match_about_blank, ...script }) => script) };
  }
  if (target !== 'firefox') return base;
  return {
    ...base,
    browser_specific_settings: {
      gecko: {
        id: '{b59b71ed-3107-49a8-b7dd-e201b8fbf3c4}',
        data_collection_permissions: { required: ['none'] },
      },
    },
  };
}
