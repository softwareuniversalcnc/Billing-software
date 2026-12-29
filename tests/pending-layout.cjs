const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const screens = require('../src/screens.json');
const attach = require('./api-fixture.cjs');

async function check(browser, width) {
  const page = await browser.newPage({viewport:{width,height:852},isMobile:width<700,hasTouch:width<700});
  page.setDefaultTimeout(5000);
  const go = await attach(page);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/api/workspace*', route => {
    const data = Function(require('node:fs').readFileSync('mockups/example.js','utf8')+';return sampleRecords()')();
    route.fulfill({json:{revision:1,data:{...data,log:[],sources:[],used:{}}}});
  });
  for(const [key,parent] of Object.entries({sales:'orders',delivery:'jobs',returns:'jobs',invoice:'delivery',incoming:'out'})){
    await go(key);
    const action = page.locator('.pendingEmpty button');
    await action.waitFor();
    await action.evaluate(button => button.scrollIntoView({block:'center'}));
    const layout = await action.evaluate(button => {
      const panel=button.parentElement, box=panel.getBoundingClientRect();
      const text=panel.querySelector('span').getBoundingClientRect(), b=button.getBoundingClientRect();
      return {
        visible: button.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)),
        gap: Math.max(b.left-text.right,b.top-text.bottom),
        inset: Math.min(b.left-box.left,box.right-b.right,b.top-box.top,box.bottom-b.bottom),
        fits: button.scrollWidth<=button.clientWidth+1 && b.height>=44 && panel.scrollWidth<=panel.clientWidth+1
      };
    });
    assert(layout.visible && layout.gap>=11 && layout.inset>=10 && layout.fits,JSON.stringify({key,width,layout}));
    if(process.env.REVIEW_LAYOUT && key==='sales')
      await page.locator('#body > section').first().screenshot({path:'.cloudflare/empty-'+width+'.png'});
    await action.click();
    await page.waitForURL('**/'+screens.find(s=>s.key===parent).path+'/');
  }
  assert.deepEqual(errors,[]);
  await page.close();
  console.log(width,'empty list layout and links passed');
}
(async()=>{
  const browser = await chromium.launch({channel:'chrome'});
  try {for (const width of [1280,1024,768,393,384]) await check(browser,width);}
  finally {await browser.close();}
})();
