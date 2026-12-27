const recentId = history.state?.dashboard?.id;
if (recentId) {
  const record = d.log.find(r => r.id === recentId && r.k === k);
  if (record) preview(record, true);
}
let interacted = false, checking;
for (const type of ['input', 'change', 'pointerdown', 'keydown', 'focusin']) {
  listen(main, type, () => { interacted = true; }, true);
}
signal.addEventListener('abort', () => {
  clearTimeout(warningTimer);
  document.body.classList.remove('syncing');
});
return {
  key: k,
  get saving() { return saving; },
  get state() { return { d, src, picked, party, total, revision, types, mode, model, excel, signOut }; },
  pause() {
    checking?.abort();
    document.body.classList.remove('syncing');
  },
  async sync() {
    if (saving || $('main form')?.inert || $('#refreshReport')?.disabled) return;
    checking?.abort();
    const request = new AbortController();
    checking = request;
    const cancelled = () => signal.aborted || request.signal.aborted;
    const indicator = setTimeout(() => {
      if (!cancelled()) document.body.classList.add('syncing');
    }, 300);
    try {
      const result = await fetch('/api/workspace?since=' + revision, { cache: 'no-store', signal: AbortSignal.any([signal, request.signal, AbortSignal.timeout(15000)]) });
      if (cancelled()) return;
      if (result.status === 401) return location.reload();
      if (!result.ok) throw Error();
      const latest = await result.json();
      if (cancelled() || saving || $('main form')?.inert || $('#refreshReport')?.disabled || latest.revision < revision) return;
      if (!Number.isSafeInteger(latest.revision)) throw Error();
      if (!(latest.unchanged && latest.revision === revision) &&
          (!latest.data?.used || !['log','items','customers','suppliers','process','sources'].every(name => Array.isArray(latest.data[name])))) throw Error();
      window.lastRead = Date.now();
      if (latest.revision === revision) {
        if ($('.dbStatus')) $('.dbStatus').textContent = '✓ Turso connected · Records loaded at ' +
          new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
        return;
      }
      window.billingState = latest;
      if (one('reports') && !dlg.open && !main.contains(document.activeElement)) {
        return refreshReport(latest);
      }
      if (!interacted && !dlg.open && !$('.draftStatus')) return showScreen(false);
      if ($('#pendingStatus')) {
        $('#pendingStatus').textContent = 'New records available. Refresh to review them.';
        return;
      }
      warnEntry('New records are available. Refresh to review them before saving.');
    } catch {
      if (!cancelled()) warnEntry('Could not check for updates. Showing the last loaded records.');
    } finally {
      clearTimeout(indicator);
      if (checking === request && !signal.aborted) {
        checking = null;
        document.body.classList.remove('syncing');
      }
    }
  },
};
