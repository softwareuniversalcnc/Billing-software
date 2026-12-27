// Only the variable fields are printed on a pre-printed leaf. No signature or bank image.
function chequePreview(r,saved) {
  const {f,total} = r;
  const digits = /^\d{4}-\d\d-\d\d$/.test(f.bank || '') ? f.bank.split('-').reverse().join('') : '';
  const phrase = amountWords(total);
  show(`<section class=chequeControls>
    <h2>${saved ? 'Payment saved' : 'Cheque payment'} · ${esc(f.no)}</h2>
    <p><b>${esc(f.who)}</b> · ${money(total)}<br>Cheque date　${printDate(f.bank)}
    ${f.cheque ? '<br>Cheque no.　'+esc(f.cheque) : ''}</p>
    ${table('Bill | Amount paid',r.picked.map(x=>[esc(x.item),money(x.q)]))}
    <h2>Print on an Indian Bank cheque</h2>
    <p>Use a 203.2 × 93.13 mm detached cheque leaf, landscape, at 100% scale. Turn off margins, headers and footers.
    Test on plain paper cut to size and compare it with your cheque before printing. Only the filled fields will print.</p>
    <div class=chequeFrame><div class=leaf><div class=chequeInk>
      <div class=chequeDigits>${[...digits].map(n=>'<span>'+n+'</span>').join('')}</div>
      <div class=payee>${esc(f.who)}</div>
      <div class=wordsFirst></div><div class=wordsLast></div>
      <div class=chequeAmount>${money(total).slice(1)}</div>
    </div></div></div>
    <details><summary>Adjust print alignment</summary>
    <p>Positive values move the text right or down. Negative values move it left or up. Saved on this device.</p>
    <div class=offsets>${['Horizontal (mm)','Vertical (mm)'].map(t=>
      '<label>'+t+'<input type=number min=-5 max=5 step=0.1 value=0></label>').join('')}
    <button type=button id=resetOffset>Reset</button></div></details>
    <p role=alert id=chequeWarning></p>
    <button type=button class=primary id=printCheque>Print cheque</button>
  </section>`);
  dlg.classList.add('printing','chequeDialog');
  const ink = dlg.querySelector('.chequeInk');
  const printButton = $('#printCheque');
  const fields = [...dlg.querySelectorAll('.offsets input')];
  try {
    const offsets = chequeAlignment.read();
    if (Array.isArray(offsets)) fields.forEach((field,i)=>field.value=offsets[i] ?? 0);
  } catch {}
  const measure = document.createElement('canvas').getContext('2d');
  const fits = (text,width,pt) => {
    measure.font = 'bold '+pt+'pt Arial';
    return measure.measureText(text).width < (width-2)*96/25.4;
  };
  const fit = (selector,width) => {
    const el = ink.querySelector(selector);
    for (let pt=12;pt>=8;pt-=0.5) {
      if (fits(el.textContent,width,pt)) { el.style.fontSize=pt+'pt'; return true; }
    }
    return false;
  };
  const writeWords = () => {
    const parts = phrase.split(' ');
    for (let pt=11;pt>=8;pt-=0.5) {
      let split=parts.length;
      while(split && !fits(parts.slice(0,split).join(' '),112,pt)) split--;
      const and = parts.indexOf('and');
      if (split < parts.length && and > 0 && and <= split) split=and;
      if (!fits(parts.slice(split).join(' '),120,pt)) continue;
      ink.querySelector('.wordsFirst').textContent=parts.slice(0,split).join(' ');
      ink.querySelector('.wordsLast').textContent=parts.slice(split).join(' ');
      ink.style.fontSize=pt+'pt';
      return true;
    }
    return false;
  };
  const printable = fit('.payee',135) && fit('.chequeAmount',37) && writeWords();
  function position() {
    const ok = fields.every(el=>el.value!=='' && el.validity.valid);
    const error = !digits ? 'This payment has no valid cheque date.' :
      !printable ? 'The payment details do not fit this cheque. Please write it manually.' :
      !ok ? 'Enter adjustments between −5 and 5 mm in steps of 0.1 mm.' : '';
    $('#chequeWarning').textContent=error;
    printButton.disabled=!!error;
    dlg.classList.toggle('invalidCheque',!!error);
    if (!ok) return;
    const [x,y]=fields.map(el=>el.valueAsNumber);
    ink.style.transform='translate('+x+'mm,'+y+'mm)';
    try { chequeAlignment.save(x,y); } catch {}
  }
  fields.forEach(el=>el.oninput=position);
  $('#resetOffset').onclick=()=>{fields.forEach(el=>el.value=0);position();};
  printButton.onclick=()=>window.print();
  const frame=dlg.querySelector('.chequeFrame');
  const scale=()=>frame.querySelector('.leaf').style.setProperty('--fit',Math.min(1,frame.clientWidth*25.4/(203.2*96)));
  const observer=new ResizeObserver(scale);
  observer.observe(frame);
  scale();
  position();
  dlg.onclose=()=>{
    observer.disconnect();
    dlg.classList.remove('printing','chequeDialog','invalidCheque');
  };
}
