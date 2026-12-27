// Only the current tab's authenticated workspace is reused. Direct visits still authenticate.
let activeScreen, lifetime;
const routeKeys = new Map(Object.entries(paths).map(([key, path]) => [path, key]));

function showScreen(sync = true) {
  const key = routeKeys.get(location.pathname);
  if (!key || activeScreen?.saving) return location.reload();
  lifetime?.abort();
  lifetime = new AbortController();
  const { signal } = lifetime;
  const scroll = document.querySelector('aside')?.scrollTop || 0;
  for (const name of ['pendingDraft','clearEntryDraft','entryDraftId','attachPartyLookup']) delete window[name];
  document.body.className = '';
  document.body.innerHTML =
    '<header></header><div id="layout"><aside></aside><main></main></div><dialog></dialog>';
  target = location.pathname.split('/')[1];
  if (key === 'home') {
    document.body.className = 'dashboard';
    activeScreen = mountDashboard(signal);
    if (sync && !document.hidden) activeScreen.sync();
    return;
  }
  activeScreen = mountScreen(key, signal);
  const aside = document.querySelector('aside');
  aside.scrollTop = scroll;
  const current = aside.querySelector('.on');
  if (current && current.offsetParent) current.scrollIntoView({ block: 'nearest' });
  if (sync && !document.hidden) activeScreen.sync();
}
function navigateTo(path) {
  if (activeScreen?.saving) return;
  if (!routeKeys.has(path)) return location.assign(path);
  if (path === location.pathname && !location.hash) return;
  history.pushState(null, '', path);
  showScreen();
}
document.addEventListener('click', event => {
  if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target.closest('a[href]');
  if (!link || link.target || link.hasAttribute('download')) return;
  const url = new URL(link.href);
  if (url.origin !== location.origin || url.hash || url.search || !routeKeys.has(url.pathname)) return;
  event.preventDefault();
  navigateTo(url.pathname);
});
window.addEventListener('popstate', () => {
  if (location.pathname !== paths[activeScreen?.key]) showScreen();
});

// A tab switch and a mobile app switch both trigger visibilitychange.
// Focus events also fire for dialogs and file pickers, so don't subscribe to both.
let away = document.hidden;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    away = true;
    activeScreen?.pause();
  } else if (away) {
    away = false;
    activeScreen?.sync();
  }
});

function leaveWorkspace() {
  try { draftStore.clearAll(); } catch { /* Browser storage disabled. */ }
  document.body.replaceChildren();
  location.replace('/');
}
// Never redisplay a frozen workspace before the server validates its session.
window.addEventListener('pagehide', event => {
  if (event.persisted) document.body.hidden = true;
});
window.addEventListener('pageshow', event => {
  if (event.persisted) location.reload();
});

async function endSession() {
  if (!confirm('Sign out and discard unsaved changes in all billing tabs on this browser?')) return;
  try {
    const response = await fetch('/api/session', { method: 'DELETE' });
    if (!response.ok && response.status !== 401) throw Error();
    changesChannel?.postMessage('signed-out');
    leaveWorkspace();
  } catch {
    alert('Sign out failed. Check your connection and try again.');
  }
}


const changesChannel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('ua.saved') : null;
changesChannel?.addEventListener('message', event => {
  if (event.data === 'signed-out') return leaveWorkspace();
  if (!document.hidden && activeScreen?.key === 'home') activeScreen.sync();
});
