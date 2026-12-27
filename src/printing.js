function words(n) {
  const a =
      'Zero One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve Thirteen Fourteen Fifteen Sixteen Seventeen Eighteen Nineteen'.split(
        ' ',
      ),
    b = '- - Twenty Thirty Forty Fifty Sixty Seventy Eighty Ninety'.split(' ');
  if (n < 20) return a[n];
  if (n < 100) return b[Math.floor(n / 10)] + (n % 10 ? ' ' + a[n % 10] : '');
  for (let [v, t] of [
    [1e7, 'Crore'],
    [1e5, 'Lakh'],
    [1000, 'Thousand'],
    [100, 'Hundred'],
  ])
    if (n >= v) return words(Math.floor(n / v)) + ' ' + t + (n % v ? ' ' + words(n % v) : '');
}
function paper(r, saved) {
  let { k: type, f, picked: l, sub, total } = r,
    sale = type == 'sales',
    lab = type == 'invoice',
    bill = sale || lab,
    out = type == 'out',
    dc = type == 'delivery',
    person = r.person || (out ? d.suppliers : d.customers).find((x) => x[0] == f.who) || [],
    co = (r.co || d.co || []).map(esc),
    name = out
      ? 'Supplier DC Out'
      : bill
        ? 'Tax Invoice'
        : dc
          ? 'Delivery Challan'
          : 'Material / Scrap Return Challan',
    label = out
      ? 'Sent for processing'
      : sale
        ? 'Sales bill'
        : lab
          ? 'Labour charges only • Not for sale'
          : dc
            ? r.movement === 'UNUSED_MATERIAL'
              ? 'Unused material returned • No job order'
              : 'Processed goods returned • Material value only'
            : 'Customer material returned • Not for sale',
    fmt = (v) => money(v).slice(1),
    date = (s) => (s ? s.split('-').reverse().join('/') : '—'),
    split = f.mode != 'IGST',
    rate = +f.gst / (split ? 2 : 1),
    taxPart = Math.round(sub * rate) / 100,
    round = total - sub - taxPart * (split ? 2 : 1);
  let sheets = [];
  let tx = r.tax;
  let shown = tx
    ? taxes
        .map((t, i) => [t + ' @ ' + tx.rates[i] + '%', tx.amounts[i]])
        .filter((x, i) => x[1] || tx.rates[i])
    : [];
  if (tx?.discount)
    shown.push(['Total including tax', tx.inclusive], ['Discount (' + tx.percent + '%)', -tx.discount]);
  if (tx?.adjustment) shown.unshift(['Taxable adjustment', tx.adjustment]);
  for (let offset = 0; offset < l.length; offset += 9) {
    let last = offset + 9 >= l.length;
    let lines = l
      .slice(offset, offset + 9)
      .map(
        (x, i) =>
          '<tr><td>' +
          (offset + i + 1) +
          '</td><td>' +
          esc(
            out
              ? d.items.find((m) => m[0] === x.item)?.[6] || '—'
              : x.customerOrder
                ? [x.customerOrder, x.customerRef].filter(Boolean).join(' · ')
                : lab
                ? x.job
                : sale
                  ? x.ref || '—'
                  : documentNumber(x.ref) || '—',
          ) +
          (sale && x.ref ? '<br>' + date(x.date) : '') +
          '</td><td>' +
          (x.unmachined ? 'Unmachined · ' : '') + esc(x.item) +
          (lab ? '<br><b>' + esc(documentNumber(x.ref)) + '</b><br>' + date(x.date) : '') +
          '</td><td>' +
          esc(x.hsn || '—') +
          '</td><td>' +
          esc(x.process) +
          '</td><td>' +
          x.q +
          ' ' +
          esc(x.u) +
          '</td><td>' +
          (out || bill || dc ? fmt(x.r) : '—') +
          '</td><td>' +
          (out || bill || dc ? fmt(x.r * x.q) : '—') +
          '</td></tr>',
      )
      .join('');
    let tot = bill
      ? [
          'Taxable value',
          ...(split ? ['CGST @ ' + rate + '%', 'SGST @ ' + rate + '%'] : ['IGST @ ' + rate + '%']),
          'Round off',
        ]
      : [out ? 'Total value' : 'Material value'];
    let values = bill ? [sub, taxPart, ...(split ? [taxPart] : []), round] : [sub];
    if (bill && tx) {
      tot = ['Taxable value', ...shown.map((x) => x[0]), 'Round off'];
      values = [tx.taxable, ...shown.map((x) => x[1]), tx.round];
    }
    sheets.push(
      '<div class=sheet><div class=copy>Original　 ·　 ' +
        (1 + offset / 9) +
        ' / ' +
        Math.ceil(l.length / 9) +
        '</div><div class=letter><strong>UNIVERSAL AUTOMATION</strong><br>' +
        (co[0] || 'Company address pending') +
        '<br>' +
        (co[1] || 'Phone pending') +
        '　 ' +
        (co[2] || 'Email pending') +
        '<br><b>GSTIN　' +
        (co[3] || 'Pending') +
        '</b></div>' +
        '<div class=pair><div><b>' +
        (out ? 'Supplier (Receiver)' : 'Details of Receiver (Billed to)') +
        '</b><br>' +
        esc(f.who) +
        '<br>' +
        esc(person[1]) +
        '<br>GSTIN　' +
        esc(person[2]) +
        '<br>Vehicle No.　' +
        esc(f.vehicle || '—') +
        '</div><div><center><b><u>' +
        name +
        '</u></b></center><br>' +
        (bill ? 'Invoice' : 'Challan') +
        ' No.　' +
        esc(documentNumber(f.no)) +
        '<br>Date　' +
        date(f.date) +
        '<br>' +
        (bill ? 'Electronic Ref. No.　' + esc(f.electronic || '—') : 'Purpose　' + label) +
        '</div></div>' +
        '<div class=pair><div><b>Details of Consignee (Shipped to)</b><br>' +
        esc(f.ship || (out ? 'Supplier address above' : 'Above billing address')) +
        '</div><div>' +
        (bill
          ? '<b><u>Our Bank Details</u></b><br>' +
            ['Bank name', 'Branch', 'Account No.', 'IFSC']
              .map((s, i) => s + '　' + (co[i + 4] || 'Pending'))
              .join('<br>')
          : out
            ? '<b>Dispatch details</b><br>Return after processing'
            : '<b>Return details</b><br>' +
              label +
              (r.movement === 'UNUSED_MATERIAL' ? '' : '<br>For machining work')) +
        '</div></div>' +
        '<table><colgroup>' +
        [5, 14, 22, 10, 13, 10, 12, 14].map((w) => '<col class="col' + w + '">').join('') +
        '</colgroup><thead><tr>' +
        [
          'S.No',
          out ? 'Item code' : sale ? 'PO & Date' : lab ? 'Order / Ref.' : 'Job / Material',
          'Description of Goods',
          'HSN / SAC',
          'Process',
          'Qty',
          dc ? 'Material rate' : 'Rate per unit',
          'Amount (₹)',
        ]
          .map((s) => '<th>' + s + '</th>')
          .join('') +
        '</tr></thead><tbody>' +
        lines +
        '<tr class=space>' +
        Array.from(
          { length: 8 },
          (_, i) => '<td>' + (i == 1 ? 'E & O.E.' : i == 2 ? label : '') + '</td>',
        ).join('') +
        '</tr></tbody></table>' +
        (last
          ? '<div class=pair><div>' +
            (bill
              ? '<b><u>Amount in words</u></b><br>Rupees ' +
                words(Math.floor(total)) +
                (Math.round(total * 100) % 100
                  ? ' and ' + words(Math.round(total * 100) % 100) + ' paise'
                  : '') +
                ' only'
              : label) +
            '</div><div>' +
            (out || dc || bill
              ? tot.map((t, i) => row(t + '<span>' + fmt(values[i]) + '</span>')).join('')
              : l.map((x) => esc(x.item) + '　' + x.q + ' ' + esc(x.u)).join('<br>')) +
            '</div></div>'
          : '') +
        '<div class=sign><div><u>Declaration</u><br>We declare that the particulars shown in this document are true and correct.</div><div>Receiver’s signature</div><div>' +
        row(
          '<b>' +
            (last ? (bill ? 'Total' : out ? 'Total value' : dc ? 'Material value' : 'Return') : 'Continued') +
            '</b><b>' +
            (last && (out || dc || bill) ? money(total) : '') +
            '</b>',
        ) +
        '<br>For Universal Automation<br><br>Authorised signatory</div></div></div>',
    );
  }
  show(
    '<div class="row controls"><b>' +
      (saved ? 'Saved · ' : '') +
      name +
      '　' +
      esc(documentNumber(f.no)) +
      '</b>' +
      '<div class=exportActions><button class=primary disabled>Share PDF</button><button disabled>Download PDF</button><button data-action="print">Print</button><button>Zoom in</button></div><small role=status>Preparing PDF…</small>' +
      '</div>' +
      sheets.join(''),
  );
  dlg.classList.add('printing');
  dlg.classList.remove('magnify');
  dlg.onclose = () => dlg.classList.remove('printing', 'magnify');
  preparePDF(documentNumber(f.no) + '_FY' + fiscalYear(f.date));
}

async function preparePDF(no) {
  const tools = dlg.querySelector('.controls');
  const [share, download, print, zoom] = tools.querySelectorAll('button');
  const status = tools.querySelector('small');
  const pages = Array.from(dlg.querySelectorAll('.sheet'));
  zoom.onclick = () => {
    let large = dlg.classList.toggle('magnify');
    zoom.textContent = large ? 'Fit page' : 'Zoom in';
    dlg.scrollLeft = 0;
  };
  dlg.scrollTop = dlg.scrollLeft = 0;
  share.disabled = download.disabled = true;
  const temp = document.createElement('div');
  temp.style.cssText = 'position:fixed;left:-3000px;top:0;width:800px;pointer-events:none;background:white';
  document.body.append(temp);
  try {
    if (!window.jspdf || !window.html2canvas) {
      await Promise.all([loadScript('vendor/html2canvas.min'), loadScript('vendor/jspdf.umd.min')]);
    }
    const doc = new window.jspdf.jsPDF({ format: 'a4', unit: 'mm', compress: true });
    doc.setProperties({ title: 'Universal Automation · ' + no });
    for (let i = 0; i < pages.length; i++) {
      if (!tools.isConnected) return;
      const sheet = pages[i].cloneNode(true);
      sheet.style.cssText = 'zoom:1;margin:0;width:192mm;min-height:275mm';
      temp.replaceChildren(sheet);
      const canvas = await html2canvas(sheet, {
        scale: 2,
        windowWidth: 1080,
        windowHeight: 1500,
        logging: false,
        backgroundColor: '#fff',
        scrollX: 0,
        scrollY: 0,
      });
      if (i) doc.addPage();
      let factor = Math.min(192 / canvas.width, 277 / canvas.height);
      doc.addImage(
        canvas.toDataURL('image/jpeg', 0.96),
        'JPEG',
        (210 - canvas.width * factor) / 2,
        9,
        canvas.width * factor,
        canvas.height * factor,
      );
      canvas.width = canvas.height = 1;
    }
    const file = new File([doc.output('arraybuffer')], no + '.pdf', { type: 'application/pdf' });
    download.disabled = false;
    download.onclick = () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = file.name;
      tools.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    };
    if (!navigator.share || !navigator.canShare?.({ files: [file] })) {
      share.hidden = true;
      share.style.display = 'none';
      download.classList.add('primary');
      status.textContent = 'Direct sharing is unavailable here. Download the PDF to share it.';
      return;
    }
    status.textContent = '';
    share.disabled = false;
    share.onclick = async () => {
      try {
        await navigator.share({ files: [file], title: no });
      } catch (e) {
        if (e.name !== 'AbortError') status.textContent = 'Sharing unavailable. Download the PDF instead.';
      }
    };
  } catch (e) {
    console.error(e);
    status.textContent = 'PDF preparation failed. Choose Print to save a copy.';
  } finally {
    temp.remove();
  }
}
