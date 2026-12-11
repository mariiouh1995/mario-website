import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aggregateCrm, amount, berlinDay, delta, inPeriod, period, previousPeriod, profileFromCsv, stableJson, validateAnalysis, validateProfile } from '../src/content/kpi.ts';
test('database key reordering preserves report identity while metric changes do not',()=>{
  const before={range:{start:'2026-11-30',end:'2026-12-06'},profile:{calls:0,directions:9},daily:[{date:'2026-12-01',count:2}]};
  const after={daily:[{count:2,date:'2026-12-01'}],profile:{directions:9,calls:0},range:{end:'2026-12-06',start:'2026-11-30'}};
  assert.equal(stableJson(before),stableJson(after));
  assert.notEqual(stableJson(before),stableJson({...after,profile:{directions:10,calls:0}}));
});
const range={start:'2026-12-01',end:'2026-12-11'};
test('Berlin dates and comparisons respect calendar boundaries',()=>{
  assert.equal(berlinDay(new Date('2026-12-11T23:30:00Z')),'2026-12-12');
  assert.equal(inPeriod(new Date('2026-12-10T23:30:00Z'),range),true);
  assert.equal(inPeriod('2026-12-11T23:30:00Z',range),false);
  assert.equal(inPeriod('',range),false);
  assert.deepEqual(previousPeriod(range),{start:'2026-11-20',end:'2026-11-30'});
  assert.throws(()=>period('2026-02-30','2026-03-01','2026-12-11'));
  assert.throws(()=>period('2026-12-12','2026-12-12','2026-12-11'));
  assert.equal(delta(3,0).percent,null);
});
test('money formats preserve cents and refunds; invalid figures stay unknown',()=>{
  assert.equal(amount('1.234,56 €'),1234.56);assert.equal(amount('1234.56'),1234.56);assert.equal(amount('1,234.56'),1234.56);
  assert.equal(amount('-50,10'),-50.1);assert.equal(amount('auf Anfrage'),null);assert.equal(amount(''),null);assert.equal(amount('1,2,3'),null);
});
test('CRM measures enquiry cohorts and actual recorded payments, not assumed bookings',()=>{
  const inquiries=[{id:'one',createdAt:new Date('2026-12-10T12:00:00Z'),category:'Hochzeit',status:'umgewandelt'}, {id:'two',createdAt:'2026-12-11',category:'Tierfotografie',status:'neu'}, {id:'old',createdAt:'2026-11-01',status:'neu'}, {id:'unknown',createdAt:'invalid',status:'neu'}];
  const customers=[{id:'c1',sourceInquiryId:'one',payments:[{amount:'1.234,56 €',paidAt:'2026-12-10'},{amount:'-50,10',paidAt:'2026-12-11'},{amount:'1000',paidAt:'2026-11-01'},{amount:'unknown',paidAt:'2026-12-11'},{amount:'5',paidAt:''}]},{id:'c2',sourceInquiryId:'one',payments:[]}];
  const report=aggregateCrm(inquiries,customers,[{status:'angenommen',respondedAt:'2026-12-11'},{status:'angenommen',respondedAt:''}],range);
  assert.equal(report.inquiries,2);assert.equal(report.converted,1);assert.equal(report.takeoverRate,.5);
  assert.equal(report.payments,1184.46);assert.equal(report.missingAmounts,1);assert.equal(report.undatedPayments,1);assert.equal(report.acceptedOffers,1);
  assert.equal(report.daily.reduce((sum,row)=>sum+row.count,0),2);assert.equal(report.categories.find(x=>x.name==='Hochzeit')?.count,1);
  assert.equal(report.missingInquiryDates,1);
});
test('profile imports require exact non-negative counts and one correct business',()=>{
  const csv='Geschäftscode,Unternehmensname,Google Suche ‒ Mobilgeräte,Google Suche ‒ Desktop,Google Maps ‒ Mobilgeräte,Google Maps ‒ Desktop,Anrufe,Route berechnen,Website-Klicks\r\n,,Beschreibung,Beschreibung,Beschreibung,Beschreibung,Beschreibung,Beschreibung,Beschreibung\r\n123,"Mario Schubert - Fotografie & Videografie",3,4,2,1,0,2,0\r\n';
  const snapshot=profileFromCsv(csv,range);assert.equal(snapshot.searchMobile,3);assert.equal(snapshot.directions,2);
  assert.throws(()=>profileFromCsv(csv.replace('Mario Schubert','Schubertdesign'),range));
  assert.throws(()=>profileFromCsv(csv.replace(',3,4',',,4'),range));
  assert.throws(()=>validateProfile({...snapshot,calls:-1}));
});
test('AI analyses require a report fingerprint and one to three evidence-based actions',()=>{
  const input={...range,fingerprint:'a'.repeat(64),summary:'Beobachtung',actions:[{title:'Prüfen',evidence:'2 Anfragen',nextStep:'Anfragen ansehen',priority:'hoch'}]};
  assert.equal(validateAnalysis(input).actions.length,1);
  assert.throws(()=>validateAnalysis({...input,fingerprint:'outdated'}));assert.throws(()=>validateAnalysis({...input,actions:[]}));
});
