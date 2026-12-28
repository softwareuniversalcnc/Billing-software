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
  plugins: [{
    name: 'exclude-netlify-handler',
    setup(builder) {
      builder.onLoad({ filter: /database[\\/]api\.mjs$/ }, ({path}) => {
        const parts = readFileSync(path, 'utf8').split('export const handle = createApi(');
        if (parts.length !== 2) throw Error('Review API entry point');
        return { contents: parts[0], loader: 'js' };
      });
    },
  }],
});
const assets = '.cloudflare/assets';
rmSync(assets, { recursive: true, force: true });
cpSync('dist', assets, { recursive: true });
const headers = [...readFileSync('netlify.toml','utf8').split('[headers.values]')[1]
  .matchAll(/^ +([\w-]+) = "([^"]+)"$/gm)].map(([, name, value]) => '  ' + name + ': ' + value);
if (headers.length !== 4) throw Error('Review static header configuration');
writeFileSync(assets + '/_headers', ['/*', ...headers, ''].join('\n'));
