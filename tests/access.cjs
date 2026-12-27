const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const attach = require('./api-fixture.cjs');
const screens = require('../src/screens.json');
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  try {
    for (const width of [1280, 393, 384]) {
      const p = await b.newPage({ viewport: { width, height: 850 } });
      p.setDefaultTimeout(3500);
      const errors = [];
      p.on('pageerror', (e) => errors.push(e.message));
      p.on('console', (m) => {
        if (m.text().includes('Content Security Policy')) errors.push(m.text());
      });
      const go = await attach(p);
      let status = 404;
      await p.route('**/api/session', (route) =>
        route.fulfill({ status, json: { authenticated: status === 200 } }),
      );
      await p.route('**/api/workspace', (route) =>
        route.fulfill({
          json: {
            revision: 0,
            data: {
              customers: [],
              suppliers: [],
              items: [],
              process: [],
              sources: [],
              log: [],
              used: {},
              gst: 18,
            },
          },
        }),
      );
      await p.goto('https://billing.test/');
      await p.waitForSelector('#retry');
      assert(await p.locator('form').isHidden());
      status = 401;
      await p.click('#retry');
      await p.waitForSelector('form');
      await p.fill('[name=username]', 'admin');
      const password = p.locator('[name=password]');
      await password.fill('invalid');
      await p.getByRole('button', {name:'Show password'}).click();
      assert.equal(await password.getAttribute('type'), 'text');
      await p.getByRole('button', {name:'Hide password'}).click();
      assert.equal(await password.getAttribute('type'), 'password');
      await p.click('#reveal');
      await p.click('form [type=submit]');
      await p.waitForSelector('text=Check your username');
      assert.equal(await password.inputValue(), '');
      assert.equal(await password.getAttribute('type'), 'password');
      status = 200;
      await p.fill('[name=password]', 'test-fixture');
      await p.click('form [type=submit]');
      await p.waitForSelector('#overview');
      assert.deepEqual(await p.locator('.metric strong').allTextContents(), Array(4).fill('₹0'));
      const requests = [];
      p.on('request', req => requests.push(new URL(req.url()).pathname));
      for (const screen of screens) {
        await go(screen.key);
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), screen.key);
      }
      assert.equal(requests.filter(path => path === '/api/session').length, 0);
      assert.equal(requests.filter(path => path === '/api/workspace').length, screens.length);
      assert(!requests.some(path => /html2canvas|jspdf/.test(path)));
      assert.deepEqual(errors, []);
      console.log(width, 'sign-in and empty workspace passed');
      await p.close();
    }
  } finally {
    await b.close();
  }
})();
