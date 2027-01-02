const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const screens = require('../src/screens.json');
const policy = fs
  .readFileSync(path.join(root, 'netlify.toml'), 'utf8')
  .match(/Content-Security-Policy = "(.+)"/)[1];
// Exercise public deployed assets with the same isolated API as local tests.
const assets = new Map();
async function deployedAsset(file, pathname) {
  const url = new URL('https://universal-cnc.softwareuniversalcnc.workers.dev');
  url.pathname = pathname;
  const res = await fetch(url, {redirect:'error',headers:{'Cache-Control':'no-cache'}});
  const body = Buffer.from(await res.arrayBuffer());
  if (!res.ok || !body.equals(fs.readFileSync(file))) throw Error('Production asset mismatch '+pathname);
  return {body,contentType:res.headers.get('content-type'),headers:{'Content-Security-Policy':res.headers.get('content-security-policy')||policy}};
}
module.exports = async (page, sharedBackend) => {
  // Keep the existing browser assertions scoped to the currently mounted screen.
  await page.addInitScript(() => {
    for (const key of ['d','src','picked','party','total','revision','types','mode','model','excel','signOut']) {
      Object.defineProperty(window, key, { configurable: true, get: () => activeScreen.state[key] });
    }
  });
  let revision = 1;
  const data = Function(
    fs.readFileSync(path.join(root, 'mockups/example.js'), 'utf8') + ';return sampleRecords()',
  )();
  const backend = sharedBackend || (process.argv.includes('--database') ? await require('./db-fixture.cjs')(data, page) : null);
  await page.route('https://billing.test/**', (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (backend && url.pathname.startsWith('/api/')) return backend(route);
    if (url.pathname === '/api/session') return route.fulfill({ json: { authenticated: true } });
    if (url.pathname === '/api/workspace') {
      if (req.method() === 'PATCH') {
        const input = req.postDataJSON();
        if (input.revision !== revision) return route.fulfill({ status: 409 });
        for (const [key, value] of Object.entries(input.changes)) {
          if (key === 'log' || key === 'sources') {
            const id = key === 'log' ? 'id' : 'key';
            const replaced = new Set([...value.remove, ...value.upsert.map((v) => v[id])]);
            data[key] = [...value.upsert, ...data[key].filter((v) => !replaced.has(v[id]))];
          } else data[key] = value;
        }
        revision++;
      }
      return route.fulfill({ json: { data, revision } });
    }
    const file = path.join(root, 'dist', url.pathname + (url.pathname.endsWith('/') ? 'index.html' : ''));
    if (process.argv.includes('--deployed-ui')) {
      if (req.method() !== 'GET' || url.pathname.startsWith('/api/') || !fs.existsSync(file)) return route.abort();
      if (!assets.has(file)) assets.set(file,deployedAsset(file,url.pathname));
      return assets.get(file).then(response=>route.fulfill(response));
    }
    return route.fulfill({ path: file, headers: { 'Content-Security-Policy': policy } });
  });
  const go = async (key) => {
    await page.goto('https://billing.test/' + screens.find((s) => s.key === key).path + '/');
    await page.waitForFunction(() => !!document.querySelector('#phoneBar'));
  };
  go.backend = backend;
  return go;
};
