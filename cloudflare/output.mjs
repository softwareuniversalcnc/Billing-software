import { mkdir, copyFile } from 'node:fs/promises';
import { bindings } from 'cf/config';
import {
  cleanBuildOutputDir, getWorkerBundleDir, writeAssets, writeRootConfig, writeWorkerConfig
} from '@cloudflare/build-output-utils';

const root = process.cwd();
await cleanBuildOutputDir(root);
await writeRootConfig({
  root, settings: { accountId: '156eb443435e896f131694a2e4915c26' },
  buildContext: { isPreview: false }
});
const bundle = getWorkerBundleDir(root);
await mkdir(bundle, { recursive: true });
await copyFile('.cloudflare/worker.mjs', bundle + '/worker.mjs');
await writeAssets({ root, sourceDirectory: root + '/.cloudflare/assets' });
await writeWorkerConfig({
  root,
  config: {
    name: 'universal-cnc-staging',
    compatibilityDate: '2026-12-01',
    compatibilityFlags: ['nodejs_compat'],
    workersDev: true, previewUrls: false,
    assets: { htmlHandling: 'auto-trailing-slash', runWorkerFirst: ['/api/*'] },
    env: {
      ASSETS: bindings.assets(),
      LOGIN_LIMIT: bindings.rateLimit({ namespace: '1011', simple: { limit: 5, period: 60 } }),
      TURSO_DATABASE_URL: bindings.text('libsql://universal-cnc-prod-softwareuniversalcnc.aws-ap-south-1.turso.io'),
      TURSO_AUTH_TOKEN: bindings.secret(),
      ADMIN_PASSWORD: bindings.secret()
    }
  },
  manifest: { type: 'complete', mainModule: 'worker.mjs', modules: { 'worker.mjs': {type:'esm'} } }
});
