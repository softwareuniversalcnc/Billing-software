const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const attach = require('./api-fixture.cjs');

(async () => {
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const errors = [];
    const screen = async width => {
      const page = await browser.newPage({viewport:{width,height:width===384?832:852}, isMobile:width<700,hasTouch:width<700});
      page.setDefaultTimeout(4500);
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => { if (page.url().endsWith('/dashboard/') && /Content Security Policy/.test(m.text())) errors.push(m.text()); });
      await page.clock.setFixedTime(new Date(2026,11,27,12));
      return page;
    };
    const desktop = await screen(1280);
    const go = await attach(desktop);
    await go('home');
    for (const width of [1280,393,384]) {
      await desktop.setViewportSize({width,height:width===384?832:852});
      assert.deepEqual(await desktop.locator('.metric strong').allTextContents(), ['₹97,161','₹3,717','₹1,01,661','₹3,817']);
      assert.equal(await desktop.innerText('.unbilled strong'),'₹2,160');
      assert.equal(await desktop.evaluate(() => [...document.querySelectorAll('#overview,.dashScroll,.metric,.quick,.dashHead,#phoneBar')].every(el => el.scrollWidth <= el.clientWidth+1)),true);
      await desktop.click('.metric.blue');
      assert.equal(await desktop.inputValue('#from'),'2026-12-01');
      assert.equal(await desktop.inputValue('#to'),'2026-12-31');
      const home = () => desktop.click(width<700?'#phoneBar button:first-child':'nav a[href="/dashboard/"]');
      await home();
      await desktop.click('.metric.orange');
      assert.equal(await desktop.inputValue('#role'),'Suppliers');
      await home();
      await desktop.click('.taskList [data-report="orders"]');
      assert.equal(await desktop.inputValue('#state'),'Pending');
      await home();
      await desktop.click('#showAll');
      assert.equal(await desktop.locator('button.record').count(),18);
      await desktop.click('.record[data-go=sales]');
      await desktop.waitForSelector('dialog[open] .sheet');
      await desktop.waitForSelector('.exportActions button:nth-child(2):enabled',{timeout:8000});
      await desktop.goBack();
      await desktop.waitForSelector('#overview');
      console.log(width,'dashboard totals, layout, filters and preview passed');
    }
    await desktop.setViewportSize({width:1280,height:850});
    await desktop.route('**/api/workspace?*', r => r.fulfill({status:503}), {times:1});
    await desktop.click('#syncNow');
    await desktop.waitForSelector('#syncNow.stale');
    assert.equal(await desktop.innerText('.unbilled strong'),'₹2,160');
    await desktop.click('#syncNow');
    await desktop.waitForSelector('#syncNow:not(.stale)');
    await desktop.click('[data-period="3"]');
    const mobile = await screen(393);
    const open = await attach(mobile, go.backend);
    await open('orders');
    await mobile.fill('#po','PO-RESUME');
    await mobile.click('#phoneBar button:first-child');
    await mobile.click('.resume button[data-go=orders]');
    assert.equal(await mobile.inputValue('#po'),'PO-RESUME');
    await mobile.click('#phoneBar button:first-child');
    await mobile.setViewportSize({width:852,height:393});
    await mobile.waitForSelector('#exitDashboard');
    assert.equal(await mobile.locator('#phoneBar button:visible').count(),5);
    await mobile.setViewportSize({width:393,height:852});
    await mobile.click('.unbilled button');
    await mobile.click('#dc0');
    await mobile.click('form footer .primary');
    await mobile.waitForSelector('dialog[open]');
    await desktop.waitForFunction(() => document.querySelector('.unbilled strong').textContent==='₹0',null,{timeout:18000});
    assert.equal(await desktop.locator('button.record b').first().innerText(),'INV-0233');
    assert.equal(await desktop.locator('.month').count(),3);
    assert.deepEqual(errors,[]);
    console.log('Dashboard retry and automatic cross-session invoice update passed');
    await mobile.close();
    await desktop.close();
  } finally { await browser.close(); }
})();
