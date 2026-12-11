import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {initialSiteDocument} from '../src/content/site-client.ts';
const base=process.env.TEST_BASE_URL||'http://127.0.0.1:5182';
assert.equal(new URL(base).hostname,'127.0.0.1','Local fixtures only');
const browser=await chromium.launch();
try {
 const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'no-preference'});
 await context.addInitScript(()=>{
  localStorage.setItem('ms-cookie-consent',JSON.stringify({version:2,necessary:true,analytics:false,externalMedia:false,timestamp:new Date().toISOString()}));
  // Exercise playback policy without downloading or decoding external video.
  HTMLMediaElement.prototype.play=function(){this.dataset.testPlayback='playing';return Promise.resolve();};
  HTMLMediaElement.prototype.pause=function(){this.dataset.testPlayback='paused';};
 });
 await context.route('**/api/**',route=>route.fulfill({json:{document:initialSiteDocument}}));
 const page=await context.newPage();
 await page.goto(base,{waitUntil:'domcontentloaded'});
 const video=page.locator('video').first();
 const state=expected=>page.waitForFunction(expected=>document.querySelector('video')?.dataset.testPlayback===expected,expected);
 await state('playing');
 const canonical=await video.getAttribute('src');
 if(canonical.includes('/library/videos/')) assert.match(await video.evaluate(el=>el.src),/-mobile\.mp4$/);
 await page.evaluate(()=>window.scrollTo(0,1500)); await state('paused');
 await page.evaluate(()=>window.scrollTo(0,0)); await state('playing');
 await page.getByRole('button',{name:/^(jetzt|hochzeit) anfragen$/i}).first().click();
 await page.getByRole('dialog',{name:'Kontaktanfrage'}).waitFor(); await state('paused');
 await page.keyboard.press('Escape'); await state('playing');
 await page.emulateMedia({reducedMotion:'reduce'}); await state('paused');
 await page.emulateMedia({reducedMotion:'no-preference'}); await state('playing');
 console.log('PASS: same mobile clip; playback pauses offscreen, during form entry and for reduced motion; resumes when appropriate');
 await context.close();
} finally {await browser.close();}
