const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const attach = require('./api-fixture.cjs');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    for (const width of [1280, 393, 384]) {
      const p = await browser.newPage({ viewport: { width, height: 850 } });
      p.setDefaultTimeout(4500);
      const go = await attach(p);
      p.on('dialog', dialog => dialog.accept());
      await go('customers');
      await p.fill('#f0', 'Unfinished customer');
      await go('sales');
      await p.fill('#b0', '12');
      await p.click('#t0');
      await p.click('#taxPanel [data-action^=toggleAmounts]');
      await p.fill('#tax0', '56');
      await p.locator('form details summary').click();
      await p.fill('#ship', 'Warehouse 4');
      await go('customers');
      assert.equal(await p.inputValue('#f0'), 'Unfinished customer');
      await go('sales');
      assert.equal(await p.inputValue('#ship'), 'Warehouse 4');
      assert.equal(await p.inputValue('#b0'), '12');
      assert.equal(await p.inputValue('#tax0'), '56');
      assert.equal(await p.getAttribute('#tax0', 'data-fixed'), 'yes');
      await p.locator('form footer button').first().click();
      await go('sales');
      assert.equal(await p.inputValue('#b0'), '');
      await go('invoice');
      await p.check('#dc0');
      await p.fill('#rate0', '5');
      const state = await p.evaluate(() => structuredClone(window.billingState));
      const old = state.data.sources.find(x => x.k === 'invoice' && !state.data.used[x.key]);
      state.data.sources.unshift({ ...old, key: 'new-line', originId: 'new-id', ref: 'DC-0099' });
      state.revision++;
      let offline = false;
      await p.route('**/api/workspace', route => offline ? route.abort() : route.fulfill({ json: state }));
      await p.click('#refreshPending');
      await p.waitForSelector('#pendingStatus:has-text("1 new")');
      assert(await p.isChecked('#dc1'));
      assert.equal(await p.inputValue('#rate0'), '5');
      offline = true;
      await p.click('#refreshPending');
      await p.waitForSelector('#pendingStatus:has-text("Could not refresh")');
      assert(await p.isChecked('#dc1'));
      offline = false;
      state.data.used[old.key] = old.q;
      state.revision++;
      await p.click('#refreshPending');
      await p.waitForSelector('#pendingStatus:has-text("No longer pending")');
      assert.equal(await p.evaluate(() => picked.length), 0);
      await p.unroute('**/api/workspace');
      for (const key of ['sales', 'delivery', 'returns', 'incoming', 'collection', 'payment']) {
        await go(key);
        if (key === 'incoming') {
          await p.fill('#b0', '3');
          await p.fill('#labour0', '20');
          await p.click('#t0');
        } else if (['collection','payment'].includes(key)) {
          await p.check('#c0');
          await p.fill('#a0', '5');
        } else {
          await p.fill('#b0', '3');
          await p.click('#t0');
        }
        const before = await p.evaluate(() => picked);
        const updated = await p.evaluate(() => {
          const state = structuredClone(window.billingState);
          if (['delivery','returns'].includes(src[0].k)) {
            const job = state.data.log.find(r => r.id === src[0].originId);
            state.data.log.unshift({...job,id:'new-id'});
            if (src[0].k === 'returns') {
              const line = state.data.sources.find(x => x.originId === job.id && x.k === 'delivery');
              state.data.sources.unshift({...line,key:'new-delivery',originId:'new-id'});
              state.data.used['new-delivery'] = 50;
            }
          }
          state.data.sources.unshift({ ...src[0], key: 'new-line', originId: 'new-id', ref: src[0].ref });
          state.revision++;
          return state;
        });
        await p.route('**/api/workspace', route => route.fulfill({ json: updated }));
        await p.click('#refreshPending');
        await p.waitForSelector('#pendingStatus:has-text("1 new")');
        assert.deepEqual(await p.evaluate(() => picked), before, key);
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), key);
        await p.unroute('**/api/workspace');
      }
      await go('reports');
      await p.fill('#query','Kaveri');
      await p.click('#refreshReport');
      await p.waitForSelector('#refreshReport:has-text("Updated")');
      assert.equal(await p.inputValue('#query'), 'Kaveri');
      await go('settings');
      assert.match(await p.innerText('.dbStatus'), /Turso connected/);
      await p.fill('#co0', 'Office draft');
      await go('settings');
      assert.equal(await p.inputValue('#co0'), 'Office draft');
      await p.evaluate(() => signOut());
      await p.waitForURL('**/dashboard/');
      assert.equal(await p.evaluate(() => Object.keys(sessionStorage).filter(key => key.startsWith('ua.draft.')).length), 0);
      console.log(width, 'draft navigation, clear and sign out passed');
      await p.close();
    }
  } finally {
    await browser.close();
  }
})();
