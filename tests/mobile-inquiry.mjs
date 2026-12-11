import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {initialSiteDocument} from '../src/content/site-client.ts';
const base=process.env.TEST_BASE_URL||'http://127.0.0.1:5182';
assert.equal(new URL(base).hostname,'127.0.0.1','This test uses local mocks only');
const browser=await chromium.launch();
const results=[];
try {
 for(const viewport of [{width:320,height:568},{width:390,height:844},{width:1440,height:1000}]) {
  const context=await browser.newContext({viewport,reducedMotion:'reduce'});
  await context.addInitScript(()=>localStorage.setItem('ms-cookie-consent',JSON.stringify({version:2,necessary:true,analytics:false,externalMedia:false,timestamp:new Date().toISOString()})));
  let outcome='error',submissions=0,mails=0;
  await context.route('**/api/**',async route=>{
   const url=new URL(route.request().url());
   if(url.pathname==='/api/website') return route.fulfill({json:{document:initialSiteDocument}});
   if(url.pathname==='/api/submit-inquiry') {submissions++;return route.fulfill({status:outcome==='error'?503:200,json:{success:outcome==='saved'}});}
   if(url.pathname==='/api/send-email') {mails++;return route.fulfill({json:{success:true}});}
   return route.fulfill({status:503,json:{error:'local fixture'}});
  });
  await context.route(/googletagmanager|google-analytics|youtube(?:-nocookie)?\.com/,route=>route.abort());
  const page=await context.newPage(); page.setDefaultTimeout(8000); page.on('pageerror',error=>console.log('Runtime:',error.message)); console.log('Testing',viewport.width);
  await page.goto(base,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:/^(jetzt|hochzeit) anfragen$/i}).first().click().catch(async error=>{console.log((await page.locator('body').innerText()).slice(0,2000));throw error;});
  await page.getByRole('button',{name:/^Hochzeit Fotografie/}).click();
  const dialog=page.getByRole('dialog',{name:'Kontaktanfrage'});
  await dialog.locator('#contact-name').waitFor();
  const box=await dialog.boundingBox();
  await page.mouse.move(box.x+box.width/2,Math.min(box.y+250,viewport.height-50));
  await page.mouse.wheel(0,900);
  await page.waitForFunction(()=>document.querySelector('[role=dialog]').scrollTop>0,{},{timeout:2000});
  assert.ok(await dialog.evaluate(el=>el.clientHeight<el.scrollHeight),'Dialog itself contains scrolling');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false,'No horizontal overflow');
  await dialog.locator('#contact-name').fill('LOCAL MOBILE TEST');
  await dialog.locator('#contact-email').fill('mobile-test@example.invalid');
  await dialog.locator('#contact-message').fill('Local synthetic test. No production request or email.');
  await dialog.locator('input[required][type=checkbox]').check();
  const submit=dialog.locator('button[type=submit]');
  await submit.click();
  await dialog.getByText('Etwas ist schiefgelaufen. Bitte versucht es erneut.',{exact:true}).waitFor();
  assert.equal(await dialog.locator('#contact-name').inputValue(),'LOCAL MOBILE TEST','Draft survives API failure');
  assert.equal(mails,0,'No mail for failed persistence');
  outcome='saved'; await submit.click();
  await dialog.getByText('Vielen Dank! Ich melde mich bald bei euch.',{exact:true}).waitFor();
  assert.equal(submissions,2); assert.equal(mails,1);
  results.push(viewport.width+'px: wheel scrolling, reachable submit, draft preservation, confirmed success');
  await context.close();
 }
 console.log(results.join('\n'));
} finally {await browser.close();}
