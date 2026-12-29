const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const attach=require('./api-fixture.cjs');

async function mixed(browser,width) {
  const p=await browser.newPage({viewport:{width,height:width===384?832:852},isMobile:width<700,hasTouch:width<700});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('dialog',d=>d.type()==='confirm'?d.accept():d.dismiss());
  p.setDefaultTimeout(6500);
  try {
    const go=await attach(p);
    const fill=async fields=>{for(const [key,value] of Object.entries(fields)) await p.fill('#'+key,String(value))};
    const save=async()=>{
      await p.click('form footer .primary');
      await p.waitForSelector('dialog[open]');
    };
    await go('jobs');
    await fill({order:'MIX-01',weight:100,q:200,scrap:0.1,raw:8000});
    await p.click('#entry button[data-action^=addLine]');
    await p.selectOption('#rawUnit','NOS');
    await fill({receivedNos:100,scrap:0.05,raw:5000});
    await save();
    const job=await p.evaluate(()=>d.log[0]);
    assert.deepEqual(job.picked.map(x=>x.rawUnit),['KG','NOS']);
    await go('jobs');
    await p.click(width<700?'#phoneHead [aria-label="Saved records"]':'main [data-action^=historyList]');
    await p.click('dialog tr:has-text("MIX-01") button:has-text("Edit")');
    assert.equal(await p.inputValue('#rawUnit'),'KG');
    await p.click('#lines button');
    assert.equal(await p.inputValue('#rawUnit'),'NOS');
    assert(await p.isDisabled('#rawUnit'));
    await fill({receivedNos:110});
    await save();
    await go('delivery');
    const rows=()=>p.evaluate(id=>src.flatMap((s,i)=>s.originId===id?[{i,line:s.jobLine,u:s.u,left:s.left}]:[]),job.id);
    const delivery=await rows();
    assert.equal(delivery.length,2);
    for(const {i,line,left} of delivery){
      assert.equal(left,line?110:200);
      await fill({['b'+i]:line?100:150});
      await p.click('#t'+i);
    }
    await save();
    await go('delivery');
    await p.locator('.jobBand').filter({hasText:'MIX-01'}).locator('button').click();
    const review=await p.innerText('#reviewLines');
    for(const s of ['25 kg','10 Nos','5 kg','15 kg'])assert(review.includes(s),review);
    await p.click('#confirmJob');
    await p.waitForFunction(id=>d.log.find(r=>r.id===id).closed,job.id);
    await go('returns');
    const returns=await rows();
    assert.equal(returns.length,4);
    for(const {i,left} of returns){
      await fill({['b'+i]:left});
      await p.click('#t'+i);
    }
    await save();
    assert.match(await p.innerText('.sheet .sign'),/10 Nos · 45 kg/);
    assert(await p.evaluate(()=>[...document.querySelectorAll('.sheet,.sheet .sign,.sheet .printSummary')].every(el=>el.scrollWidth<=el.clientWidth+2)));
    await go('returns');
    assert.deepEqual(await rows(),[]);
    assert.deepEqual(errors,[]);
    console.log(width,'mixed order, edit, delivery, closure and mixed-unit printing passed');
  } finally {await p.close()}
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try {await Promise.all([1280,393,384].map(w=>mixed(browser,w)))} finally {await browser.close()}
})();
