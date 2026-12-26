const form = document.querySelector('form');
const message = document.querySelector('[role=status]');
const retry = document.querySelector('#retry');
const routes = new Set(SCREEN_PATHS);
const target = location.pathname.split('/')[1];
retry.onclick = () => location.reload();

async function connect(credentials) {
  const button = form.querySelector('button');
  button.disabled = true;
  try {
    const response = await fetch('/api/session', {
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
        'Admin sign-in needs a password. Set ADMIN_PASSWORD in Netlify to at least 16 characters and redeploy.';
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
      form.hidden = false;
      message.textContent = credentials ? 'Check your username and password.' : '';
      form.elements.password.value = '';
      return;
    }
    if (!response.ok || (await response.json()).authenticated !== true) throw Error();
    if (!routes.has(target)) return location.replace('/sales-invoice/');
    const result = await fetch('/api/workspace', { cache: 'no-store', signal: AbortSignal.timeout(15000) });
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
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = '/application.css';
    await new Promise((resolve, reject) => {
      css.onload = resolve;
      css.onerror = reject;
      document.head.append(css);
    });
    document.querySelector('link[href="/styles.css"]').remove();
    document.body.innerHTML =
      '<header></header><div id="layout"><aside></aside><main></main></div><dialog></dialog>';
    for (const path of [
      'vendor/html2canvas.min',
      'vendor/jspdf.umd.min',
      ...(target === 'reports' ? ['vendor/jszip.min'] : []),
      target + '/screen',
    ]) {
      await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = '/' + path + '.js';
        script.onload = resolve;
        script.onerror = reject;
        document.body.append(script);
      });
    }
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
    button.disabled = false;
  }
}
form.onsubmit = (event) => {
  event.preventDefault();
  message.textContent = 'Signing in…';
  connect(Object.fromEntries(new FormData(form)));
};
connect();
