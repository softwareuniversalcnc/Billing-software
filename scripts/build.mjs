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
  source('session.js').replace('SCREEN_PATHS', JSON.stringify(screens.map((s) => s.path))),
);
write(
  'dist/application.css',
  combine(['workspace', 'documents', 'responsive', 'filters', 'reports', 'limits'], 'css'),
);
for (const { key, path, title } of screens) {
  const root = 'dist/' + path;
  mkdirSync(root);
  write(root + '/index.html', html.replace('· Billing', '· ' + title));
  const js = [
    'const k=' +
      JSON.stringify(key) +
      ',pages=' +
      JSON.stringify(pages) +
      ',route=key=>(' +
      JSON.stringify(paths) +
      ')[key]',
    combine(['records', 'workspace', 'documents', 'printing', 'unused-material', 'limits', 'actions'], 'js'),
    key === 'reports' ? "document.body.classList.add('reporting')" : '',
    key === 'settings'
      ? source('settings.js')
      : key === 'reports'
        ? combine(['filters', 'reports'], 'js')
        : "if(master&&!one('opening'))masters();else start()",
    key === 'reports' ? '' : source('drafts.js'),
    source('responsive.js'),
    key === 'reports' || key === 'settings' ? '' : source('filters.js'),
  ].join('\n;\n');
  new Script(js, { filename: path });
  write(root + '/screen.js', js);
}
