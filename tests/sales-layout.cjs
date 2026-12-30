const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const attach = require('./api-fixture.cjs');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    for (const width of [1366, 1024, 768, 393, 384]) {
      const phone = width < 700;
      const p = await browser.newPage({ viewport: { width, height: 850 }, isMobile: phone, hasTouch: phone });
      p.setDefaultTimeout(4500);
      const go = await attach(p);
      async function lookup(id) {
        await p.click('#find-' + id);
        const options = p.locator('.suggestions:visible [role=option]');
        assert.ok(await options.count());
        assert.equal(await options.locator('small').count(), 0);
        await p.keyboard.press('Escape');
      }
      async function layout() {
        const boxes = await p.locator('.salesFields .grid input:visible').evaluateAll(
          els => els.map(el => el.getBoundingClientRect().toJSON()));
        assert.equal(boxes.length, 3);
        const [item, qty, rate] = boxes;
        assert.ok(boxes.every(b => b.left >= 0 && b.right <= width + 1), JSON.stringify(boxes));
        if (phone) assert.ok(item.bottom < qty.top && qty.bottom < rate.top);
        else {
          assert.ok(item.width > qty.width && item.right < qty.left && qty.right < rate.left);
          assert.equal(item.top, qty.top);
          assert.equal(qty.top, rate.top);
        }
      }
      await go('orders');
      await lookup('who');
      await layout();
      await go('out');
      await lookup('who');
      assert.equal(await p.locator('#proc').count(), 1);
      await go('jobs');
      assert.equal(await p.locator('#proc').count(), 1);
      const order = await p.locator('#order').boundingBox();
      const ref = await p.locator('#ref').boundingBox();
      if (!phone) assert.equal(order.y, ref.y);
      await go('sales');
      assert.doesNotMatch(await p.innerText('#body'), /Process|CNC turning/i);
      await p.click('#body button:has-text("without PO")');
      await layout();
      const inputs = p.locator('#extras input[type=number]');
      assert.equal(await inputs.first().inputValue(), '');
      assert.match(await p.innerText('#draft'), /0 items added/);
      await inputs.first().fill('3000');
      await inputs.last().fill('13.25');
      await go('reports');
      await p.evaluate(() => { location.hash = 'sales'; });
      await lookup('partyFilter');
      await p.evaluate(() => {
        const key = Object.keys(sessionStorage).find(k => k.startsWith('ua.draft.1.') && k.includes('sales-invoice'));
        const draft = JSON.parse(sessionStorage.getItem(key));
        draft.extra[0].splice(1, 0, 'Turning');
        sessionStorage.setItem(key, JSON.stringify(draft));
      });
      await go('sales');
      assert.equal(await inputs.first().inputValue(), '3000');
      assert.equal(await inputs.last().inputValue(), '13.25');
      await p.close();
      console.log(width, 'sales layout, lookups, job references and legacy draft passed');
    }
  } finally { await browser.close(); }
})();
