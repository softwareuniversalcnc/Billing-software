// Run with Node, Playwright and Chrome installed: node tests/workflows.cjs
// Uses isolated browser contexts and only the resettable sample workspace.
const { chromium } = require('playwright'),
  assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  async function run(width) {
    const phone = width < 700,
      p = await browser.newPage({
        viewport: { width, height: width === 384 ? 832 : 852 },
        isMobile: phone,
        hasTouch: phone,
      });
    p.setDefaultTimeout(6000);
    const production = process.argv.includes('--production');
    if (production) await p.clock.setFixedTime(new Date(2026, 11, 27, 12));
    const navigate = production && (await require('./api-fixture.cjs')(p));
    let step = '',
      errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('dialog', (d) => {
      if (d.type() === 'confirm' && d.message().startsWith('Update JO-')) return d.accept();
      if (!d.message().startsWith('Reset all sample')) errors.push(d.message());
      d.accept();
    });
    const click = async (s) => (phone ? p.tap(s) : p.click(s)),
      fill = (id, v) => p.fill('#' + id, String(v)),
      go = async (k) => {
        step = k;
        if (production) return navigate(k);
        await p.goto(
          require('node:url').pathToFileURL(require('node:path').join(__dirname, '../mockups', k + '.html'))
            .href + '?practice=samples',
        );
        await p.waitForSelector('.testing');
      },
      pick = async (id, t) => {
        await click('#find-' + id);
        await fill('find-' + id, t);
        await click('.suggestions:visible [role=option]');
        assert.equal(await p.inputValue('#' + id), t);
      };
    const check = async () => {
      const overflow = await p.evaluate(() =>
        [...document.querySelectorAll('main,form>section,.filterFields,.lookup,.reportFields,.sampleSwitch')]
          .filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 2)
          .map((e) => e.className || e.tagName),
      );
      if (overflow.length) errors.push(step + ':' + overflow);
    };
    const save = async (no, total) => {
      if (production && process.argv.includes('--database')) {
        const snapshot = () => p.evaluate(() => ({
          picked, total, party, revision, number: document.querySelector('#no').value,
        }));
        const before = await snapshot();
        await p.reload();
        await p.waitForSelector('#phoneBar', { state: 'attached' });
        assert.deepEqual(await snapshot(), before, step + ' restored after refresh');
      }
      await check();
      await click('form footer .primary');
      await p.waitForSelector('dialog[open]');
      const rec = production
        ? await p.evaluate(() => d.log[0])
        : await p.evaluate(() => JSON.parse(recordStore.getItem(storage)).log[0]);
      if (production) assert(await p.evaluate(() => draftStore.read() === null));
      assert.equal(rec.f.no, no);
      if (total != null) assert.equal(rec.total, total);
      if (['sales', 'invoice', 'out', 'returns', 'delivery'].includes(step)) {
        await p.waitForSelector('.exportActions button:nth-child(2):enabled', { timeout: 7000 });
        assert((await p.innerText('.sheet')).includes(no));
        if (step === 'sales') assert((await p.innerText('.sheet')).includes('Test bank'));
      }
      return rec;
    };
    const c = 'Vertex CNC',
      s = 'Vertex Tools',
      i = 'Valve cap',
      proc = 'Polish';
    try {
      // Company details, empty drafts and master records
      await go('settings');
      await fill('co0', 'Test office');
      await p.evaluate(() => (location.hash = 'bank'));
      await fill('co4', 'Test bank');
      await click('#profile .primary');
      await p.waitForSelector('body:not([inert])');
      for (const key of ['out', 'purchase', 'store']) {
        await go(key);
        if (key === 'store') {
          await fill('who', 'Workshop');
          await p.press('#who', 'Tab');
        }
        await fill('q', 5);
        await click('#entry button.link');
        await click('#lines button');
        assert.deepEqual(await p.evaluate(() => [picked.length, total]), [0, 0]);
        assert(await p.isDisabled('form footer .primary'));
      }
      for (const [k, name] of [
        ['customers', c],
        ['suppliers', s],
        ['items', i],
        ['process', proc],
      ]) {
        await go(k);
        await fill('f0', name);
        if (k === 'items') {
          await fill('f3', '8483');
          if (production) await fill('f4', '8414');
          await fill('f5', 100);
        } else if (k !== 'process') await fill('f1', 'Test address');
        await click('form footer .primary');
        await check();
        await p.waitForFunction(
          (name) => document.querySelector('main .scroll').innerText.includes(name),
          name,
        );
      }
      await go('opening');
      await pick('who', c);
      await fill('q', 500);
      await save('OB-0002', 500);
      await go('opening');
      await p.selectOption('#side', { index: 1 });
      await pick('who', s);
      await fill('q', 300);
      await save('OB-0003', 300);
      // Customer orders, billing and job work
      await go('orders');
      await pick('who', c);
      await fill('po', 'VX-90');
      await pick('item', i);
      if (production) assert.equal(await p.locator('#proc').count(), 0);
      else await pick('proc', proc);
      await fill('q', 100);
      await click('#entry button.link');
      await save('SO-0002', 10000);
      if (production) {
        step = 'sales';
        await click('dialog button:has-text("Create sales bill")');
        assert.equal(await p.inputValue('#who'), c);
        assert((await p.innerText('#body')).includes('VX-90'));
      } else await go('sales');
      await pick('who', c);
      await fill('b0', 20);
      if (production) {
        assert.equal(await p.innerText('#l0'), '80 Nos');
        assert.equal(await p.locator('#draft .draftLine').count(), 0);
        assert(await p.isDisabled('form footer .primary'));
        await click('#t0');
        assert.equal(await p.locator('#draft .draftLine').count(), 1);
        await click('#t0');
        assert.equal(await p.innerText('#l0'), '100 Nos');
        await fill('b0', 20);
        await click('#t0');
      }
      await fill('b0', 40);
      if (!production) await fill('discount', 10);
      const linked = await save(production ? 'INV-0233' : 'INV-0004', production ? 4720 : 4248);
      if (production) {
        assert.equal(linked.picked[0].hsn,'8414');
        assert.equal(await p.locator('.sheet tbody tr:first-child td:nth-child(4)').first().innerText(),'8414');
      }
      await go('sales');
      assert.equal(await p.evaluate(() => src[0].left), 60);
      await go('jobs');
      await fill('order', 'CUST-50');
      await pick('who', c);
      await pick('proc', proc);
      await pick('finished', 'Bearing sleeve');
      for (let [id, v] of Object.entries({ weight: 100, raw: 5000, scrap: 0.1, q: 200, rate: 20 }))
        await fill(id, v);
      await save('JO-0003', 4000);
      await go('delivery');
      await fill('b0', 30);
      if (production) await click('#t0'); else await fill('w0', 15);
      await save('DC-0005', 750);
      await go('returns');
      await fill('b0', 2);
      if (production) await click('#t0');
      await save('DC-0006', 0);
      await go('invoice');
      await click('#dc0');
      await save(production ? 'INV-0234' : 'INV-0005', 708);
      await go('collection');
      await pick('who', c);
      await click('#c0');
      await fill('a0', 200);
      await save('COL-0002', 200);
      // Supplier processing, purchases and stock
      await go('out');
      await pick('who', s);
      await pick('item', i);
      await pick('proc', proc);
      await fill('q', 50);
      await fill('rate', 10);
      await save('SDCOUT-0002', 500);
      await go('incoming');
      await pick('who', s);
      await fill('dc', 'VT-77');
      if (production) {await fill('b0',20); await fill('labour0',10); await click('#t0');} else {
      await click('.pendingChoices button');
      await fill('q', 20);
      await fill('rate', 10);
      }
      await save('SDCIN-0002', 200);
      await go('purchase');
      await pick('who', s);
      await fill('bill', 'VT-88');
      await pick('item', i);
      await fill('q', 10);
      if (production) {
        await fill('discount', 10);
        assert.equal(await p.evaluate(() => total), 1062);
        await fill('discount', 0);
      }
      await save('PUR-0002', 1180);
      await go('payment');
      await pick('who', s);
      await click('#c1');
      await fill('a1', 80);
      await click('#c0');
      await fill('a0', 100);
      if (production) await fill('bank','2027-01-15');
      await save('PAY-0002', 180);
      if (production) {
        assert.equal(await p.innerText('.payee'),s);
        assert.equal(await p.textContent('.chequeDigits'),'15012027');
        assert.equal(await p.innerText('.chequeAmount'),'180.00');
        await go('payment');
        assert.equal(await p.evaluate(()=>d.log.find(r=>r.f.no==='PAY-0002').f.bank),'2027-01-15');
      }
      for (const dir of [0, 1]) {
        await go('store');
        await fill('who', 'Workshop');
        await p.selectOption('#direction', { index: dir });
        await pick('item', 'Cutting oil');
        await fill('q', dir ? 1 : 3);
        await save('ST-000' + (3 + dir));
      }
      await go('reports');
      // Compare each report with independently calculated balances and verify both exports.
      for (const [key, expected] of Object.entries({
        ledger: [production ? '5728 Dr' : '5256 Dr', '1500 Cr'],
        bills: [production ? 'INV-0233' : 'INV-0004', production ? '4720' : '4248', '508', '120'],
        sales: [production ? '4720' : '4248', '708'],
        purchase: ['VT-88', '1180'],
        jobs: ['170 Nos', 'DC-0005', 'DC-0006'],
        supplier: ['30 Nos', 'VT-77'],
        orders: ['VX-90', '60 Nos'],
      })) {
        step = key + ' report';
        await p.evaluate((key) => (location.hash = key), key);
        await p.waitForFunction((key) => types[mode][0] === key, key);
        await fill('query', 'Vertex');
        await check();
        const result = await p.evaluate(() =>
          model.rows
            .map((x) => x.cells.join(' '))
            .join('|')
            .replace(/,|\.00/g, ''),
        );
        for (const t of expected)
          if (!result.includes(t)) errors.push(key + ' missing ' + t + ' ' + result.slice(-240));
        const valid = await p.evaluate(async () => {
          let file;
          const create = URL.createObjectURL,
            click = HTMLAnchorElement.prototype.click;
          try {
            URL.createObjectURL = (blob) => {
              file = blob;
              return create.call(URL, blob);
            };
            HTMLAnchorElement.prototype.click = () => {};
            await excel();
            const zip = await JSZip.loadAsync(await file.arrayBuffer());
            const xml = await zip.file('xl/worksheets/sheet1.xml').async('string');
            const sheet = new DOMParser().parseFromString(xml, 'application/xml');
            return (
              !sheet.querySelector('parsererror') &&
              sheet.querySelectorAll('row').length === model.rows.length + 4 &&
              xml.includes('Vertex')
            );
          } finally {
            URL.createObjectURL = create;
            HTMLAnchorElement.prototype.click = click;
          }
        });
        assert(valid, 'Excel export mismatch');
        await click('.reportTools button.primary');
        await p.waitForSelector('dialog[open]');
        assert((await p.innerText('dialog')).includes('Vertex'));
        await p.waitForSelector('.exportActions button:nth-child(2):enabled', { timeout: 8000 });
        await click('dialog button');
      }
      // Complete partial orders after the financial year boundary.
      await go('sales');
      await pick('who', c);
      await fill('b0', 61);
      assert(!(await p.evaluate(() => document.querySelector('form').checkValidity())));
      await fill('b0', 60);
      if (production) await click('#t0');
      if (production) {
        await fill('date', '2027-03-31');
        assert.equal(await p.inputValue('#no'), 'INV-0235');
      }
      await fill('date', '2027-04-01');
      await save('INV-0001', 7080);
      await go('sales');
      assert.equal(await p.evaluate(() => src.length), 0);
      await go('delivery');
      await pick('who', c);
      await fill('date', '2027-04-01');
      await fill('b0', 170);
      if (production) await click('#t0'); else await fill('w0', 85);
      await save('DC-0001', 4250);
      await go('invoice');
      await fill('date', '2027-04-01');
      await click('#dc0');
      await save('INV-0002', 4012);
      await go('invoice');
      assert.equal(await p.evaluate(() => src.length), 0);
      await go('reports');
      await p.evaluate(() => (location.hash = 'orders'));
      await p.waitForSelector('#state');
      await fill('query', 'Vertex');
      await p.selectOption('#state', 'Completed');
      assert((await p.innerText('#result')).includes('VX-90'));
      await fill('to', '2027-03-31');
      await p.selectOption('#state', 'Pending');
      assert((await p.innerText('#result')).includes('60 Nos'));
      await p.evaluate(() => (location.hash = 'sales'));
      await p.waitForSelector('#view');
      await fill('query', 'Vertex');
      await p.selectOption('#view', 'Tax details');
      assert.equal(await p.evaluate(() => model.rows.at(-1).cells.at(-1)), production ? 16520 : 16048);

      // Verify direct sales, a manual tax split and a payment allocated across two outward DCs.
      await go('sales');
      await pick('who', c);
      await click('#body button:has-text("without PO")');
      if (production) {
        assert.equal(await p.locator('#extras select').count(),1);
        assert.equal(await p.locator('#extras input[type=number]').first().inputValue(),'');
      }
      await p.locator('#extras input[type=number]').first().fill('2');
      await p.locator('#extras input[type=number]').last().fill('100');
      await fill('rate0', 0);
      await fill('rate1', 0);
      await fill('rate2', 18);
      if (production) await p.locator('#extras input[type=number]').last().fill('100.35');
      const direct = await save(production ? 'INV-0235' : 'INV-0006', production ? 237 : 236);
      if (production) {
        const materialCode = await p.evaluate(name => d.items.find(m=>m[0]===name)[4] || '—',direct.picked[0].item);
        assert.equal(direct.picked[0].hsn,materialCode);
        assert.equal(direct.tax.round, 0.17);
        assert(!/Discount/.test(await p.innerText('.sheet')));
      }
      assert.deepEqual(direct.tax.amounts, [0, 0, production ? 36.13 : 36]);
      await go('out');
      await pick('who', s);
      await pick('item', i);
      await fill('q', 10);
      await fill('rate', 10);
      await save('SDCOUT-0003', 100);
      await go('incoming');
      await pick('who', s);
      await fill('dc', 'VT-99');
      for (const [ref, qty] of [
        ['SDCOUT-0002', 15],
        ['SDCOUT-0003', 5],
      ]) {
        if (production) {
          const idx=await p.evaluate(ref=>src.findIndex(x=>x.origin===ref),ref);
          await fill('b'+idx,qty); await fill('labour'+idx,10); await click('#t'+idx);
        } else {
        await click('.pendingChoices button:has-text("' + ref + '")');
        await fill('q', qty);
        await fill('rate', 10);
        await click('#entry button.link');
      }
      }
      await save('SDCIN-0003', 200);
      await go('payment');
      await pick('who', s);
      await click('#c0');
      await fill('a0', 100);
      if (production) await p.selectOption('#method','Bank transfer');
      await save('PAY-0003', 100);
      assert.equal(await p.locator('#printCheque').count(),0);
      await go('reports');
      await p.evaluate(() => (location.hash = 'bills'));
      await p.waitForSelector('#state');
      await fill('query', 'Vertex Tools');
      assert.deepEqual(await p.evaluate(() => model.rows.map((x) => x.cells.slice(-4))), [
        [500, 350, 155, 195],
        [100, 50, 25, 25],
      ]);
      await go('delivery');
      await pick('who', c);
      const before = await p.evaluate(() => JSON.stringify(d.used));
      await click('#withoutJob');
      await pick('m1', 'Steel blank');
      await fill('kg1', 12.5);
      await fill('price1', 40);
      const unused = await save('DC-0007', 500);
      assert.equal(unused.f.who, c);
      assert.equal(unused.movement, 'UNUSED_MATERIAL');
      assert((await p.innerText('.sheet')).includes('Unused material returned'));
      await go('invoice');
      assert.equal(await p.evaluate(() => JSON.stringify(d.used)), before);
      assert(!(await p.evaluate((id) => d.sources.some((x) => x.originId === id), unused.id)));
      await go('reports');
      await p.evaluate(() => (location.hash = 'bills'));
      await p.waitForSelector('#state');
      await fill('query', 'Precision Tools');
      assert.deepEqual(await p.evaluate(() => model.rows[0].cells.slice(-4)), [100000, 200, 100, 100]);
      if (!production) {
        await Promise.all([p.waitForEvent('load'), p.getByText('Reset samples').click()]);
        await p.waitForSelector('#state');
        await fill('query', 'Vertex');
        assert.equal(await p.evaluate(() => model.rows.length), 0);
      }
      if (production && process.argv.includes('--database')) {
        await go('jobs');
        await click(phone ? '#phoneHead [aria-label="Saved records"]' : 'main [data-action^=historyList]');
        await click('dialog tr:has-text("JO-0003") button:has-text("Edit")');
        await fill('rate', 1);
        await click('form footer .primary');
        await p.waitForSelector('#entryWarning:has-text("collected")');
        await fill('rate', 25);
        await click('form footer .primary');
        await p.waitForSelector('dialog[open]');
        await go('collection');
        const amounts = await p.evaluate(() => d.log.filter(r => r.k === 'invoice' && r.picked.some(x => x.customerOrder === 'CUST-50')).map(r => r.total).sort((a,b)=>a-b));
        assert.deepEqual(amounts,[885,5015]);
        assert(await p.evaluate(() => d.sources.some(x => x.k === 'collection' && x.q === 885 && d.used[x.key] === 200)));
      }
      assert.deepEqual(errors, []);
      console.log(width, 'passed');
    } catch (e) {
      process.exitCode = 1;
      console.error(
        width,
        step,
        e.stack.slice(0, 330),
        errors,
        await p.evaluate(() => [...document.querySelectorAll(':invalid')].map((x) => x.id)).catch(() => []),
      );
    } finally {
      await p.close();
    }
  }
  try {
    await Promise.all([1280, 393, 384].map(run));
  } finally {
    await browser.close();
  }
})();
