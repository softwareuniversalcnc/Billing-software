// The first 232 invoices of FY 2026-27 were issued before the app went live.
export function nextSerial(series, fy, lastSerial) {
  const previouslyIssued = series === 'INV' && fy === '2026-27' ? 232 : 0;
  return Math.max(lastSerial, previouslyIssued) + 1;
}
