// Self-contained practice data. Only this tab's sample book is updated.
function examples(){
  const book=structuredClone(originalBook);
  const sample=k=>structuredClone(originalBook.log.find(r=>r.k===k));
  // Five months of direct invoices and purchases with matching full settlements.
  const quantities=[[196,72],[248,104],[212,66],[294,132],[265,98]];
  for(let i=4;i>=0;i--) for(const buying of [false,true]){
    const r=sample(buying?'purchase':'sales'), line=r.picked[0];
    const pay=sample(buying?'payment':'collection');
    const date='2026-'+String(7+i).padStart(2,'0')+'-18';
    r.id='demo-'+r.k+i;
    r.f.no=(buying?'PUR-000':'INV-000')+(i+(buying?2:4));
    r.f.date=date;
    line.q=quantities[i][+buying];
    if(buying) {
      r.f.bill='PT-'+(890+i);r.f.bd=line.date=date;line.ref=r.f.bill;r.f.q=String(line.q);
    } else r.f[Object.keys(r.f).find(k=>/^u\d/.test(k))]=String(line.q);
    r.sub=line.q*line.r;
    const half=r.sub*.09;
    r.total=r.sub+2*half;r.discount=0;
    Object.assign(r.tax,{taxable:r.sub,amounts:[half,half,0],inclusive:r.total,percent:0,discount:0});
    Object.assign(r.f,{taxable:String(r.sub),tax0:String(half),tax1:String(half),netvalue:String(r.total),discount:'0'});
    pay.id='demo-'+pay.k+i;pay.total=pay.sub=r.total;pay.person=r.person;
    pay.f={date,who:r.f.who,no:(buying?'PAY-000':'COL-000')+(i+2),method:'Bank transfer',bank:date,cheque:'',c0:'on',a0:String(r.total)};
    const x={...pay.picked[0],key:'source-'+r.id,originId:r.id,origin:r.f.no,ref:r.title,item:r.f.bill||r.f.no,party:r.f.who,q:r.total,date};
    delete x.left;pay.picked=[{...x,left:r.total}];
    book.sources.push(x);book.used[x.key]=r.total;
    book.log.push(pay,r);
  }
  // Include both ends of the March–June test range and the neighbouring days.
  const dates=['02-28','03-01','03-19','04-12','06-05','06-06','08-20','11-14'];
  dates.forEach((day,i)=>{
    const date='2026-'+day, fy=day<'04-01'?'2025-26':'2026-27';
    function record(kind,prefix){
      const r=sample(kind);
      const last=Math.max(0,...book.log.filter(x=>x.fy===fy && x.f.no.startsWith(prefix+'-'))
        .map(x=>Number(x.f.no.split('-')[1])));
      r.id='practice-'+kind+i;
      r.fy=fy;
      r.f.no=prefix+'-'+String(last+1).padStart(4,'0');
      r.f.date=date;
      if(i>=6 && kind!=='out'){
        r.person=book.customers.find(c=>c[0]==='Vega Motors');
        r.f.who=r.person[0];
      }
      book.log.push(r);
      return r;
    }
    function source(r,k,fields){
      const x={k,origin:r.f.no,originId:r.id,date,fy,party:r.f.who,
        key:r.id+'-'+k,ref:r.f.no,u:'Nos',...fields};
      book.sources.push(x);
      return x;
    }
    const job=record('jobs','JO'), line=job.picked[0];
    job.f.order='WO-'+(301+i);
    job.f.ref=i%2?'REF-'+(71+i):'';
    const links={jobLine:0,customerOrder:job.f.order,customerRef:job.f.ref,
      job:job.f.ref||job.f.order,lc:line.r,process:line.process};
    const pieces=source(job,'delivery',{...links,ref:job.f.order,item:line.finished,
      q:line.q,r:line.raw/line.q,hsn:line.hsn});
    source(job,'returns',{...links,ref:job.f.order+' · Scrap',item:'Scrap',
      u:'Kg',q:line.scrap*line.q,r:0,hsn:'—'});
    const dc=record('delivery','DC'), q=[80,120,150,200,100,250,175,125][i];
    delete dc.f.w0;
    dc.f.b0=String(q);
    dc.picked=[{...pieces,left:pieces.q,q}];
    dc.sub=dc.total=q*pieces.r;
    book.used[pieces.key]=q;
    source(dc,'invoice',{...links,item:pieces.item,q,r:line.r,hsn:line.hsn,dcLine:0,
      jobOrderId:job.id,jobOrderLineKey:pieces.key,jobOrderNumber:job.f.no});
    if(i===6) applyJobStatus(book,changeJobStatus(book,job.id,true));
    for(const buying of [false,true]){
      const r=buying?record('out','SDCOUT'):record('orders','SO');
      const x=buying?r.picked[0]:r.picked[i%2];
      x.q=100+50*i;
      if(!buying){
        r.f.po=x.ref='PO-'+(901+i);
        r.f.pod=r.f.due=x.date=date;
      }
      Object.assign(r.f,{item:x.item,q:String(x.q),rate:String(x.r)});
      r.picked=[x];r.sub=r.total=x.q*x.r;
      source(r,buying?'incoming':'sales',{ref:r.f.po||r.f.no,item:x.item,q:x.q,
        r:x.r,u:x.u,hsn:x.hsn,process:x.process});
    }
  });
  return book;
}
const storageKey='ua.dashboard.preview.1';
const initial=()=>({data:examples(),revision:1,drafts:{}});
let book;
try {book=JSON.parse(sessionStorage.getItem(storageKey))} catch {}
book ||= initial();
function remember(){try {sessionStorage.setItem(storageKey,JSON.stringify(book))}catch{}}
let target='home',scope,activeScreen;
const draftStore={
  read:()=>structuredClone(book.drafts[target]),
  write:entry=>{book.drafts[target]=structuredClone(entry);remember()},
  clear:()=>{delete book.drafts[target];remember()},
  clearAll:()=>{book.drafts={};remember()}
};
const loadScript=async()=>{};
const endSession=home, changesChannel=null;
const fetch=async(url,opts={})=>{
  if(url==='/api/session')return Response.json({authenticated:true});
  if(!url.startsWith('/api/workspace'))throw Error('Offline sample');
  if(opts.method==='PATCH'){
    const {changes}=JSON.parse(opts.body);
    if (changes.jobStatus) {
      const {id,close}=changes.jobStatus;
      const statusChange=changeJobStatus(book.data,id,close);
      applyJobStatus(book.data,statusChange);
      book.revision++;remember();
      return Response.json({revision:book.revision,statusChange});
    }
    const job=changes.log?.upsert?.[0];
    if(job?.k==='jobs' && book.data.log.some(r=>r.id===job.id)){
      const updates=jobUpdate(book.data,job);
      changes.log.upsert=updates.documents;
      changes.sources={upsert:updates.sources,remove:[]};
    }
    for(const [name,change] of Object.entries(changes)){
      if(['sources','log'].includes(name)){
        const id=name==='log'?'id':'key',skip=new Set([...change.remove,...change.upsert.map(x=>x[id])]);
        book.data[name]=[...change.upsert,...book.data[name].filter(x=>!skip.has(x[id]))];
      }else book.data[name]=change;
    }
    book.revision++;remember();
  }
  return Response.json({data:book.data,revision:book.revision});
};
function showScreen(){visit(target)}
function home(){visit('home')}
const routeKey=href=>Object.keys(paths).find(k=>paths[k]===href);
function navigateTo(path){const key=routeKey(path);if(key)visit(key)}
const routeHash=(key,opt)=>key==='reports'?(opt.report||'ledger'):key==='settings'?'company':'page-'+key;
function visit(key, opt={}, push=true){
  if(activeScreen?.saving)return;
  scope?.abort();scope=new AbortController();
  for(const name of ['pendingDraft','clearEntryDraft','entryDraftId','attachPartyLookup'])delete window[name];
  target=key;
  if(push)history.pushState({key,opt},'','#'+routeHash(key,opt));
  window.billingState=structuredClone({data:book.data,revision:book.revision});
  window.lastRead=Date.now();
  document.body.className=key==='home'?'dashboard':'practicePage';
  document.body.innerHTML='<header></header><div id="layout"><aside></aside><main></main></div><dialog></dialog>';
  if(key==='home'){
    activeScreen=null;
    dashboard();
  }else{
    activeScreen=mountScreen(key,scope.signal);
    const nav=document.querySelector('nav');
    nav.firstElementChild.dataset.go='home';
    document.querySelector('#phoneBar').firstChild.dataset.go='home';
    document.querySelector('header small').innerHTML='<button data-go="home">Sample data</button>';
    const exit=document.querySelector('#phoneHead [aria-label="Sign out"]');
    if(exit)exit.remove();
    if(key==='reports'){
      if(opt.role)Array.from(document.querySelectorAll('.accountChoice button')).find(b=>b.textContent===opt.role)?.click();
      if(opt.pending)document.querySelector('#state').value='Pending';
      if(opt.month){
        document.querySelector('#from').value=opt.month+'-01';
        document.querySelector('#to').value=opt.month+'-'+new Date(2026,+opt.month.slice(-2),0).getDate();
      }
      document.querySelector('#filters').dispatchEvent(new Event('input'));
    }
    if(opt.id){const r=book.data.log.find(x=>x.id===opt.id);if(r)activeScreen.preview(r,true)}
  }
}
function launch(){
  document.addEventListener('click',e=>{
    const node=e.target.closest('[data-go],a[href^="/"]');if(!node)return;
    const key=node.dataset.go||routeKey(node.getAttribute('href'));
    if(!key)return;
    e.preventDefault();
    const {report,role,month,id,pending}=node.dataset;
    visit(key,{report,role,month,id,pending});
  });
  window.addEventListener('popstate',e=>{
    const hash=location.hash.slice(1);
    const key=hash.startsWith('page-')?hash.slice(5):['company','bank'].includes(hash)?'settings':'reports';
    if(target!==key||e.state)visit(key,e.state?.opt||{},false);
  });
  history.replaceState({key:'home'},'','#page-home');
  visit('home',{},false);
}
