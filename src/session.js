const form = document.querySelector('form');
const message = document.querySelector('[role=status]');
const retry = document.querySelector('#retry');
const loginPassword = form.elements.password;
const revealButton = form.querySelector('#reveal');
const capsHint = form.querySelector('#caps');
function revealPassword(show) {
  loginPassword.type = show ? 'text' : 'password';
  revealButton.title = show ? 'Hide password' : 'Show password';
  revealButton.setAttribute('aria-label', revealButton.title);
}
revealButton.onclick = () => revealPassword(loginPassword.type === 'password');
for (const event of ['keydown', 'keyup']) {
  loginPassword.addEventListener(event, e => { capsHint.hidden = !e.getModifierState('CapsLock'); });
}
loginPassword.onblur = () => { capsHint.hidden = true; };
document.addEventListener('visibilitychange', () => {
  if (document.hidden && form.isConnected) revealPassword(false);
});
const routes = new Set(SCREEN_PATHS);
let target = location.pathname.split('/')[1];
retry.onclick = () => location.reload();

const onScreen = routes.has(target);
const draftPrefix = 'ua.draft.1.';
const draftStore = {
  read: (path = target) => JSON.parse(sessionStorage.getItem(draftPrefix + path)),
  write: (draft) => sessionStorage.setItem(draftPrefix + target, JSON.stringify(draft)),
  clear: () => sessionStorage.removeItem(draftPrefix + target),
  clearAll() {
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith(draftPrefix)) sessionStorage.removeItem(key);
    }
  },
};
function loadScript(path) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = '/' + path + '.js';
    script.onload = resolve;
    script.onerror = reject;
    document.body.append(script);
  });
}
if (onScreen) {
  for (const href of ['/application.css', '/application.js']) {
    const link = document.createElement('link');
    link.rel = 'preload';
    link.as = href.endsWith('.css') ? 'style' : 'script';
    link.href = href;
    document.head.append(link);
  }
}
async function connect(credentials) {
  const button = form.querySelector('[type=submit]');
  if (credentials) {
    revealPassword(false);
    button.querySelector('span').textContent = 'Signing in…';
  }
  revealButton.disabled = true;
  button.disabled = true;
  document.body.classList.add('loading');
  try {
    const direct = onScreen && !credentials;
    const response = await fetch(direct ? '/api/workspace' : '/api/session', {
      method: credentials ? 'POST' : 'GET',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: credentials && JSON.stringify(credentials),
      signal: AbortSignal.timeout(15000),
    });
    if (response.status === 429) {
      message.textContent = 'Too many attempts. Try again in 10 minutes.';
      return;
    }
    if (response.status === 503 && (await response.json()).error === 'setup') {
      form.hidden = true;
      message.textContent =
        'Sign-in is unavailable. Please contact your administrator.';
      retry.hidden = false;
      return;
    }
    if (response.status === 404) {
      form.hidden = true;
      message.textContent = 'The billing service has not been connected yet. Contact your administrator.';
      retry.hidden = false;
      return;
    }
    if (response.status === 401) {
      document.querySelector('h1').hidden = false;
      form.hidden = false;
      message.textContent = credentials ? 'Check your username and password.' : '';
      if (credentials) {
        loginPassword.value = '';
        loginPassword.focus();
      }
      return;
    }
    if (!response.ok || (!direct && (await response.json()).authenticated !== true)) throw Error();
    if (!routes.has(target)) return location.replace('/dashboard/');
    const result = direct ? response : await fetch('/api/workspace', { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    if (!result.ok) throw Error();
    const { data, revision } = await result.json();
    if (
      revision == null ||
      !data ||
      !['items', 'customers', 'suppliers', 'process', 'log', 'sources'].every((key) =>
        Array.isArray(data[key]),
      ) ||
      !data.used
    )
      throw Error();
    window.billingState = { data, revision };
    window.lastRead = Date.now();
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = '/application.css';
    css.media = 'print';
    await Promise.all([
      loadScript('application'),
      new Promise((resolve, reject) => {
        css.onload = resolve;
        css.onerror = reject;
        document.head.append(css);
      }),
    ]);
    css.media = 'all';
    document.querySelector('link[href="/styles.css"]').remove();
    showScreen(false);
  } catch {
    if (!message.isConnected) {
      document.body.textContent = 'The billing screen could not load. Refresh to try again.';
      return;
    }
    form.hidden = true;
    message.textContent =
      'Billing is unavailable. Check your connection or ask the administrator to check the server setup.';
    retry.hidden = false;
  } finally {
    document.body.classList.remove('loading');
    button.disabled = false;
    button.querySelector('span').textContent = 'Sign in';
    revealButton.disabled = false;
  }
}
form.onsubmit = (event) => {
  event.preventDefault();
  message.textContent = 'Signing in…';
  connect(Object.fromEntries(new FormData(form)));
};
connect();
