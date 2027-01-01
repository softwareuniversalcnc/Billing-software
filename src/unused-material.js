// Unused material goes on its own customer challan, outside job and invoice allocation.
function offerMaterialReturn() {
  const heading = $('#body h2');
  const button = document.createElement('button');
  button.id = 'withoutJob';
  button.type = 'button';
  button.textContent = '＋ DC without JO';
  button.onclick = () => {
    if (!d.items.some(x => x[1] !== 'Returnable items')) return warnEntry('Add the material in Masters → Items first.');
    if (picked.length && !confirm('Clear the finished pieces and start a separate material DC?')) return;
    src = [];
    $('#body').innerHTML = card(
      2,
      'Unused material · DC without JO',
      '<p>Return unused material to this customer. This DC does not change a job balance or create labour charges.</p>' +
        '<div id="materials"></div><div class="materialActions"><button type="button" id="moreMaterial">＋ Add material</button><button type="button" id="resumeJob">Back to job orders</button></div><div id=draft class=balance></div>',
    );
    $('#moreMaterial').onclick = addMaterial;
    $('#resumeJob').onclick = () => {
      if (!picked.length || confirm('Discard this material draft and return to job orders?')) refresh();
    };
    addMaterial();
  };
  heading.after(button);
}
let materialSeq = 0;
function addMaterial() {
  const n = ++materialSeq;
  const box = document.createElement('section');
  box.className = 'materialRow';
  box.innerHTML =
    grid(
      field('m' + n, 'Material', '', d.items.filter(x => x[1] !== 'Returnable items').map(x => x[0])) +
        num('kg' + n, 'Weight (kg)', '') +
        num('price' + n, 'Material value per kg (₹)', ''),
    ) + '<button type="button" class="link">Remove</button>';
  $('#materials').append(box);
  box.querySelector('input[type=number]').min = '0.000001';
  box.querySelector('button').onclick = () => {
    box.remove();
    calc();
  };
  calc();
}
function materialDraft() {
  const list = all('.materialRow')
    .map((box) => {
      const name = box.querySelector('select').value;
      const item = d.items.find((x) => x[0] === name);
      const [weight, price] = box.querySelectorAll('input[type=number]');
      return {
        item: name,
        hsn: item?.[3] || '—',
        q: +weight.value,
        kg: +weight.value,
        u: 'Kg',
        r: +price.value,
        ref: 'No JO',
        process: 'Unused material',
        movement: 'UNUSED_MATERIAL',
      };
    })
    .filter((x) => x.q > 0);
  $('#draft').textContent = list.length
    ? list.map((x) => x.item + ' · ' + x.q + ' kg').join(' / ')
    : 'Enter the weight of the material being returned.';
  return list;
}
