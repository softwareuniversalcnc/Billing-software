const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const attach = require('./api-fixture.cjs');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    for (const width of [1280, 393, 384]) {
      const phone = width < 700;
      const p = await browser.newPage({
        viewport: { width, height: 850 }, isMobile: phone, hasTouch: phone,
      });
      p.setDefaultTimeout(4000);
      const errors = [];
      p.on('pageerror', e => errors.push(e.message));
      const go = await attach(p);
      // Headless tabs can all stay visible. Simulate the visibility events sent by browsers.
      const visibility = hidden => p.evaluate(value => {
        Object.defineProperty(document, 'hidden', { configurable: true, value });
        document.dispatchEvent(new Event('visibilitychange'));
      }, hidden);
      const checkButton = async () => {
        const button = p.locator('.quietRefresh');
        const rect = await button.boundingBox();
        assert(rect && rect.height >= (phone ? 44 : 36) && rect.x + rect.width <= width);
        assert.equal(await button.innerText(), 'Refresh');
        assert(await p.evaluate(() => {
          const group = document.querySelector('.refreshHeading');
          return group.firstElementChild.getBoundingClientRect().right <=
            group.lastElementChild.getBoundingClientRect().left;
        }));
      };
      await go('invoice');
      await checkButton();
      let requests = 0;
      const latest = await p.evaluate(() => structuredClone(window.billingState));
      const addDC = id => {
        const dc = latest.data.sources.find(x => x.k === 'invoice' && !latest.data.used[x.key]);
        latest.data.sources.unshift({ ...dc, key: id, originId: id, ref: id });
        latest.revision++;
      };
      await p.route('**/api/workspace?since=*', route => {
        requests++;
        return route.fulfill({ json: latest });
      });
      addDC('DC-0097');
      await visibility(true);
      assert.equal(requests, 0);
      await visibility(false);
      await visibility(false);
      await p.waitForSelector('#body :text("DC-0097")');
      assert.equal(requests, 1);
      await p.check('#dc0');
      await p.fill('#discount', '3');
      addDC('DC-0098');
      await visibility(true);
      await visibility(false);
      await p.waitForSelector('#pendingStatus:has-text("New records")');
      assert.equal(requests, 2);
      assert.equal(await p.inputValue('#discount'), '3');
      assert.equal(await p.evaluate(() => picked[0].originId), 'DC-0097');
      await p.route('**/api/workspace', route => route.fulfill({ json: latest }), { times: 1 });
      await p.click('#refreshPending');
      await p.waitForSelector('#pendingStatus:has-text("1 new")');
      assert(await p.isChecked('#dc1'));
      for (const key of ['sales','returns','delivery','incoming','collection','payment','reports']) {
        await go(key);
        await checkButton();
      }
      await p.fill('#query', 'Kaveri');
      await p.locator('#query').blur();
      await visibility(true);
      await visibility(false);
      await p.waitForSelector('#refreshReport:has-text("Updated")');
      assert.equal(await p.inputValue('#query'), 'Kaveri');
      assert.equal(requests, 3);
      assert.deepEqual(errors, []);
      console.log(width, 'tab return, draft protection, filters and refresh button layout passed');
      await p.close();
    }
  } finally {
    await browser.close();
  }
})();
