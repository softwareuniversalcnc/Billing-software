listen(document,
  'input',
  (e) => {
    if (e.target.hasAttribute('data-tax-field')) taxEdit(e.target);
  },
  true,
);
listen(document, 'focusin', (e) => {
  if (e.target.hasAttribute('data-select')) e.target.select();
});
listen(document, 'change', (e) => {
  const el = e.target;
  if (el.id === 'mobile') go(el.value);
  if (el.hasAttribute('data-dc')) toggleDC(Number(el.dataset.dc), el.checked);
});
listen(document, 'click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || el.disabled || e.defaultPrevented) return;
  const action = el.dataset.action;
  const number = Number(action.match(/[0-9]+/)?.[0]);
  switch (action.split(/[:(]/)[0]) {
    case 'logout':
      return signOut();
    case 'print':
      return window.print();
    case 'dlg.close':
      return dlg.close();
    case 'historyList':
      return historyList();
    case 'masters':
      return masters(Number.isInteger(number) ? number : -1);
    case 'removeMaster':
      return removeMaster(number);
    case 'start':
      if (!flow) start();
      return;
    case 'addLine':
      return addLine();
    case 'remove-line':
      lines.splice(number, 1);
      return refresh();
    case 'view':
      return viewSaved(d.log[number]);
    case 'job-line':
      return switchJobLine(number);
    case 'editOrder':
      return editOrder(number);
    case 'toggleRow':
      return toggleRow(number);
    case 'manualLine':
      return manualLine();
    case 'remove-extra':
      el.closest('section').remove();
      return calc();
    case 'toggleAmounts':
      return toggleAmounts(el);
    case 'resetAmounts':
      return resetAmounts();
    case 'go':
      return go(action.split("'")[1]);
    case 'boot':
      return boot();
    case 'printReport':
      return printReport();
    case 'excel':
      return excel();
  }
});
