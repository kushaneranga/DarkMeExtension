import { extensionAPI } from './browser';
export interface Settings {
  enabled: boolean;
  appearance: 'black' | 'soft';
  grayscale: boolean;
  grayscaleVideos: boolean;
  siteEnabled: boolean;
}

export function getHost(address?: string): string {
  if (!address) return '';
  try {
    const url = new URL(address);
    return ['https:', 'http:'].includes(url.protocol) ? url.hostname : '';
  } catch {
    return '';
  }
}

function exceptionKey(host: string) {
  return 'excluded:' + host;
}

export async function saveSetting<K extends keyof Settings>(
  host: string, key: K, value: Settings[K],
): Promise<void> {
  if (key === 'siteEnabled') {
    if (!host) return;
    if (value) await extensionAPI.storage.local.remove(exceptionKey(host));
    else await extensionAPI.storage.local.set({ [exceptionKey(host)]: true });
  } else {
    await extensionAPI.storage.local.set({ [key]: value });
  }
}

// Subscribe before the first read. Discard stale reads when a second tab changes a setting.
export function watchSettings(host: string, render: (state: Settings) => void, onError: () => void) {
  const excluded = exceptionKey(host);
  const keys = ['enabled', 'appearance', 'grayscale', 'grayscaleVideos', excluded];
  let revision = 0;
  async function refresh() {
    const request = ++revision;
    try {
      const data = await extensionAPI.storage.local.get(keys);
      if (request !== revision) return;
      render({
        enabled: data.enabled !== false,
        appearance: data.appearance === 'soft' ? 'soft' : 'black',
        grayscale: data.grayscale === true,
        grayscaleVideos: data.grayscaleVideos === true,
        siteEnabled: data[excluded] !== true,
      });
    } catch (error) {
      console.error('DarkMe could not apply preferences', error);
      onError();
    }
  }
  extensionAPI.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && keys.some(key => key in changes)) void refresh();
  });
  void refresh();
}
