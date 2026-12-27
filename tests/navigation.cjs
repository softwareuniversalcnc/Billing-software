const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const attach = require('./api-fixture.cjs');

(async () => {
  const browser = await chromium.launch({channel: 'chrome'});
  try {
    for (const width of [1280, 393, 384]) {
      const phone = width < 700;
      const p = await browser.newPage({viewport: {width, height: 850}, isMobile: phone, hasTouch: phone});
      p.setDefaultTimeout(4000);
      const errors = [];
      p.on('pageerror', e => errors.push(e.message));
      const go = await attach(p);
      for (const key of ['jobs','out','purchase','store','orders']) {
        await go(key);
        const layout = await p.locator('#entry').evaluate(entry => {
          const rect = el => el.getBoundingClientRect();
          const button = rect(entry.querySelector('[data-action^="addLine"]'));
          const unit = rect(entry.querySelector('#unit'));
          const fields = [...entry.querySelectorAll('.grid input, .grid select')].filter(el => rect(el).width);
          const above = entry.querySelector('.massGrid') || entry.querySelector('.grid');
          return {
            gap: button.top - rect(above).bottom,
            offset: Math.abs(button.right - rect(entry).right),
            centres: Math.abs(button.top + button.height/2 - unit.top - unit.height/2),
            heights: [...new Set(fields.map(el => rect(el).height))],
          };
        });
        assert(layout.gap >= 12 && layout.offset <= 1 && layout.centres <= 1,
          JSON.stringify({width, page:key, layout}));
        assert.equal(layout.heights.length, 1, key);
      }
      await p.fill('#po', 'PO-325');
      let documents = 0;
      p.on('request', r => { if (r.resourceType() === 'document') documents++; });
      let release;
      const held = new Promise(resolve => { release = resolve; });
      const state = await p.evaluate(() => structuredClone(window.billingState));
      state.revision++;
      await p.route('**/api/workspace?since=*', async route => {
        await held;
        await route.fulfill({json: state});
      }, { times: 1 });
      const menu = async (key, path) => {
        if (phone) await p.selectOption('#phoneHead select', key);
        else await p.click('aside a[href="/' + path + '/"]');
      };
      await menu('sales', 'sales-invoice');
      assert.equal(new URL(p.url()).pathname, '/sales-invoice/');
      await p.fill('#b0', '21');
      await p.waitForSelector('body.syncing');
      assert.equal(await p.locator('input[name=password]').count(), 0);
      release();
      await p.waitForSelector('body.syncing', {state:'detached'});
      assert.equal(await p.inputValue('#b0'), '21');
      await p.goBack();
      assert.equal(await p.inputValue('#po'), 'PO-325');
      await p.goForward();
      assert.equal(await p.inputValue('#b0'), '21');
      const tab = async (key, text) => phone
        ? p.locator('#phoneBar button').filter({hasText:text}).click()
        : p.click('nav a[href="/' + key + '/"]');
      await tab('reports', 'Reports');
      await p.waitForSelector('#query');
      await tab('settings', 'Settings');
      await p.fill('#co0', 'Office');
      await tab('items', 'Masters');
      await p.fill('#f0', 'Turned part');
      await tab('sales-invoice', 'Entries');
      assert.equal(await p.inputValue('#b0'), '21');
      for (let i = 0; i < 3; i++) {
        await menu('jobs', 'job-orders');
        await menu('sales', 'sales-invoice');
      }
      await p.click('#body button:has-text("without PO")');
      assert.equal(await p.locator('.extra').count(), 1);
      assert.equal(documents, 0);
      assert.deepEqual(errors, []);
      console.log(width, 'menu switching without reload, delayed update, drafts and history passed');
      await p.close();
    }
  } finally {
    await browser.close();
  }
})();
