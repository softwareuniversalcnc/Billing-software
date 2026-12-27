function mountDashboard(signal) {
  const icons={
   home:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
   receipt:'M5 3h14v18l-3-2-4 2-4-2-3 2z M9 8h6M9 12h6',
   cube:'M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5M12 12v10M7 5l9 5',
   report:'M4 3v17h17 M8 15v-4m5 4V5m5 10V8',
   gear:'M9 4l1-2h4l1 2 2 1 2-.5 2 3.5-1.5 2v4l1.5 2-2 3.5-2-.5-2 1-1 2h-4l-1-2-2-1-2 .5L3 16l1.5-2v-4L3 8l2-3.5 2 .5z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
   trend:'M3 17l6-6 4 4 8-9 M15 6h6v6',
   cart:'M2 4h3l3 12h11l3-9H6 M10 20a1 1 0 1 1-2 0 1 1 0 0 1 2 0 M19 20a1 1 0 1 1-2 0 1 1 0 0 1 2 0',
   receive:'M18 5L6 17M6 6v11h11',send:'M6 18L18 6M7 6h11v11',
   arrow:'M5 12h14m-6-6 6 6-6 6',next:'M9 6l6 6-6 6',
   calendar:'M4 5h16v16H4z M8 3v4m8-4v4M4 10h16M8 14h2m4 0h2m-8 3h2',
   jobs:'M9 5H5v16h14V5h-4M9 3h6v4H9z M9 12h6m-6 4h4',
   truck:'M2 6h13v11H8M4 17H2V6M15 9h4l3 4v4h-2m-5 0h1 M8 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M20 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
   invoice:'M5 3h10l4 4v14H5z M14 3v5h5 M9 12h6m-6 4h6',
   plus:'M5 12h14M12 5v14',
   return:'M4 10l5-5M4 10l5 5M4 10h11a5 5 0 0 1 0 10h-4',
   phone:'M6 4q0-2 2-2h8q2 0 2 2v16q0 2-2 2H8q-2 0-2-2z M11 18h2',
   edit:'M4 16L17 3l4 4L8 20l-5 1z M14 6l4 4',
   reset:'M4 11a8 8 0 1 1 2 6M4 5v6h6',close:'M6 6l12 12M6 18L18 6',
   sun:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  };
  const glyph=id=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[id]+'"/></svg>';
  const safe=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
  const rupees=n=>'₹'+n.toLocaleString('en-IN',{maximumFractionDigits:2,minimumFractionDigits:n%1?2:0});
  const titles=Object.fromEntries(pages.map(x=>x.split('|').slice(0,2)));
  const navItems=[['home','Dashboard','home'],['sales','Transactions','receipt'],['items','Masters','cube'],['reports','Reports','report'],['settings','Settings','gear']];
  const labels={sales:'Sales bill',orders:'Sales order',invoice:'Invoice against DC',delivery:'Delivery challan',returns:'Scrap return',out:'Supplier DC out',incoming:'Supplier DC in',jobs:'Job order',collection:'Collection',payment:'Payment',purchase:'Purchase',opening:'Opening balance'};

  let period = 6, showAll = false, day;
  const $ = selector => document.querySelector(selector);
  function render(){
    const scroll = $('.dashScroll')?.scrollTop || 0;
    const d = window.billingState.data;
    const now = new Date();
    day = now.toDateString();
    const year = now.getFullYear() - Number(now.getMonth() < 3);
    const dates = Array.from({length:6}, (_,i) => new Date(now.getFullYear(),now.getMonth()-5+i,1));
    const months = dates.map(date => date.toLocaleDateString('en-IN',{month:'short'}));
    const monthCode = i => dates[i].getFullYear()+'-'+String(dates[i].getMonth()+1).padStart(2,'0');
    document.title = 'Dashboard · Universal Automation';
    const sum=(rows,fn)=>+rows.reduce((s,x)=>s+fn(x),0).toFixed(2);
    const totals=months.map((_,i)=>{
      const rows=d.log.filter(x=>x.f.date.startsWith(monthCode(i)));
      return [['sales','invoice'],['purchase']].map(kinds=>sum(rows.filter(x=>kinds.includes(x.k)),x=>x.total));
    });
    const balance=k=>sum(d.sources.filter(x=>x.k===k),x=>x.q-(d.used[x.key]||0));
    const pending=k=>d.sources.filter(x=>x.k===k&&x.q-(d.used[x.key]||0)>0.00001&&(k!=='returns'||x.ref.endsWith('Scrap')));
    const count=k=>new Set(pending(k).map(x=>x.originId)).size;
    const dues=sum(pending('invoice'),x=>(x.q-(d.used[x.key]||0))*x.r);
    const cards=[
      ['Sales this month',totals[5][0],'trend','blue','data-report="sales" data-month="'+monthCode(5)+'"'],
      ['Purchases this month',totals[5][1],'cart','purple','data-report="purchase" data-month="'+monthCode(5)+'"'],
      ['Customers owe us',balance('collection'),'receive','green','data-role="Customers"'],
      ['We owe suppliers',balance('payment'),'send','orange','data-role="Suppliers"']
    ];
    const work=[
      ['Sales orders','sales','receipt','reports','orders'],
      ['Job orders','delivery','jobs','reports','jobs'],
      ['Unbilled DCs','invoice','invoice','invoice'],
      ['Supplier DCs','incoming','truck','reports','supplier'],
      ['Scrap returns','returns','return','returns']
    ];
    const shortcuts=[['sales','Sales bill','receipt'],['jobs','Job order','jobs'],['delivery','Delivery challan','truck'],['invoice','Invoice against DC','invoice'],['collection','Collection','receive'],['payment','Payment','send']];
    const drafts=Object.entries(paths).flatMap(([key,path]) => {
      try {
        const draft = draftStore.read(path.split('/')[1]);
        if (draft?.values) return [[key,draft]];
      } catch { /* Storage can be disabled. */ }
      return [];
    });
    const nav=phone=>navItems.map(([k,label,icon],i)=>'<button data-go="'+k+'" class="'+(!i?'active':'')+'">'+glyph(icon)+(phone?['Home','Entries','Masters','Reports','Settings'][i]:label)+'</button>').join('');
    const hour=now.getHours();
    const greeting=hour<12?'morning':hour<17?'afternoon':'evening';
    document.body.innerHTML=`
      <header class="dashHead" id="dashHead">
        <div class="logo"><b>UA</b>Universal Automation</div>
        <nav>${nav(false)}</nav>
        <div class="dashTools">
          <button id="syncNow" title="Check for updates">Updated</button>
          <button id="exitDashboard">Sign out</button>
        </div>
      </header>
      <div class="dashScroll"><main id="overview">
        <div class="welcome"><h1>Good ${greeting}${glyph('sun')}</h1><div>${glyph('calendar')}${now.toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'short',year:'numeric'})} <span>FY ${year}–${String(year+1).slice(-2)}</span></div></div>
        <div class="summaryGrid">${cards.map(([label,n,icon,color,attrs])=>`
          <button class="metric ${color}" data-go="reports" ${attrs}>
            <span class="metricIcon">${glyph(icon)}</span><span class="metricText"><span>${label}</span><strong>${rupees(n)}</strong></span>${glyph('next')}
          </button>`).join('')}</div>
        ${drafts.length?'<div class="resume">'+drafts.map(([k,v])=>'<button data-go="'+k+'">'+glyph('edit')+'<span><b>Continue '+safe(titles[k].toLowerCase())+'</b> '+safe(v.values.who||v.values.f0||'')+'</span><strong>Resume '+glyph('arrow')+'</strong></button>').join('')+'</div>':''}
        <div class="quick"><h2>Quick actions</h2><div>${shortcuts.map(([k,title,icon])=>'<button data-go="'+k+'">'+glyph(icon)+'<span>'+title+'</span></button>').join('')}</div></div>
        <div class="middle">
          <article class="tasks"><h2>Pending work</h2>
            <div class="taskList">${work.map(([label,k,icon,page,report])=>`
              <button data-go="${page}" ${report?'data-report="'+report+'" data-pending="yes"':''}>${glyph(icon)}${label}<b>${count(k)}</b>${glyph('next')}</button>`).join('')}</div>
            <div class="unbilled"><div><span>Unbilled labour</span><strong>${rupees(dues)}</strong></div><button data-go="invoice">Create invoice ${glyph('arrow')}</button></div>
          </article>
          <article class="trend"><div class="chartHead"><h2>Sales vs purchases</h2>
            <div class="range"><button data-period="3">3M</button><button data-period="6">6M</button></div></div>
            <div class="keys"><span>Sales</span><span>Purchases</span></div>
            <div id="plot"></div>
          </article>
        </div>
        <article class="recent"><div><h2>Recent transactions</h2><button id="showAll">View all ${glyph('arrow')}</button></div>
          <div id="recentList"></div>
        </article>
      </main></div><div id="phoneBar">${nav(true)}</div>`;

    function recent(expanded){
      showAll = expanded;
      $('#showAll').hidden = d.log.length <= 5;
      if (!d.log.length) {
        $('#recentList').innerHTML = '<p class="dashEmpty">Your saved transactions will appear here.</p>';
        return;
      }
      const list=expanded?d.log:d.log.slice(0,5);
      $('#recentList').innerHTML='<div class="record heading"><span>Document</span><span>Transaction</span><span>Party</span><span>Date</span><span>Amount / Qty</span></div>'+list.map(r=>{
        const qty=r.k==='store'||r.k==='returns';
        const amount=qty?r.picked.map(x=>x.q+' '+x.u).join(', '):rupees(r.total);
        const type=r.k==='store'?'Store '+r.f.direction.toLowerCase():labels[r.k];
        const note=['delivery','out'].includes(r.k)?'Material value':r.k==='incoming'?'Labour charge':'';
        return '<button class="record" data-go="'+r.k+'" data-id="'+safe(r.id)+'"><b>'+safe(r.f.no)+'</b><span>'+safe(type)+'</span><span>'+safe(r.f.who)+'</span><span>'+r.f.date.split('-').reverse().join('/')+'</span><strong>'+safe(amount)+(note?'<small>'+note+'</small>':'')+'</strong>'+glyph('next')+'</button>';
      }).join('');
      $('#showAll').innerHTML=(expanded?'Show less':'View all')+glyph('arrow');
      $('#showAll').onclick=()=>recent(!expanded);
    }
    function chart(n){
      period = n;
      document.querySelectorAll('[data-period]').forEach(b=>{
        b.setAttribute('aria-pressed',+b.dataset.period===n);
        b.setAttribute('aria-label','Last '+b.dataset.period+' months');
        b.onclick=()=>chart(+b.dataset.period);
      });
      const peak = Math.max(...totals.slice(-n).flat());
      if (!peak) {
        $('#plot').innerHTML = '<p class="dashEmpty">No sales or purchases in this period.</p>';
        return;
      }
      const unit = 10 ** Math.floor(Math.log10(peak / 5));
      const max = Math.ceil(peak / 5 / unit) * unit * 5;
      const axis = v => v >= 100000 ? '₹'+ +(v/100000).toFixed(2)+'L' :
        v >= 1000 ? '₹'+ +(v/1000).toFixed(2)+'k' : rupees(+v.toFixed(2));
      $('#plot').innerHTML=Array.from({length:6},(_,i)=>'<div class="tick" data-bottom="'+i*20+'%"><span>'+axis(max*i/5)+'</span></div>').join('')+
       '<div class="months">'+totals.map(([s,p],i)=>i<6-n?'':`<div class="month"><div class="bars">`+[s,p].map((val,j)=>`
       <button class="column" aria-label="${months[i]} ${j?'purchases':'sales'} ${rupees(val)}" data-go="reports" data-month="${monthCode(i)}" data-report="${j?'purchase':'sales'}" data-bar="${100*val/max}%">
       <span aria-hidden="true"></span><em>${months[i]} · ${j?'Purchases':'Sales'}<b>${rupees(val)}</b></em></button>`).join('')+'</div><label>'+months[i]+'</label></div>').join('')+'</div>';
      $('#plot').querySelectorAll('.tick').forEach(t => t.style.bottom = t.dataset.bottom);
      $('#plot').querySelectorAll('.column').forEach(b => b.style.setProperty('--bar',b.dataset.bar));
    }
    recent(showAll);
    chart(period);
    $('.dashScroll').scrollTop = scroll;
    $('#exitDashboard').onclick = endSession;
    $('#syncNow').onclick = sync;
  }

  document.addEventListener('click', event => {
    const button = event.target.closest('[data-go]');
    if (!button) return;
    const {go, ...dashboard} = button.dataset;
    if (go === 'home') return $('.dashScroll').scrollTo(0, 0);
    const hash = go === 'reports' ? '#' + (dashboard.report || 'ledger') : '';
    history.pushState({dashboard}, '', paths[go] + hash);
    showScreen();
  }, {signal});

  let timer, checking;
  function pause() {
    clearTimeout(timer);
    checking?.abort();
    checking = null;
  }
  async function sync() {
    if (signal.aborted || document.hidden || checking) return;
    clearTimeout(timer);
    const request = checking = new AbortController();
    const revision = window.billingState.revision;
    const status = $('#syncNow');
    const indicator = setTimeout(() => { status.textContent = 'Checking…'; }, 400);
    try {
      const response = await fetch('/api/workspace?since=' + revision, {
        cache: 'no-store', signal: AbortSignal.any([request.signal, AbortSignal.timeout(15000)])
      });
      if (checking !== request) return;
      if (response.status === 401) return location.reload();
      if (!response.ok) throw Error();
      const latest = await response.json();
      if (checking !== request) return;
      if (!Number.isSafeInteger(latest.revision) || latest.revision < revision) throw Error();
      if (latest.revision !== revision) {
        if (!latest.data?.used || !Array.isArray(latest.data.log) || !Array.isArray(latest.data.sources)) throw Error();
        window.billingState = latest;
      }
      window.lastRead = Date.now();
      if (latest.revision !== revision || day !== new Date().toDateString()) render();
      $('#syncNow').textContent = 'Updated';
      $('#syncNow').classList.remove('stale');
    } catch {
      if (checking !== request) return;
      status.textContent = 'Out of date · Retry';
      status.classList.add('stale');
    } finally {
      clearTimeout(indicator);
      if (checking === request) {
        checking = null;
        timer = setTimeout(sync, 10000);
      }
    }
  }
  signal.addEventListener('abort', pause);
  window.addEventListener('online', sync, {signal});
  render();
  timer = setTimeout(sync, 10000);
  return {
    key: 'home', pause, sync,
    get state() { return {d: window.billingState.data, revision: window.billingState.revision, signOut: endSession}; }
  };
}
