const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const attach = require('./api-fixture.cjs');

(async () => {
  const { createClient } = await import('@libsql/client');
  const { createApi } = await import('../database/api.mjs');
  const db = createClient({url:'file::memory:'});
  const password = randomUUID();
  const api = createApi({password, connect: () => db});
  const browser = await chromium.launch({channel:'chrome'});
  const origin = 'https://billing.test';
  try {
    const backend = async route => {
      const r = route.request();
      const response = await api(new Request(r.url(), {
        method:r.method(), headers:await r.allHeaders(), body:r.postData() ?? undefined
      }));
      await route.fulfill({status:response.status, headers:Object.fromEntries(response.headers), body:await response.text()});
    };
    for (const width of [1280,393,384]) {
      const context = await browser.newContext({viewport:{width,height:832}, isMobile:width<700});
      context.setDefaultTimeout(5500);
      const a=await context.newPage(), b=await context.newPage();
      await attach(a,backend);
      await attach(b,backend);
      await a.goto(origin);
      await a.waitForSelector('#password');
      if (process.env.LOGIN_REVIEW) await a.screenshot({path:'A4-Review/login-'+width+'.png'});
      assert(await a.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await a.fill('#username','admin');
      await a.fill('#password','incorrect');
      await a.press('#password','Enter');
      await a.waitForSelector('text=Check your username');
      await a.fill('#password',password);
      await a.press('#password','Enter');
      await a.waitForSelector('#overview');
      await b.goto(origin+'/dashboard/');
      await b.waitForSelector('#overview');
      await b.goto(origin+'/reports/');
      await b.waitForSelector('#filters');
      a.on('dialog',dialog=>dialog.accept());
      await a.evaluate(()=>window.signOut());
      for(const page of [a,b]) await page.waitForSelector('#password');
      await b.goBack();
      await b.waitForSelector('#password');
      assert.equal(await b.locator('#overview').count(),0);
      assert.equal((await db.execute('SELECT count(*) n FROM sessions')).rows[0].n,0);
      console.log(width,'login, concurrent tabs, sign-out and Back passed');
      await context.close();
    }
  } finally { await browser.close(); db.close(); }
})();
