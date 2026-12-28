import { build } from 'esbuild';
import { readFileSync, writeFileSync, cpSync, rmSync } from 'node:fs';

await build({
  entryPoints: ['cloudflare/worker.mjs'],
  outfile: '.cloudflare/worker.mjs',
  platform: 'browser',
  conditions: ['workerd'],
  external: ['node:*'],
  format: 'esm',
  target: 'es2022',
  bundle: true,
  minify: true,
});
const assets = '.cloudflare/assets';
rmSync(assets, { recursive: true, force: true });
cpSync('dist', assets, { recursive: true });
const headers = [...readFileSync('netlify.toml','utf8').split('[headers.values]')[1]
  .matchAll(/^ +([\w-]+) = "([^"]+)"$/gm)].map(([, name, value]) => '  ' + name + ': ' + value);
if (headers.length !== 4) throw Error('Review static header configuration');
writeFileSync(assets + '/_headers', ['/*', ...headers, ''].join('\n'));

// Label the preview without changing the Netlify build or printed documents.
const login = assets + '/session.js';
writeFileSync(login, readFileSync(login, 'utf8').replace(
  "const form = document.querySelector('form');",
  "document.querySelector('h1').textContent = 'Read-only preview';\nconst form = document.querySelector('form');"
));
const css = assets + '/application.css';
writeFileSync(css, readFileSync(css, 'utf8') + `
@media screen {
  body > header::after {
    content: "Read only";
    position: absolute;
    top: 0;
    right: 0;
    background: #ffe49b;
    color: #342204;
    font: bold 11px/14px system-ui;
    padding: 0 6px;
    border-bottom-left-radius: 5px;
    pointer-events: none;
  }
}
`);
