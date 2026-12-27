const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const attach = require('./api-fixture.cjs');

async function test(browser,width) {
  const p = await browser.newPage({viewport:{width,height:width===384?832:852},isMobile:width<700,hasTouch:width<700});
  const errors=[];
  p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
  p.on('dialog',d=>{errors.push(d.message());d.dismiss()});
  p.setDefaultTimeout(6000);
  const go=await attach(p);
  const fill=(id,n)=>p.fill('#'+id,String(n));
  const save=async()=>{
    await p.click('form footer .primary');
    await p.waitForSelector('dialog[open]');
    return p.evaluate(()=>d.log[0]);
  };
  try {
    await go('jobs');
    for (const [id,n] of Object.entries({order:'TEST-2000',weight:1500,raw:150000,q:2000,scrap:0.25,rate:10})) await fill(id,n);
    const summary=await p.innerText('#details');
    for (const n of ['0.75 kg','0.5 kg','1,000 kg','500 kg']) assert(summary.includes(n), summary);
    const job=await save();
    const index=type=>p.evaluate(([id,type])=>src.findIndex(x=>x.originId===id&&!!x.unmachined===(type==='raw')),[job.id,type]);
    await go('returns');
    assert.equal(await index(),-1);
    const dcs=[];
    for(const q of [1000,950]) {
      await go('delivery');
      const i=await index();
      await fill('b'+i,q);
      assert.equal(await p.locator('#w'+i).count(),0);
      await p.click('#t'+i);
      dcs.push((await save()).id);
      if(q===1000){
        await go('returns');
        const j=await index();
        assert.equal(await p.getAttribute('#b'+j,'max'),'250');
        await fill('b'+j,251);
        assert.equal(await p.inputValue('#b'+j),'');
        await fill('b'+j,100); await p.click('#t'+j);
        await save();
      }
    }
    const status=async close=>{
      await go('delivery');
      await p.locator('.jobBand').filter({hasText:'TEST-2000'}).locator('button').click();
      assert.equal(await p.locator('#reviewJob').count(),0);
      assert.match(await p.innerText('#reviewLines'),/37.5 kg/);
      assert.match(await p.innerText('#reviewLines'),/387.5 kg/);
      assert(await p.locator('#reviewLines').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      await p.click('#confirmJob');
      await p.waitForFunction(([id,close])=>d.log.find(x=>x.id===id).closed===close,[job.id,close]);
      assert.equal((await index())===-1,close);
    };
    await status(true);
    await status(false);
    await status(true);
    await go('returns');
    const scrap=await index(),raw=await index('raw');
    assert.equal(await p.getAttribute('#b'+scrap,'max'),'387.5');
    assert.equal(await p.getAttribute('#b'+raw,'max'),'37.5');
    await fill('b'+raw,38);
    assert.equal(await p.inputValue('#b'+raw),'');
    await fill('b'+raw,37.5); await p.click('#t'+raw);
    await fill('b'+scrap,387.5); await p.click('#t'+scrap);
    assert.equal((await save()).picked.length,2);
    assert.match(await p.innerText('.sheet'),/Unmachined/);
    await go('returns');
    assert.equal(await index(),-1);
    assert.equal(await index('raw'),-1);
    await go('delivery');
    assert.equal(await index(),-1);
    await p.locator('.jobBand').filter({hasText:'TEST-2000'}).locator('button').click();
    assert(await p.isDisabled('#confirmJob'));
    await go('invoice');
    const refs=await p.evaluate(()=>[...new Set(src.map(s=>s.originId))]);
    for (const id of dcs) await p.click('#dc'+refs.indexOf(id));
    assert.equal((await save()).sub,19500);
    await go('reports');
    await p.evaluate(()=>location.hash='jobs');
    await p.waitForSelector('#state');
    await fill('query','TEST-2000');
    const result=await p.innerText('#result');
    for (const label of ['50 short','487.5','37.5','Unmachined']) assert(result.includes(label),result);
    assert.deepEqual(errors,[]);
    console.log(width,'partial production, closure, reopen, returns, invoice and report passed');
  } finally {await p.close()}
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try {await Promise.all([1280,393,384].map(width=>test(browser,width)))}finally{await browser.close()}
})();
