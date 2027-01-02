const {chromium} = require('playwright');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const attach = require('./api-fixture.cjs');
const output = process.env.PRINT_REVIEW;
async function check(browser,width) {
  const p = await browser.newPage({viewport:{width,height:width===384?832:852},isMobile:width<700});
  p.setDefaultTimeout(7000);
  const errors=[];
  p.on('pageerror', e=>{errors.push(e.message); console.error(e.message)});
  const go=await attach(p);
  await p.route('**/application.js',route=>route.fulfill({contentType:'application/javascript',
    body:fs.readFileSync('dist/application.js','utf8').replace('function preview(r, saved = false)', 'window.review = preview; function preview(r, saved = false)')}));
  for (const kind of ['sales','delivery','invoice','returns','out','payment','long','grouped']){
    await go(['grouped','long'].includes(kind)?'invoice':kind);
    await p.evaluate(kind=>{
      const supplier=['out','payment'].includes(kind), bill=['sales','invoice','long','grouped'].includes(kind);
      const r=structuredClone(d.log.find(x=>x.k===(['grouped','long'].includes(kind)?'invoice':kind)));
      Object.assign(r.f,{vehicle:'TN 37 AB 4281',date:'2026-12-24',bank:'2027-01-05',method:'Cheque',cheque:'000071'});
      r.co=['12, Industrial Estate, Coimbatore 641004, Tamil Nadu','+91 98XXX XXXXX','accounts@universal.example','33XXXXX1111X1XX','Sample Bank','Coimbatore','XXXX XXXX 4821','XXXX0000123'];
      r.person=[r.f.who,supplier?'18, Workshop Road, Peelamedu, Coimbatore 641004':'24, Industrial Road, Ganapathy, Coimbatore 641006','33XXXXX0000X0XX'];
      r.picked=['Drive shaft','Flange bush','Guide pin'].map((item,i)=>({item,process:['CNC turning','Boring','Milling'][i],
        hsn:kind==='invoice'?'998860':'8483',ref:'KC/401-B',customerOrder:'WO/780'+i,customerRef:i?'':'A-778',
        date:'2026-12-15',q:[300,100,50][i],u:'Nos',r:(bill?[18,24,12.15]:[60,42,30])[i]}));
      if(kind==='returns')r.picked=['Steel turnings','Steel blank'].map((item,i)=>({item,customerOrder:'WO/782',customerRef:'REF-4',
        ref:i?'WO/782 · Unmachined':'WO/782 · Scrap',unmachined:!!i,hsn:i?'7326':'7204',process:'Turning',q:i?37.5:20,u:'kg',r:0}));
      if(kind==='invoice'||kind==='long'){
        r.picked=[7,4,6].flatMap(n=>r.picked.map((x,i)=>({...x,jobOrderId:'demo-'+i,origin:'DC-000'+n})));
        if(kind==='long')r.picked=Array.from({length:26},(_,i)=>({...r.picked[0],jobOrderId:'long-'+i,customerRef:'JOB-'+i,customerOrder:'Customer-Order-ABCD-2026-INDEX-'+i,item:'Drive shaft · precision machined component '+i}));
      }
      if(kind==='long')r.picked.push(...Array.from({length:95},(_,i)=>({...r.picked[0],jobOrderId:'many',customerRef:'Ref-95',
        origin:'DC-'+String(95-i).padStart(4,'0'),item:'Many DCs',q:1})));
      if(kind==='grouped')r.picked=Array.from({length:12},(_,i)=>({
        ...r.picked[0],jobOrderId:'job-'+Math.floor(i/4),customerOrder:'WO-'+Math.floor(i/4),
        customerRef:'REF-778',origin:'DC-'+String(12-i).padStart(4,'0'),q:10
      }));
      const shaft = d.items.find(x=>x[0]==='Drive shaft');
      shaft[3]='998898';
      shaft[4]='8414';
      if (['sales','delivery','invoice','out'].includes(kind)) {
        for (const line of r.picked.filter(x=>x.item==='Drive shaft')) line.hsn='998898';
      }
      if (kind==='sales') {
        r.picked[1].hsnType='material';
        r.picked[1].hsn='8415';
        r.picked[2].item='Missing master';
      }
      if (kind==='returns') {
        d.log.push({id:'raw-test',k:'jobs',f:{order:'WO/782',ref:'REF-4'},picked:[{}, {item:'Drive shaft'}]});
        Object.assign(r.picked[0],{originId:'raw-test',jobLine:1,hsn:'—'});
      }
      r.sub=r.total=r.picked.reduce((s,x)=>s+x.q*x.r,0);
      if(bill){
        const half=Math.round(r.sub*9)/100, gross=+(r.sub+2*half).toFixed(2);
        r.total=Math.round(gross);
        r.tax={rates:[9,9,0],amounts:[half,half,0],taxable:r.sub,inclusive:gross,round:+(r.total-gross).toFixed(2)};
      }
      if(kind==='payment'){r.total=103405.75;r.picked=[{item:'PUR-0001',q:r.total}];}
      window.review(r);
    },kind);
    const cheque=kind==='payment';
    await p.waitForSelector(cheque?'#printCheque':'.sheet');
    if(cheque){
      assert.equal(await p.locator('.copyChoice').count(),0);
      const leaf=await p.locator('.leaf').evaluate(el=>[el.offsetWidth,el.offsetHeight]);
      assert.deepEqual(leaf,[768,352]);
      assert.equal(await p.textContent('.chequeDigits'),'05012027');
      assert.equal(await p.innerText('.chequeAmount'),'1,03,405.75');
      assert.match(await p.textContent('.chequeInk'),/Seventy Five Paise Only/);
      await p.click('.chequeControls summary');
      await p.fill('.offsets input:first-of-type >> nth=0','1.5');
      assert.match(await p.locator('.chequeInk').getAttribute('style'),/1.5mm/);
      await p.click('#resetOffset');
    }else{
      const t=await p.innerText('.tradeSheet');
      for(const s of ['Billed To:','Shipped To:','TN 37 AB 4281'])assert(t.includes(s),s);
      if(kind==='invoice'){
        assert(t.includes('DC - 0004, 0006, 0007'));
        assert.equal(await p.locator('dialog .tradeSheet tbody tr:not(.space)').count(),3);
        assert(t.includes('900 Nos'));
      }
      if(kind==='grouped'){
        assert.equal(await p.locator('dialog .tradeSheet tbody tr:not(.space)').count(),1);
        assert(t.includes('REF-778') && t.includes('120 Nos') && t.includes('2,160.00'));
        assert(!t.includes('WO-') && !t.includes('Ord. No:'));
        assert(t.replace(/\s+/g,'').includes('DC-0001,0002,0003,0004,0005,0006,0007,0008,0009,0010,0011,0012'));
      }
      const table = p.locator('dialog .tradeSheet .printItems table').first();
      const headings = await table.locator('th').allTextContents();
      assert.equal(headings.includes('Process'),kind!=='sales',kind);
      assert.equal(await table.locator('col').count(),headings.length);
      assert(await table.locator('tbody tr').evaluateAll((rows,n)=>rows.every(r=>r.cells.length===n),headings.length));
      const codes=await table.locator('tbody tr td:nth-child('+(headings.indexOf('HSN / SAC')+1)+')').allInnerTexts();
      if(['delivery','invoice','returns','out'].includes(kind)) assert.equal(codes[0].trim(),'998898',kind);
      if(kind==='sales'){
        assert.deepEqual(codes.slice(0,3),['8414','8415','—']);
        assert.deepEqual(headings,['S.No','PO & Date','Description of Goods','HSN / SAC','Qty','Rate per unit','Amount (₹)']);
        assert.doesNotMatch(await table.innerText(),/CNC turning|Boring|Milling/);
      }
      if(kind==='sales')assert.match(t,/KC\/401-B\s+15\/12\/2026/);
      if(kind==='out')assert(!/Order \/ Ref|WO\/|Job ref/.test(t));
      if(kind==='returns'){
        assert.deepEqual(headings,['S.No','Order / Ref.','Description of Goods','HSN / SAC','Process','Qty','Unit']);
        assert(t.includes('57.5 kg'));
      }
      if(kind==='delivery')assert.equal((t.match(/Ref. No:/g)||[]).length,1);
      if(kind==='long'){
        assert(await p.locator('dialog .tradeSheet').count()>1);
        const text=await p.innerText('dialog');
        assert(text.includes('0094, 0095') && text.includes('95 Nos'));
      }
      assert(await p.evaluate(()=>[...document.querySelectorAll('dialog .printItems')].every(b=>b.scrollHeight<=b.clientHeight+2)),kind);
      await p.waitForSelector('.exportActions button:nth-child(2):enabled',{timeout:25000});
      if(output&&width===1280&&kind!=='long'){
        const got=p.waitForEvent('download');
        await p.click('.exportActions button:nth-child(2)');
        await (await got).saveAs(output+'/share-'+kind+'.pdf');
      }
    }
    assert(await p.evaluate(()=>{const el=document.querySelector('dialog');return el.scrollWidth<=el.clientWidth+2}),kind+' overflow '+width);
    if(output&&width===1280)await p.pdf({path:output+'/'+kind+'.pdf',preferCSSPageSize:true,printBackground:true});
    if(!cheque){
      const count = await p.locator('dialog .tradeSheet').count();
      const labels = p.locator('dialog .tradeSheet .copy');
      const expected = n => ['Original','Duplicate','Triplicate'].slice(0,n).flatMap(name =>
        Array.from({length:count},(_,i)=>name+'　·　'+(i+1)+' / '+count));
      assert.deepEqual(await labels.allTextContents(),expected(1));
      assert(await p.evaluate(()=>[...document.querySelectorAll('dialog .signLabel')].every(el=>
        parseFloat(getComputedStyle(el).paddingTop)>=60 && el.closest('.sheet').scrollHeight<=el.closest('.sheet').clientHeight+1)));
      for (const n of [2,3]) {
        await p.locator('.copyChoice button').nth(n-1).click();
        assert.deepEqual(await labels.allTextContents(),expected(n));
        assert(await p.evaluate(()=>{const el=document.querySelector('dialog');return el.scrollWidth<=el.clientWidth+2}),kind+' copy controls overflow '+width);
      }
      if(width===1280 || kind==='delivery'){
        await p.waitForSelector('.exportActions button:nth-child(2):enabled',{timeout:60000});
        const got=p.waitForEvent('download');
        await p.click('.exportActions button:nth-child(2)');
        const pdf=fs.readFileSync(await (await got).path()).toString('latin1');
        assert.equal((pdf.match(/\/Type\s*\/Page\b/g)||[]).length,3*count,kind+' PDF copies');
        const printed=await p.pdf({preferCSSPageSize:true,printBackground:true});
        assert.equal((printed.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length,3*count,kind+' print pages');
      }
      const choose = i => p.locator('.copyChoice button').nth(i).click();
      await choose(0);
      assert.deepEqual(await labels.allTextContents(),expected(3).slice(count));
      await choose(1);
      assert.deepEqual(await labels.allTextContents(),expected(3).slice(2*count));
      await choose(2);
      assert.equal(await labels.count(),0);
      assert.equal(await p.locator('.exportActions button:enabled').count(),0);
      await choose(1);
      assert.deepEqual(await labels.allTextContents(),expected(2).slice(count));
      await choose(0);
      await choose(1);
      assert.deepEqual(await labels.allTextContents(),expected(1));
    }
    if(kind==='grouped'){
      await p.evaluate(()=>{
        const invoice=d.log.find(r=>r.k==='invoice');
        window.review({...invoice,picked:[10,20].map((r,i)=>({item:'Sleeve',process:'Milling',q:10,r,u:'Nos',
          origin:'DC-000'+(i+1),customerOrder:'A',customerRef:'X1',jobOrderId:'job-'+i})),sub:300,
          total:354,tax:{rates:[9,9,0],amounts:[27,27,0],round:0,taxable:300}});
      });
      const mixed=p.locator('dialog .tradeSheet tbody tr:not(.space)');
      assert.equal(await mixed.count(),1);
      assert.match(await mixed.innerText(),/10.00[\s\S]+20.00[\s\S]+300.00/);
    }
    console.log(width,kind,'passed');
  }
  await go('payment');
  await p.check('#c0');
  await p.fill('#a0','45.25');
  await p.fill('#bank','2027-03-07');
  await p.fill('#cheque','001250');
  await p.click('form footer .primary');
  await p.waitForSelector('#printCheque');
  const saved=await p.evaluate(()=>[d.log[0].f.no,d.log.length,revision]);
  await go('payment');
  await p.click(width < 700 ? '#phoneHead [aria-label="Saved records"]' : 'main [data-action^=historyList]');
  await p.click('dialog tr:has-text("'+saved[0]+'") button:has-text("View")');
  assert.equal(await p.textContent('.chequeDigits'),'07032027');
  assert.equal(await p.innerText('.chequeAmount'),'45.25');
  assert.match(await p.innerText('dialog'),/001250/);
  await p.evaluate(()=>{window.print=()=>window.printed=true});
  await p.click('#printCheque');
  assert(await p.evaluate(()=>window.printed));
  await go('payment');
  assert.deepEqual(await p.evaluate(()=>[d.log[0].f.no,d.log.length,revision]),saved);
  console.log(width,'cheque reprint passed');
  assert.deepEqual(errors,[]);
  await p.close();
}
(async()=>{
  const b=await chromium.launch({channel:'chrome'});
  try{for(const width of [1280,393,384])await check(b,width)}finally{await b.close()}
})()
