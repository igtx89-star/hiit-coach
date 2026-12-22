// Installing and offline use. The app itself runs without this file.
{
const button = document.getElementById('install');
let offer = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; button.hidden = false; });
addEventListener('appinstalled', () => { offer = null; button.hidden = true; });
button.onclick = async () => { const e = offer; offer = null; button.hidden = true; await e?.prompt(); };

// Ask the browser not to clear the training log when space runs low.
navigator.storage?.persist?.().catch(() => {});

addEventListener('load', async () => {
  if (!navigator.serviceWorker) return;
  try {
    await navigator.serviceWorker.register('sw.js');
    // The page has all its files by now, so the stored copy can be refreshed without mixing versions.
    (await navigator.serviceWorker.ready).active.postMessage('refresh');
  } catch (e) { console.warn('Offline-Modus nicht verfügbar', e); }
});
}
