function listen(node, type, handler, capture = false) {
  node.addEventListener(type, handler, { capture, signal });
}
const signOut = endSession;
let { data: snapshot, revision } = window.billingState;
let d = structuredClone(snapshot);
let saving = false;
function needsSetup() {
  const parties = supplier ? 'suppliers' : 'customers';
  const required = one('store')
    ? ['items']
    : one('opening')
      ? [$('#side')?.selectedIndex ? 'suppliers' : 'customers']
      : [parties];
  if (one('opening') && (d.customers.length || d.suppliers.length)) return false;
  if (one('orders', 'jobs', 'out', 'purchase')) required.push('items');
  const canReturn = one('jobs') && d.items.some(m => m[1] === 'Returnable items');
  if (one('out') || (one('jobs') && !canReturn)) required.push('process');
  const missing = required.find((key) => !d[key].length);
  const category = one('orders') ? 'Sales item' : one('jobs') ? 'Labour charge' : '';
  const itemMissing = category ? !canReturn && !d.items.some(row=>row[1] === category)
    : required.includes('items') && !d.items.some(row=>row[1] !== 'Returnable items');
  if (!missing && !itemMissing) return false;
  const key = missing || 'items';
  const noun = {
    customers: 'customer',
    suppliers: 'supplier',
    items: itemMissing && category ? category.toLowerCase() : 'item',
    process: 'process',
  }[key];
  main.innerHTML =
    topbar +
    '<section class="setup"><h2>Add ' +
    (noun === 'item' ? 'an ' : 'a ') +
    noun +
    ' to get started</h2><p>Save the details in Masters, then return to this screen.</p><a href="' +
    route(key) +
    '">Open ' +
    P.find((row) => row[0] === key)[1] +
    ' →</a></section>';
  return true;
}
listen(window, 'pageshow', (event) => {
  if (event.persisted) location.reload();
});
async function persist(plan,jobStatus) {
  if (saving) return false;
  saving = true;
  document.body.inert = true;
  const changes = {};
  if (jobStatus) changes.jobStatus = jobStatus;
  else if (plan) changes.log = {upsert:[plan.documents[0]],remove:[]};
  else for (const key of Object.keys(d)) {
    if (key === 'log' || key === 'sources') {
      const id = key === 'log' ? 'id' : 'key';
      const old = new Map(snapshot[key].map((row) => [row[id], row]));
      const upsert = d[key].filter((row) => {
        const before = old.get(row[id]);
        old.delete(row[id]);
        return JSON.stringify(before) !== JSON.stringify(row);
      });
      if (upsert.length || old.size) changes[key] = { upsert, remove: [...old.keys()] };
    } else if (JSON.stringify(d[key]) !== JSON.stringify(snapshot[key])) changes[key] = d[key];
  }
  try {
    const response = await fetch('/api/workspace', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ revision, changes }),
      signal: AbortSignal.timeout(20000),
    });
    if (response.status === 409) {
      alert('Another device saved changes. Reload before trying again.');
      location.reload();
      return false;
    }
    if (response.status === 401) {
      alert('Your session expired. Sign in again.');
      location.reload();
      return false;
    }
    if (response.status === 422) {
      d = structuredClone(snapshot);
      const { error } = await response.json();
      if (typeof warnEntry === 'function') warnEntry(error);
      else alert(error);
      return false;
    }
    if (!response.ok) throw Error();
    const result = await response.json();
    if (result.revision == null || result.revision === revision) throw Error();
    if (jobStatus) {
      applyJobStatus(d,result.statusChange);
    } else if (plan) {
      const updates = result.updates || plan;
      const docs = new Map(updates.documents.map(r => [r.id,r]));
      const sources = new Map(updates.sources.map(x => [x.key,x]));
      d.log = d.log.map(r => docs.get(r.id) || r);
      d.sources = d.sources.map(x => sources.get(x.key) || x);
      d.last = updates.documents[0].f.who;
    } else if (result.document) {
      d.sources = [...result.sources, ...d.sources.filter((x) => x.originId !== result.document.id)];
      d.log[0] = result.document;
    }
    window.clearEntryDraft?.();
    revision = result.revision;
    snapshot = structuredClone(d);
    window.billingState = { data: snapshot, revision };
    changesChannel?.postMessage(revision);
    return true;
  } catch {
    d = structuredClone(snapshot);
    alert('Save could not be confirmed. Check saved records before retrying.');
    return false;
  } finally {
    document.body.inert = false;
    saving = false;
  }
}
async function fetchLatestWorkspace() {
  const response = await fetch('/api/workspace', {
    cache: 'no-store', signal: AbortSignal.timeout(15000),
  });
  if (response.status === 401) {
    location.reload();
    return null;
  }
  if (!response.ok) throw Error();
  const latest = await response.json();
  if (!Number.isSafeInteger(latest.revision) || latest.revision < revision ||
      !latest.data?.used || !['sources','log','items','customers','suppliers','process']
        .every(key => Array.isArray(latest.data[key]))) throw Error();
  if (signal.aborted) return null;
  window.lastRead = Date.now();
  window.billingState = latest;
  return latest;
}
