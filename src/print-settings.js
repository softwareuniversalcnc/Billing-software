// Only millimetre offsets are device-specific. Payment details stay in the workspace.
const chequeAlignment = {
  read() { return JSON.parse(localStorage.getItem('ua.cheque.alignment.mm')); },
  save(x,y) { localStorage.setItem('ua.cheque.alignment.mm',JSON.stringify([x,y])); }
};
