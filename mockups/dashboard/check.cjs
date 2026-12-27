const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const url=require('node:url').pathToFileURL(process.env.PREVIEW_FILE || require('node:path').resolve(__dirname,'../dashboard.html')).href;
(async()=>{
 const b=await chromium.launch({channel:'chrome'});
 try{
 for(const width of [1366,393,384]){
 const p=await b.newPage({viewport:{width,height:width===384?832:width===393?852:900},isMobile:width<700,hasTouch:width<700});
 const errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,150))});
 p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
 p.setDefaultTimeout(3500);
 const click=sel=>p.locator(sel).first().click();
 const back=async()=>{await click(width>700?'nav [data-go=home]':'#phoneBar [data-go=home]');await p.waitForSelector('.metric')};
 const fit=()=>p.evaluate(()=>['body','main','#overview','.metric','.quick button','.record','.tasks','.trend','#phoneBar'].flatMap(s=>[...document.querySelectorAll(s)].filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+2).map(el=>[s,el.scrollWidth,el.clientWidth])));
 await p.goto(url);
 await p.waitForSelector('.demoTools');
 assert.deepEqual(await p.locator('.metric strong').allInnerTexts(),['₹97,161','₹3,717','₹1,01,661','₹3,817']);
 assert.deepEqual(await fit(),[]);
 if(process.env.UPDATE_SCREENSHOTS && width!==393) await p.screenshot({path:__dirname+'/view-'+width+'.png'});
 assert.equal(await p.locator('[data-print-sample]').count(),6);
 for(const kind of ['sales','delivery','invoice','returns','out','payment']){
   await click('[data-print-sample="'+kind+'"]');
   if(kind==='payment'){
     await p.waitForSelector('#printCheque:enabled');
     console.log(width,'Cheque',await p.textContent('.chequeDigits'),await p.textContent('.chequeAmount'));
     assert.equal(await p.textContent('.payee'),'Precision Tools');
   }else{
     await p.waitForSelector('.exportActions button:nth-child(2):enabled',{timeout:10000});
     const sheet=await p.innerText('dialog .tradeSheet');
     assert(sheet.includes('TN 37 AB 4281'));
     if(kind==='invoice'){
       assert(sheet.includes('REF-778') && sheet.includes('120 Nos'));
       assert.equal(await p.locator('dialog .tradeSheet tbody tr:not(.space)').count(),1);
       assert(sheet.replace(/\s+/g,'').includes('DC-0010,0011,0012,0013,0014,0015,0016,0017,0018,0019,0020,0021'));
     }
     if(kind==='sales')assert(sheet.includes('Indian Bank'));
   }
   await click('dialog[open] [data-action="dlg.close()"]');
   await p.waitForSelector('.printSamples');
 }
 await click('#showAll');
 assert.equal(await p.locator('button.record').count(),87);
 assert.deepEqual(await fit(),[]);
 if(width>700){
 await click('#phoneView');
 const f=p.frameLocator('iframe');
 await f.locator('.metric').first().waitFor();
 await click('[data-size="384"]');
 await click('[aria-label="Close preview"]');
 }
 await click('.quick [data-go=delivery]');
 const job=ref=>p.locator('.jobBand').filter({hasText:ref});
 await p.fill('input[aria-label="Search job orders"]','WO-304');
 assert.equal(await p.locator('.jobAction:visible').count(),1);
 await job('WO-304').locator('button').click();
 assert.equal(await p.locator('#reviewLines h3').count(),2);
 await click('#confirmJob');
 await job('WO-304').getByText('Reopen JO').waitFor();
 assert.match(await job('WO-303').innerText(),/Close JO/);
 assert.match(await job('WO-305').innerText(),/Fully delivered/);
 await job('WO-304').locator('button').click();
 await click('#confirmJob');
 await job('WO-304').getByText('Close JO').waitFor();
 await back();
 await click('.metric.blue');
 assert.equal(await p.inputValue('#from'),'2026-12-01');
 assert((await p.innerText('#result')).includes('INV-0001'));
 await back();
 for(const [color,role] of [['green','Customers'],['orange','Suppliers']]){
 await click('.metric.'+color);
 assert.equal(await p.inputValue('#role'),role);
 await back();
 }
 await click('.taskList [data-report=jobs]');
 assert.equal(await p.inputValue('#state'),'Pending');
 await back();
 await click('[data-period="3"]');
 assert.equal(await p.locator('.column').count(),6);
 await click('.column');
 assert.equal(await p.inputValue('#from'),'2026-10-01');
 await back();
 await click('.quick [data-go=sales]');
 await p.fill('#b0','2');await back();await click('.resume button');
 assert.equal(await p.inputValue('#b0'),'2');
 await p.locator('form footer button').first().click({trial:true});
 p.on('dialog',dialog=>dialog.accept());
 await click('form footer button');
 await back();
 await click('.unbilled button');
 const dates=p.locator('.filterDates input');
 await dates.first().fill('2026-03-01');
 await dates.last().fill('2026-06-05');
 const matching=p.locator('.dc:visible');
 assert.equal(await matching.count(),4);
 assert.match(await matching.first().innerText(),/2026-03-01/);
 assert.match(await matching.last().innerText(),/2026-06-05/);
 assert.deepEqual(await fit(),[]);
 await matching.first().locator('input[type=checkbox]').check();
 await dates.first().fill('2026-06-06');
 assert.equal(await matching.count(),0);
 assert.match(await p.innerText('.filterStatus'),/Choose a To date/);
 await click('.filterStatus button');
 assert.equal(await p.locator('.dcCheck:checked').count(),1);
 await p.locator('.dcCheck:checked').uncheck();
 await p.check('#dc0');
 await click('form footer .primary');
 await p.waitForSelector('dialog[open] .sheet');
 await p.waitForSelector('.exportActions button:nth-child(2):enabled',{timeout:8000});
 await click('dialog[open] [data-action="dlg.close()"]');
 await back();
 assert.equal(await p.innerText('.unbilled strong'),'₹21,600');
 await click('button.record');
 await p.waitForSelector('dialog[open] .sheet');
 await click('dialog[open] [data-action="dlg.close()"]');
 await back();
 await click('#resetBook');
 assert.equal(await p.innerText('.unbilled strong'),'₹23,760');
 assert.deepEqual(errors,[]);
 console.log(width,'passed');
 await p.close();
 }
 }finally{await b.close()}
})()
