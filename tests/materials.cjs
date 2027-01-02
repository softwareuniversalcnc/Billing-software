const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const attach = require('./api-fixture.cjs');

async function test(browser,width,nos=false) {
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
    const oldJobs=()=>p.evaluate(()=>d.log.filter(r=>r.k==='jobs'&&!r.f.order.startsWith('TEST-')));
    const originals=await oldJobs();
    const order=nos?'TEST-NOS':'TEST-2000';
    const fields=nos?{order,receivedNos:1000,raw:50000,scrap:0.05,rate:10}
      :{order,weight:1500,raw:150000,q:2000,scrap:0.25,rate:10};
    if(nos){
      await p.selectOption('#rawUnit','NOS');
      await fill('receivedNos',1.5);
      assert.equal(await p.inputValue('#receivedNos'),'');
    }
    for (const [id,n] of Object.entries(fields)) await fill(id,n);
    if(nos){
      await p.reload();
      await p.waitForSelector('#receivedNos');
      assert.equal(await p.inputValue('#q'),'1000');
      assert(await p.isEditable('#q')===false);
      assert(await p.isHidden('#weight'));
    }
    const summary=await p.innerText('#details');
    for (const n of nos?['1,000 Nos','50 kg']:['0.75 kg','0.5 kg','1,000 kg','500 kg']) assert(summary.includes(n), summary);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth && [...document.querySelectorAll('#entry label,#entry .massGrid div')].every(el=>el.scrollWidth<=el.clientWidth+2)));
    const job=await save();
    assert.equal(job.picked[0].rawUnit,nos?'NOS':'KG');
    const index=type=>p.evaluate(([id,type])=>src.findIndex(x=>x.originId===id&&!!x.unmachined===(type==='raw')),[job.id,type]);
    await go('returns');
    assert.equal(await index(),-1);
    const dcs=[];
    for(const q of nos?[400,350,220]:[1000,950]) {
      await go('delivery');
      const i=await index();
      await fill('b'+i,q);
      assert.equal(await p.locator('#w'+i).count(),0);
      await p.click('#t'+i);
      dcs.push((await save()).id);
      if(dcs.length===1){
        await go('returns');
        const j=await index();
        assert.equal(await p.getAttribute('#b'+j,'max'),nos?'20':'250');
        await fill('b'+j,251);
        assert.equal(await p.inputValue('#b'+j),'');
        await fill('b'+j,nos?10:100); await p.click('#t'+j);
        await save();
      }
    }
    const status=async close=>{
      await go('delivery');
      await p.locator('.jobBand').filter({hasText:order}).locator('button').click();
      assert.equal(await p.locator('#reviewJob').count(),0);
      assert.match(await p.innerText('#reviewLines'),nos?/30 Nos/:/37.5 kg/);
      assert.match(await p.innerText('#reviewLines'),nos?/38.5 kg/:/387.5 kg/);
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
    assert.equal(await p.getAttribute('#b'+scrap,'max'),nos?'38.5':'387.5');
    assert.equal(await p.getAttribute('#b'+raw,'max'),nos?'30':'37.5');
    await fill('b'+raw,38);
    assert.equal(await p.inputValue('#b'+raw),'');
    if(nos){
      await fill('b'+raw,2.5);
      assert.equal(await p.inputValue('#b'+raw),'');
    }
    await fill('b'+raw,nos?30:37.5); await p.click('#t'+raw);
    await fill('b'+scrap,nos?38.5:387.5); await p.click('#t'+scrap);
    assert.equal((await save()).picked.length,2);
    assert.deepEqual(await p.locator('dialog .sheet .printItems tbody tr:not(.space) td:last-child').allTextContents().then(units=>units.map(u=>u.toLowerCase()).sort()),
      nos ? ['kg','nos'] : ['kg','kg']);
    if(nos) assert.match(await p.innerText('.sheet .sign'),/30 Nos · 38.5 kg/);
    await go('returns');
    assert.equal(await index(),-1);
    assert.equal(await index('raw'),-1);
    await go('delivery');
    assert.equal(await index(),-1);
    await p.locator('.jobBand').filter({hasText:order}).locator('button').click();
    assert(await p.isDisabled('#confirmJob'));
    await go('invoice');
    const refs=await p.evaluate(()=>[...new Set(src.map(s=>s.originId))]);
    for (const id of dcs) await p.click('#dc'+refs.indexOf(id));
    assert.equal((await save()).sub,nos?9700:19500);
    await go('reports');
    await p.evaluate(()=>location.hash='jobs');
    await p.waitForSelector('#state');
    await fill('query',order);
    const result=await p.innerText('#result');
    for (const label of nos?['30 short','48.5','30 Nos','Unmachined']:['50 short','487.5','37.5','Unmachined']) assert(result.includes(label),result);
    assert.deepEqual(await oldJobs(),originals);
    assert.deepEqual(errors,[]);
    console.log(width,job.picked[0].rawUnit,'partial production, closure, reopen, returns, invoice and report passed');
  } finally {await p.close()}
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try {for(const nos of [true,false]) await Promise.all([1280,393,384].map(width=>test(browser,width,nos)))}finally{await browser.close()}
})();
