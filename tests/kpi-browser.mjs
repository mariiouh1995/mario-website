// Synthetic fixtures only. All private API requests are intercepted locally.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const base=process.env.TEST_BASE_URL||'http://127.0.0.1:5182';
assert.equal(new URL(base).hostname,'127.0.0.1','This fixture test must run locally.');
const browser=await chromium.launch();
const context=await browser.newContext({reducedMotion:'reduce'});
await context.addInitScript(()=>{
  sessionStorage.setItem('admin_auth','true');sessionStorage.setItem('admin_pw','LOCAL-TEST-ONLY');
  window.__kpiTools={};
  Object.defineProperty(document,'modelContext',{value:{registerTool(tool,options){window.__kpiTools[tool.name]=tool;options?.signal.addEventListener('abort',()=>{delete window.__kpiTools[tool.name];});return Promise.resolve();}},configurable:true});
});
await context.route('**/api/mario-crm?*',route=>route.fulfill({json:{customers:[],inquiries:[],offers:[],serviceCatalog:[],workflow:[],mailTemplates:{}}}));
let analysis=null,profile=null,revision=0,fail=false;
const report=(range)=>({range,previousRange:{start:'2026-10-17',end:'2026-11-13'},generatedAt:new Date().toISOString(),timezone:'Europe/Berlin',fingerprint:'a'.repeat(64),revision,analysis,analysisStale:false,
  crm:{current:{inquiries:4,converted:1,takeoverRate:.25,payments:450,acceptedOffers:1,unanswered:2,undatedPayments:0,missingAmounts:0,missingInquiryDates:0,categories:[{name:'Hochzeit',count:3},{name:'Tierfotografie',count:1}],daily:[{date:range.start,count:1},{date:range.end,count:3}]},previous:{inquiries:2,converted:0,payments:200}},
  ga:{status:'unavailable',message:'Analytics-Lesezugriff fehlt.',current:null,previous:null,realtime:null,trackingStarted:'2026-12-11'},profile,caveats:['Synthetic test fixture: no production metrics.']});
await context.route('**/api/mario-crm?action=kpi-*',async route=>{
  const request=route.request(),url=new URL(request.url()),action=url.searchParams.get('action')?.replace(/^kpi-/,'');
  assert.equal(request.headers()['x-admin-password'],'LOCAL-TEST-ONLY');
  if(request.method()==='GET') {
    if(fail)return route.fulfill({status:503,json:{error:'Test: Quelle vorübergehend nicht verfügbar.'}});
    const range={start:url.searchParams.get('start'),end:url.searchParams.get('end')};return route.fulfill({json:report(range)});
  }
  const body=request.postDataJSON();assert.equal(body.revision,revision);
  if(action==='analysis')analysis={...body.analysis,id:'analysis-test',author:'ChatGPT im Chat',createdAt:new Date().toISOString(),actions:body.analysis.actions.map((a,i)=>({...a,id:'action-'+i,status:'offen'}))};
  if(action==='task')analysis.actions.find(a=>a.id===body.taskId).status=body.status;
  if(action==='profile')profile={...body.snapshot,id:'profile-test',observedAt:new Date().toISOString()};
  revision++;return route.fulfill({json:{saved:true}});
});
const page=await context.newPage();page.setDefaultTimeout(10000);
const errors=[];page.on('pageerror',e=>errors.push(e.message));
await fs.mkdir('test-results/kpi',{recursive:true});
try {
  await page.goto(base+'/admin?ansicht=kpi');
  await page.getByRole('heading',{name:'Was bringt dein Marketing?'}).waitFor();
  await page.getByRole('heading',{name:'Anfragen im CRM',exact:true}).waitFor();
  assert.equal(await page.locator('nav').count(),0,'Public navigation is hidden in the private dashboard');
  assert.match(await page.getByRole('heading',{name:'Website-Sitzungen'}).locator('..').innerText(),/—/,'Unavailable Analytics is not zero');
  assert.equal((await page.getByRole('heading',{name:'Anfragen im CRM',exact:true}).locator('..').innerText()).includes('4'),true);
  await page.waitForFunction(()=>Object.keys(window.__kpiTools).length===3);
  const read=await page.evaluate(()=>window.__kpiTools.marioschub_get_kpi_report.execute({start:'2026-12-01',end:'2026-12-11'}));
  assert.equal(read.crm.current.inquiries,4);assert.equal(JSON.stringify(read).includes('LOCAL-TEST-ONLY'),false);
  const saved=await page.evaluate(()=>window.__kpiTools.marioschub_save_kpi_analysis.execute({start:'2026-12-01',end:'2026-12-11',fingerprint:'a'.repeat(64),summary:'Vier Anfragen sind vorhanden. Google-Daten fehlen.',actions:[{title:'Anfragen beantworten',evidence:'Zwei Anfragen stehen auf neu.',nextStep:'Offene Anfragen im CRM prüfen.',priority:'hoch'}]}));
  assert.equal(saved.saved,true);await page.getByRole('heading',{name:'Anfragen beantworten',exact:true}).waitFor();
  await page.getByRole('button',{name:'Erledigt',exact:true}).click();
  await page.getByRole('button',{name:'Wieder öffnen',exact:true}).waitFor();
  const imported=await page.evaluate(()=>window.__kpiTools.marioschub_import_profile_report.execute({start:'2026-11-30',end:'2026-12-06',searchMobile:3,searchDesktop:4,mapsMobile:2,mapsDesktop:1,calls:0,directions:2,websiteClicks:1}));
  assert.equal(imported.saved,true);assert.match(await page.getByRole('heading',{name:'Dein Google-Unternehmensprofil'}).locator('..').innerText(),/30\.11\.2026/);
  for(const width of [1440,390]){await page.setViewportSize({width,height:950});await page.screenshot({path:`test-results/kpi/dashboard-${width}.png`,fullPage:true});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false,'No horizontal overflow at '+width);assert.ok((await page.getByLabel('Zeitraum von',{exact:true}).boundingBox()).width>=120,'Readable date control at '+width);}
  fail=true;await page.getByRole('button',{name:'Aktualisieren',exact:true}).click();await page.getByRole('alert').waitFor();
  assert.equal((await page.getByRole('heading',{name:'Anfragen im CRM',exact:true}).locator('..').innerText()).includes('4'),true,'Last good report stays visible after error');
  await page.getByRole('button',{name:'Kundenverwaltung',exact:true}).click();
  await page.waitForFunction(()=>Object.keys(window.__kpiTools).length===0);
  assert.deepEqual(errors,[]);
  console.log('PASS: authenticated dashboard, unavailable data, period steering, aggregate-only chat read, AI analysis save, action status, profile snapshot dates, desktop/mobile layout, preserved data on failure and tool cleanup. Synthetic local data only.');
} finally {await browser.close();}
