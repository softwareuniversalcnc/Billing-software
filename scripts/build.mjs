import { readFileSync as read, writeFileSync as write, mkdirSync, cpSync, rmSync } from 'node:fs';
import { Script } from 'node:vm';
const source = (file) => read('src/' + file, 'utf8');
const screens = JSON.parse(source('screens.json'));
const paths = Object.fromEntries(screens.map((s) => [s.key, '/' + s.path + '/']));
const pages = screens.map((s) => [s.key, s.title, s.group, s.description].join('|'));
const combine = (files, ext) =>
  files.map((name) => source(name + '.' + ext)).join(ext === 'js' ? '\n;\n' : '\n');
const html = source('index.html');
rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');
cpSync('public', 'dist', { recursive: true });
write('dist/index.html', html);
write(
  'dist/session.js',
  source('print-settings.js') + source('session.js').replace('SCREEN_PATHS', JSON.stringify(screens.map((s) => s.path))),
);
write(
  'dist/application.css',
  combine(['workspace', 'documents', 'responsive', 'filters', 'reports', 'limits', 'typography', 'dashboard', 'industrial', 'print-layout'], 'css'),
);
for (const { path, title } of screens) {
  const root = 'dist/' + path;
  mkdirSync(root);
  write(root + '/index.html', html.replace('· Billing', '· ' + title));
}
const app = [
  'const pages = ' + JSON.stringify(pages) + ', paths = ' + JSON.stringify(paths),
  source('materials.mjs').replaceAll('export function', 'function'),
  source('job-update.mjs').replace('export function', 'function'),
  source('navigation.js'),
  source('dashboard.js'),
  'function mountScreen(k, signal) {',
  source('numbering.mjs').replace('export function', 'function'),
  'const route = key => paths[key]',
  combine(['records', 'workspace', 'documents', 'job-status', 'printing', 'print-layout', 'cheque', 'unused-material', 'limits', 'actions'], 'js'),
  "if (k === 'reports') document.body.classList.add('reporting')",
  'function setupFilters() {' + source('filters.js') + '\n}',
  "if (k === 'reports') setupFilters()",
  combine(['reports', 'settings'], 'js'),
  "if (!one('settings','reports')) { if(master&&!one('opening')) masters(); else start() }",
  "if (k !== 'reports') {" + source('drafts.js') + '\n}',
  source('responsive.js'),
  "if (!one('reports','settings')) setupFilters()",
  source('screen-state.js'),
  '}',
].join('\n;\n');
new Script(app, { filename: 'application.js' });
write('dist/application.js', app);
