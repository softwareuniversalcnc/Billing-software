// Run after npm run build. Nothing here is copied to dist.
const fs=require('node:fs'), path=require('node:path');
process.chdir(path.join(__dirname,'../..'));
const read=file=>fs.readFileSync(file,'utf8');
const script=code=>'<script>\n'+code.replace(/<\/script/gi,'<\\/script')+'\n</script>';
const app=read('dist/application.js');
const mount=app.slice(app.indexOf('function mountScreen('))
 .replaceAll("new Date().toLocaleDateString('sv-SE')","'2026-12-24'")
 .replace('get state() { return { d, src','preview, get state() { return { d, src')
 .replace("location.replace('/');","home();");
const css=read('dist/application.css')
 .replace(read('src/industrial.css'),()=>read('mockups/dashboard/home.css')+'\n'+read('src/industrial.css'))
 .replaceAll(/\/(chevron|robot)\.svg/g,file=>'data:image/svg+xml;base64,'+Buffer.from(read('public'+file)).toString('base64'));
const lib=['html2canvas','jspdf','jszip'].map(n=>script(read('public/vendor/'+n+(n==='jspdf'?'.umd':'')+'.min.js'))+'<!--'+read('public/vendor/'+n+'-LICENSE').replaceAll('--','—')+'-->').join('\n');
const book=Function(read('mockups/example.js')+';return sampleRecords()')();
const js=[read('src/print-settings.js'),app.split('\n')[0],read('src/materials.mjs').replaceAll('export function','function'),read('src/job-update.mjs').replace('export function','function'), 'const originalBook='+JSON.stringify(book),mount,read('mockups/dashboard/demo.js'),read('mockups/dashboard/home.js'),'launch()'].join('\n;\n');
new (require('node:vm').Script)(js);
fs.writeFileSync(process.env.PREVIEW_FILE || 'mockups/dashboard.html',`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="connect-src 'none'; object-src 'none'; base-uri 'none'">
<title>Universal Automation · Dashboard preview</title>
<style>${css}</style></head>
<body>${lib}${script('(()=>{\n'+js+'\n})()')}</body></html>`);
