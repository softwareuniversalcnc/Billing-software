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
async function preparePDF(no) {
  const tools = dlg.querySelector('.controls');
  const [share, download, print, zoom] = tools.querySelectorAll('.exportActions button');
  const generation = tools.pdfGeneration = Symbol();
  const current = () => tools.isConnected && dlg.open && tools.pdfGeneration === generation;
  zoom.textContent = dlg.classList.contains('magnify') ? 'Fit page' : 'Zoom in';
  const status = tools.querySelector('small');
  const pages = Array.from(dlg.querySelectorAll('.sheet'));
  zoom.onclick = () => {
    let large = dlg.classList.toggle('magnify');
    zoom.textContent = large ? 'Fit page' : 'Zoom in';
    dlg.scrollLeft = 0;
  };
  dlg.scrollTop = dlg.scrollLeft = 0;
  share.disabled = download.disabled = true;
  share.onclick = download.onclick = null;
  status.textContent = 'Preparing PDF…';
  const temp = document.createElement('div');
  temp.style.cssText = 'position:fixed;left:-3000px;top:0;width:800px;pointer-events:none;background:white';
  document.body.append(temp);
  try {
    if (!window.jspdf || !window.html2canvas) {
      tools.pdfLibraries ??= Promise.all([loadScript('vendor/html2canvas.min'), loadScript('vendor/jspdf.umd.min')]);
      await tools.pdfLibraries;
    }
    const doc = new window.jspdf.jsPDF({ format: 'a4', unit: 'mm', compress: true });
    doc.setProperties({ title: 'Universal Automation · ' + no });
    for (let i = 0; i < pages.length; i++) {
      if (!current()) return;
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
      if (!current()) {
        canvas.width = canvas.height = 1;
        return;
      }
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
    if (!current()) return;
    console.error(e);
    status.textContent = 'PDF preparation failed. Choose Print to save a copy.';
  } finally {
    temp.remove();
  }
}
