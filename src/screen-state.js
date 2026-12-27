let interacted = false;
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
  async sync() {
    const indicator = setTimeout(() => {
      if (!signal.aborted) document.body.classList.add('syncing');
    }, 300);
    try {
      const result = await fetch('/api/workspace?since=' + revision, { cache: 'no-store', signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]) });
      if (signal.aborted) return;
      if (result.status === 401) return location.reload();
      if (!result.ok) throw Error();
      const latest = await result.json();
      if (signal.aborted || saving || latest.revision < revision) return;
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
      if (!interacted && !dlg.open && !$('.draftStatus')) return showScreen(false);
      warnEntry('New records are available. Refresh to review them before saving.');
    } catch {
      if (!signal.aborted) warnEntry('Could not check for updates. Showing the last loaded records.');
    } finally {
      clearTimeout(indicator);
      if (!signal.aborted) document.body.classList.remove('syncing');
    }
  },
};
