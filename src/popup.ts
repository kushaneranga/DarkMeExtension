import { extensionAPI } from './browser';
import { saveSetting, watchSettings, type Settings } from './settings';

const enabled = document.querySelector<HTMLInputElement>('#enabled')!;
const grayscale = document.querySelector<HTMLInputElement>('#grayscale')!;
const grayscaleVideos = document.querySelector<HTMLInputElement>('#grayscaleVideos')!;
const siteEnabled = document.querySelector<HTMLInputElement>('#siteEnabled')!;
const appearance = document.querySelector<HTMLFieldSetElement>('#appearance')!;
const options = appearance.querySelectorAll<HTMLInputElement>('input');
const hostLabel = document.querySelector<HTMLElement>('#host')!;
const detail = document.querySelector<HTMLElement>('#site-detail')!;
const error = document.querySelector<HTMLElement>('#error')!;

function showError() {
  error.hidden = false;
}

async function init() {
  const [tab] = await extensionAPI.tabs.query({ active: true, currentWindow: true });
  const host: string = tab?.id == null ? '' :
    await extensionAPI.tabs.sendMessage(tab.id, 'darkme:host', { frameId: 0 }).catch(() => '');
  const supported = Boolean(host);

  if (host) hostLabel.textContent = hostLabel.title = host;
  if (!supported) {
    detail.textContent = 'Unavailable on this page';
    siteEnabled.hidden = true;
  }

  function render(state: Settings) {
    enabled.checked = state.enabled;
    grayscale.checked = state.grayscale;
    grayscaleVideos.checked = state.grayscaleVideos;
    siteEnabled.checked = supported && state.siteEnabled && state.enabled;
    for (const radio of options) radio.checked = radio.value === state.appearance;
    enabled.disabled = grayscale.disabled = grayscaleVideos.disabled = appearance.disabled = false;
    siteEnabled.disabled = !supported || !state.enabled;
    document.body.classList.toggle('off', !state.enabled);
    document.body.classList.toggle('gray', state.grayscale);
    if (supported) {
      detail.textContent = state.enabled ? 'Use DarkMe on this site' : 'Dark mode is off globally';
    }
  }

  function save<K extends keyof Settings>(key: K, value: Settings[K]) {
    error.hidden = true;
    void saveSetting(host, key, value).catch(showError);
  }

  const switches = { enabled, grayscale, grayscaleVideos, siteEnabled };
  for (const key of Object.keys(switches) as (keyof typeof switches)[]) {
    const control = switches[key];
    control.onchange = () => save(key, control.checked);
  }
  for (const radio of options) {
    radio.onchange = () => save('appearance', radio.value === 'black' ? 'black' : 'soft');
  }
  watchSettings(host, render, showError);
}

void init().catch(showError);
