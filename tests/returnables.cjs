const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const attach=require('./api-fixture.cjs');

async function run(browser,width) {
  const phone=width<700;
  const p=await browser.newPage({viewport:{width,height:width===384?832:852},isMobile:phone,hasTouch:phone});
  p.setDefaultTimeout(5000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('dialog',dlg=>dlg.type()==='confirm'?dlg.accept():dlg.dismiss());
  try {
    const go=await attach(p);
    const save=async()=>{
      await p.click('form footer .primary');
      await p.waitForSelector('dialog[open]');
      return p.evaluate(()=>d.log[0]);
    };
    const layout=async()=>assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('main,form>section,#returnFields,.registerWrap')]
      .filter(el=>el.clientWidth && el.scrollWidth>el.clientWidth+2).map(el=>el.id||el.className)),[]);
    await go('items');
    const category = p.locator('select[aria-label="Category"]');
    const categories = await p.locator('#f1 option').allTextContents();
    assert(categories.includes('Returnable items'));
    assert.deepEqual(await category.locator('option').allTextContents(), ['All', ...categories]);
    await category.selectOption('Returnable items');
    assert.equal(await p.locator('main>section .scroll tr:visible:has(td)').count(), 0);
    await p.fill('#f0','Blue tray');
    await p.selectOption('#f1','Returnable items');
    assert.equal(await p.inputValue('#f2'),'Nos');
    for (const invalid of ['', '0', '0.001']) {
      await p.fill('#f5', invalid);
      assert.equal(await p.$eval('#f5', el=>el.checkValidity()), false);
    }
    await p.fill('#f5','100');
    await p.click('form footer .primary');
    await p.waitForFunction(()=>d.items.some(m=>m[0]==='Blue tray') && !document.body.inert);
    await category.selectOption('Returnable items');
    assert.equal(await p.locator('main>section .scroll tr:visible:has(td)').count(), 1);
    assert.match(await p.innerText('main>section .scroll'), /Blue tray/);
    await go('jobs');
    await p.fill('#order','TRAY-150');
    await p.selectOption('#rawUnit','RETURNABLE');
    assert.deepEqual(await p.locator('#returnItem option').allTextContents(),['Blue tray']);
    assert.equal(await p.locator('#find-proc:visible,#weight:visible,#scrap:visible,#rate:visible').count(),0);
    await p.fill('#returnQty','150');
    await p.reload();
    await p.waitForSelector('#returnQty');
    assert.equal(await p.inputValue('#returnQty'),'150');
    await layout();
    await p.click('#entry button[data-action^=addLine]');
    assert.equal(await p.inputValue('#rawUnit'),'RETURNABLE');
    assert(await p.isDisabled('#rawUnit'));
    await p.click('form footer .primary');
    await p.waitForFunction(()=>document.querySelector('#body .scroll') && d.log[0].k==='jobs' && src.some(x=>x.returnable));
    const job=await p.evaluate(()=>d.log[0]);
    assert.equal(job.picked[0].materialPaise,10000);
    assert.equal(job.total,0);
    assert.equal(job.picked[0].q,150);
    assert.deepEqual(await p.evaluate(id=>d.sources.filter(x=>x.originId===id).map(x=>x.k),job.id),['returns']);
    assert.match(await p.innerText('main'),/saved ·/);
    await p.waitForSelector('#body input[id^=b]');
    const index=()=>p.evaluate(id=>src.findIndex(x=>x.originId===id),job.id);
    const send=async(q,left)=>{
      const i=await index();
      assert(i>=0);
      const field='#b'+i;
      await p.fill(field,String(q));
      assert.equal(await p.innerText('#l'+i),left+' Nos');
      await p.click('#t'+i);
      const dc=await save();
      assert.equal(dc.k,'returns');
      assert.deepEqual(await p.locator('dialog .sheet .printItems th').allTextContents(),
        ['S.No','Order / Ref.','Description of Goods','HSN / SAC','Qty','Rate (₹)','Material value (₹)']);
      assert.match(await p.innerText('.sheet .printItems'),/Blue tray/);
      assert.equal(dc.total,0);
      assert.equal(dc.picked[0].materialPaise,10000);
      assert.match(await p.innerText('.sheet .sign'),q===50 ? /₹5,000.00/ : /₹10,000.00/);
      assert.match(await p.innerText('.sheet .printItems'),/100\.00/);
      return dc;
    };
    const partial=await send(50,100);
    await go('items');
    await p.click('tr:has-text("Blue tray") button:has-text("Edit")');
    assert.equal(await p.inputValue('#f5'),'100');
    await p.fill('#f5','115.25');
    await p.click('form footer .primary');
    await p.waitForFunction(()=>d.items.some(m=>m[0]==='Blue tray' && +m[5]===115.25) && !document.body.inert);
    for(const key of ['delivery','invoice']){
      await go(key);
      assert.equal(await index(),-1);
      assert.doesNotMatch(await p.innerText('#body'),/Blue tray|TRAY-150/);
    }
    async function report(status){
      await go('reports');
      await p.evaluate(()=>location.hash='jobs');
      await p.waitForSelector('#state');
      await p.fill('#query','TRAY-150');
      await layout();
      const rows=await p.evaluate(()=>model.rows);
      assert.equal(rows[0].style,'jobHeading');
      assert.equal(rows[0].cells[0],job.f.no);
      assert.deepEqual(rows[1].cells.slice(3),['150 Nos',status?'150 Nos':'50 Nos',status?'0 Nos':'100 Nos',status?'Completed':'Pending']);
      assert.equal(rows[2].cells[1],partial.f.no);
      assert.equal(rows.length,status?4:3);
    }
    await report(false);
    // A correction must keep already-issued return DCs and their quantities linked.
    if (process.argv.includes('--database')) {
      await go('jobs');
      await p.click(phone?'#phoneHead [aria-label="Saved records"]':'main [data-action^=historyList]');
      await p.click('dialog tr:has-text("TRAY-150") button:has-text("Edit")');
      assert.equal(await p.inputValue('#returnQty'),'150');
      await p.fill('#returnQty','49');
      await p.click('form footer .primary');
      await p.waitForSelector('#entryWarning');
      await p.fill('#returnQty','150');
      await p.fill('#order','TRAY-CORRECTED');
      await p.fill('#ref','TRAY-150');
      await save();
      await go('returns');
      assert.equal(await p.evaluate(id=>d.log.find(r=>r.id===id).picked[0].customerOrder,partial.id),'TRAY-CORRECTED');
      await p.click(phone?'#phoneHead [aria-label="Saved records"]':'main [data-action^=historyList]');
      await p.click('dialog tr:has-text("'+partial.f.no+'") button:has-text("View")');
      assert.match(await p.innerText('.sheet .sign'),/₹5,000\.00/);
      await report(false);
    }
    if (process.argv.includes('--database')) {
      const rejected=await p.evaluate(async partial=>{
        const bad=structuredClone(partial);
        bad.id=crypto.randomUUID();
        bad.f.no='DC-'+String(+partial.f.no.slice(3)+1).padStart(4,'0');
        bad.picked[0].q=101;
        const response=await fetch('/api/workspace',{method:'PATCH',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({revision,changes:{log:{upsert:[bad]}}})});
        return response.status;
      },partial);
      assert.equal(rejected,422);
    }
    await go('returns');
    const i=await index();
    await p.fill('#b'+i,'101');
    assert(await p.isVisible('#entryWarning'));
    await p.fill('#b'+i,'1.5');
    assert(await p.isVisible('#entryWarning'));
    await send(100,0);
    await report(true);
    await go('returns');
    assert.equal(await index(),-1);
    await go('jobs');
    await p.fill('#order','WORK-100');
    await p.fill('#ref','TRAY-150');
    await p.fill('#weight','100');
    await p.fill('#q','100');
    await p.fill('#scrap','0.1');
    await p.click('#entry button[data-action^=addLine]');
    assert.equal(await p.locator('#rawUnit option[value=RETURNABLE]').count(),0);
    assert(await p.locator('#rawUnit option[value=NOS]').isEnabled());
    const work=await save();
    if (process.argv.includes('--database')) {
      const reason=await p.evaluate(async tray=>{
        const mixed=structuredClone(d.log[0]);
        mixed.id=crypto.randomUUID();
        mixed.picked.push(tray);
        const response=await fetch('/api/workspace',{method:'PATCH',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({revision,changes:{log:{upsert:[mixed]}}})});
        return (await response.json()).error;
      },job.picked[0]);
      assert.match(reason,/separate job orders/);
    }
    await go('delivery');
    const j=await p.evaluate(id=>src.findIndex(x=>x.originId===id),work.id);
    await p.fill('#b'+j,'50');
    await p.click('#t'+j);
    const dc=await save();
    // Job closure is calculated by the server, which the in-memory fixture omits.
    if (process.argv.includes('--database')) {
      await go('delivery');
      await p.locator('.jobBand').filter({hasText:'WORK-100'}).locator('button').click();
      await p.click('#confirmJob');
      await p.waitForFunction(id=>d.log.find(r=>r.id===id).closed,work.id);
    }
    await go('returns');
    const scrap=await p.evaluate(id=>src.findIndex(x=>x.originId===id && !x.unmachined),work.id);
    await p.fill('#b'+scrap,'5');
    await p.click('#t'+scrap);
    const returned=await save();
    await go('reports');
    await p.evaluate(()=>location.hash='jobs');
    await p.waitForSelector('#state');
    await p.fill('#query','TRAY-150');
    const rows=await p.evaluate(()=>model.rows.map(x=>x.cells.join(' ')));
    const start=rows.findIndex(x=>x.startsWith(work.f.no));
    assert.equal(start,4);
    assert(rows[start+1].includes('Finished'));
    assert(rows[start+2].includes(dc.f.no));
    assert(rows[start+3].includes('Scrap generated'));
    if (process.argv.includes('--database')) assert(rows[start+4].includes('Unmachined'));
    assert(rows.at(-1).includes(returned.f.no));
    await layout();
    assert.deepEqual(errors,[]);
    console.log(width,'returnable item, draft, partial return, limits, print and completion passed');
  } catch(e) {
    console.error(width,errors,(await p.innerText('body')).slice(-590));
    throw e;
  } finally {await p.close()}
}
(async()=>{
  const b=await chromium.launch({channel:'chrome'});
  try {for(const w of [1280,393,384]) await run(b,w)} finally {await b.close()}
})();
