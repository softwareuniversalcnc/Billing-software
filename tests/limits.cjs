const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const attach = require('./api-fixture.cjs');
async function run(browser, width) {
  const p = await browser.newPage({
    viewport: { width, height: 840 },
    hasTouch: width < 700,
    isMobile: width < 700,
  });
  const errors = [];
  p.on('pageerror', (err) => errors.push(err.message));
  p.on('dialog', (dlg) => {
    if (dlg.type() === 'confirm' && dlg.message().startsWith('Update JO-')) return dlg.accept();
    errors.push(dlg.message());
    dlg.dismiss();
  });
  p.setDefaultTimeout(4500);
  const go = await attach(p);
  const fill = (id, value) => p.fill('#' + id, String(value));
  const click = (s) => (width < 700 ? p.tap(s) : p.click(s));
  async function save() {
    await click('form footer .primary');
    await p.waitForSelector('dialog[open]');
    return p.evaluate(() => d.log[0]);
  }
  async function reject(id, value, pattern) {
    const field = p.locator('#' + id);
    const layout = () => field.evaluate(el => {
      const cells = el.closest('tr')?.cells || [el.parentElement, el];
      return [...cells].map(c => [c.offsetWidth, c.offsetHeight]);
    });
    const before = await layout();
    await fill(id, value);
    assert.deepEqual(await layout(), before, p.url() + ' warning shifted ' + id);
    assert.equal(await field.getAttribute('aria-invalid'), 'true');
    assert.match(await p.textContent('#error-' + id), pattern);
    assert.equal(await p.inputValue('#' + id), '');
    assert.match(await p.innerText('#entryWarning'), pattern);
    assert(await p.locator('#' + id).evaluate((el) => !el.validity.valid));
    const box = await p.locator('#entryWarning').boundingBox();
    assert(box.y < 40 && box.x >= 0 && box.x + box.width <= width);
  }
  for (const page of ['opening', 'orders', 'purchase', 'store']) {
    await go(page);
    await reject('q', -1, /positive/);
  }
  await go('jobs');
  assert.equal(await p.inputValue('#order'), '');
  assert.equal(await p.inputValue('#ref'), '');
  assert(await p.locator('#order').evaluate(el => el.required && !el.validity.valid));
  await fill('order', 'CUST-50');
  assert.equal(await p.inputValue('#ref'), 'CUST-50');
  assert(await p.locator('#ref').evaluate(el=>el.required));
  await reject('q', -1, /positive/);
  await fill('q', 1500);
  await fill('weight', 750);
  await fill('raw', 15000);
  await fill('scrap', 0.1);
  const job = await save();
  const ids = [];
  for (let n = 0; n < 3; n++) {
    await go('delivery');
    const index = await p.evaluate((id) => src.findIndex((x) => x.originId === id), job.id);
    assert(index >= 0);
    if (n === 2) {
      await reject('b' + index, 600, /500 Nos remaining/);
      assert.equal(await p.evaluate(() => picked.length), 0);
    }
    await fill('b' + index, 500);
    await click('#t' + index);
    const dc = await save();
    assert.equal(dc.picked[0].originId, job.id);
    ids.push(dc.id);
  }
  assert.equal(new Set(ids).size, 3);
  await go('delivery');
  assert(!(await p.evaluate((id) => src.some((x) => x.originId === id), job.id)));
  await go('invoice');
  const refs = await p.evaluate(() => [...new Set(src.map((x) => x.originId))]);
  const selected = [...ids, refs.find((id) => !ids.includes(id))];
  for (const id of selected) await click('#dc' + refs.indexOf(id));
  assert((await p.innerText('#body')).includes(job.f.no));
  assert.equal(await p.locator('#discount,#rounding,#netvalue').count(), 0);
  await click('#taxPanel [data-action^=toggleAmounts]');
  await fill('tax1', 0);
  for (const [amount, expected] of [[1.49, '− ₹0.49'],[1.50, '+ ₹0.50'],[2, '₹0.00']]) {
    await fill('tax0', amount);
    assert.equal(await p.innerText('#outrounding'), expected);
  }
  await fill('tax0', 1.85);
  assert.match(await p.innerText('#outrounding'), /\+ ₹0.15/);
  await click('#taxPanel [data-action^=toggleAmounts]');
  const inv = await save();
  assert.equal(inv.tax.round, 0.15);
  assert.equal(inv.total, Math.round(inv.tax.inclusive));
  assert.equal(inv.picked.length, 4);
  assert.equal(inv.picked.filter((x) => x.jobOrderId === job.id).length, 3);
  assert.equal(
    inv.picked.reduce((sum, x) => sum + x.q, 0),
    1620,
  );
  await go('invoice');
  assert.equal(await p.evaluate(() => src.length), 0);
  await go('returns');
  const scrap = await p.evaluate(
    (id) => src.findIndex((x) => x.originId === id && x.item === 'Scrap'),
    job.id,
  );
  await reject('b' + scrap, 151, /150 Kg remaining/);
  await fill('b' + scrap, 1.5);
  await click('#t' + scrap);
  assert.equal((await save()).picked[0].q, 1.5);
  if (process.argv.includes('--database')) {
    const history = async (doc, action) => {
      await click(width < 700 ? '#phoneHead [aria-label="Saved records"]' : 'main [data-action^=historyList]');
      await click('dialog tr:has-text("' + doc + '") button:has-text("' + action + '")');
    };
    await go('jobs');
    await history(job.f.no, 'Edit');
    assert.equal(await p.inputValue('#q'), '1500');
    await fill('q', 1499);
    await click('form footer .primary');
    await p.waitForSelector('#entryWarning:has-text("1500")');
    await fill('q', 1600);
    await fill('order', 'PO-CHANGE');
    await fill('ref', 'REF-CHANGE');
    await fill('raw', 32000);
    await p.reload();
    await p.waitForSelector('#order');
    assert.equal(await p.inputValue('#order'), 'PO-CHANGE');
    await click('form footer .primary');
    await p.waitForSelector('dialog[open]');
    await go('delivery');
    const changed = await p.evaluate(id => src.find(x => x.originId === id),job.id);
    assert.equal(changed.left,100);
    assert.equal(changed.r,20);
    const log = await p.evaluate(() => d.log);
    const issued = log.find(r => r.id === inv.id);
    assert.equal(issued.total,inv.total);
    assert.equal(issued.picked.filter(x => x.customerRef === 'REF-CHANGE').length,3);
    assert(log.some(r => r.k === 'returns' && r.picked.some(x => x.ref === 'PO-CHANGE · Scrap')));
    for (const id of ids) {
      const doc = log.find(r => r.id === id);
      assert.equal(doc.total,10000);
      assert.equal(doc.picked[0].q,500);
    }
    await history(log.find(r => r.id === ids[0]).f.no,'View');
    await p.waitForSelector('.sheet');
    assert.match(await p.innerText('.sheet'),/Ord. No: PO-CHANGE\s+Ref. No: REF-CHANGE/);
    await go('invoice');
    await history(inv.f.no, 'View');
    await p.waitForSelector('.sheet');
    assert.match(await p.innerText('.sheet'),/REF-CHANGE/);
    assert.doesNotMatch(await p.innerText('.sheet'),/PO-CHANGE|Ord. No:/);
  }
  await go('sales');
  const ix = await p.evaluate(() => src.findIndex((x) => x.left === 700));
  await reject('b' + ix, 701, /700 Nos remaining/);
  await fill('b' + ix, 700);
  assert.equal(await p.locator('#discount,#rounding,#netvalue').count(), 0);
  await go('purchase');
  await reject('discount', 101, /100%/);
  await go('out');
  await reject('q', 1.5, /whole number/);
  await reject('q', -2, /positive/);
  await go('incoming');
  await reject('b0', 381, /380 Nos remaining/);
  await fill('b0', 380);
  await fill('dc', 'T-25');
  await fill('labour0', 10);
  await click('#t0');
  assert.equal((await save()).picked[0].q, 380);
  for (const page of ['collection', 'payment']) {
    await go(page);
    await click('#c0');
    await reject('a0', await p.evaluate(() => src[0].left + 1), /still due/);
  }
  assert.deepEqual(errors, []);
  console.log(width, 'quantity and job links passed');
  await p.close();
}
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  try {
    await Promise.all([1280, 393, 384].map((w) => run(b, w)));
  } finally {
    await b.close();
  }
})();
