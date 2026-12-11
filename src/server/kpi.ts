import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { google } from 'googleapis';
import * as crm from '../../api/crm-db.js';
import { aggregateCrm, berlinDay, EMPTY_STORE, period, previousPeriod, stableJson, TRACKING_STARTED, validateAnalysis, validateProfile, type KpiStore, type Period } from '../content/kpi.js';

const property = 'properties/521522654';
type KpiRequest = Pick<VercelRequest, 'method' | 'headers' | 'query' | 'body'>;
function authorized(req: KpiRequest) {
  const expected = process.env.ADMIN_PASSWORD || ''; const supplied = String(req.headers['x-admin-password'] || '');
  const a = Buffer.from(expected), b = Buffer.from(supplied); return !!expected && a.length === b.length && timingSafeEqual(a,b);
}
async function readStore(): Promise<KpiStore> {
  await crm.ensureMarioCrmSchema();
  const rows = await crm.sql()`SELECT value FROM mario_crm_settings WHERE key = 'kpi_dashboard_v1' LIMIT 1`;
  if (!rows[0]) return structuredClone(EMPTY_STORE);
  return typeof rows[0].value === 'string' ? JSON.parse(rows[0].value) : rows[0].value;
}
async function saveStore(store: KpiStore, revision: number) {
  const next = { ...store, revision: revision + 1 };
  const db = crm.sql();
  const rows = await db`INSERT INTO mario_crm_settings (key,value,updated_at) VALUES ('kpi_dashboard_v1',${db.json(next)},now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()
    WHERE ((CASE WHEN jsonb_typeof(mario_crm_settings.value) = 'string'
      THEN (mario_crm_settings.value #>> '{}')::jsonb ELSE mario_crm_settings.value END)->>'revision')::int = ${revision}
    RETURNING key`;
  if (!rows.length) throw Object.assign(new Error('Der Datenstand wurde inzwischen geändert. Bitte aktualisieren; deine Eingabe bleibt erhalten.'), { status: 409 });
  return next;
}
function analyticsAuth() {
  // Reuse only already configured credentials. No new scopes, keys or permissions are granted here.
  const clientId = process.env.GOOGLE_ANALYTICS_CLIENT_ID || process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_ANALYTICS_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET;
  const refreshToken = process.env.GOOGLE_ANALYTICS_REFRESH_TOKEN || process.env.GOOGLE_REFRESH_TOKEN;
  if (clientId && clientSecret && refreshToken) { const auth = new google.auth.OAuth2(clientId, clientSecret); auth.setCredentials({refresh_token:refreshToken}); return auth; }
  const raw = process.env.GOOGLE_ANALYTICS_SERVICE_ACCOUNT_JSON || process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!raw) return null;
  const credentials = JSON.parse(raw); if (credentials.private_key) credentials.private_key = credentials.private_key.replace(/\\n/g,'\n');
  return new google.auth.GoogleAuth({ credentials, scopes:['https://www.googleapis.com/auth/analytics.readonly'] });
}
function values(data: any) { return Object.fromEntries((data.metricHeaders || []).map((header: any,index: number)=>[header.name,Number(data.rows?.[0]?.metricValues?.[index]?.value || 0)])); }
async function analytics(range: Period) {
  const blank = { status:'unavailable', message:'Analytics benötigt einen freigegebenen Lesezugriff. Die Anmeldung bei Google im Browser allein verbindet noch keine Server-API.', current:null, previous:null, daily:[], channels:[], realtime:null, realtimeStatus:'unavailable', trackingStarted:TRACKING_STARTED };
  try {
    const auth = analyticsAuth(); if (!auth) return blank;
    const api = google.analyticsdata({version:'v1beta',auth});
    const request = async (date: Period, metrics: string[], dimensions: string[] = [], extra: any = {}) => (await api.properties.runReport({property, requestBody:{dateRanges:[{startDate:date.start,endDate:date.end}], metrics:metrics.map(name=>({name})),dimensions:dimensions.map(name=>({name})), ...extra}}, {timeout:14000,retry:false})).data;
    const before = previousPeriod(range);
    const eventFilter = {filter:{fieldName:'eventName',inListFilter:{values:['inquiry_start','generate_lead']}}};
    const reports = await Promise.allSettled([
      request(range,['totalUsers','sessions','screenPageViews']), request(before,['totalUsers','sessions','screenPageViews']),
      request(range,['eventCount'],['eventName'],{dimensionFilter:eventFilter}), request(before,['eventCount'],['eventName'],{dimensionFilter:eventFilter}),
      request(range,['sessions','screenPageViews'],['date'],{orderBys:[{dimension:{dimensionName:'date'}}],limit:366}),
      request(range,['sessions'],['sessionDefaultChannelGroup'],{orderBys:[{metric:{metricName:'sessions'},desc:true}],limit:12}),
      api.properties.runRealtimeReport({property,requestBody:{metrics:[{name:'activeUsers'}]}},{timeout:14000,retry:false}).then(r=>r.data),
    ]);
    if (reports[0].status !== 'fulfilled') return {...blank,message:'Google Analytics ist derzeit nicht abrufbar. Lesezugriff, aktivierte Data API und Konto-Verbindung prüfen.'};
    const get = (index: number) => reports[index].status === 'fulfilled' ? (reports[index] as PromiseFulfilledResult<any>).value : null;
    const metric = (index: number) => { const data=get(index); return data ? values(data) : null; };
    const events = (index: number) => { const data=get(index); if(!data) return null; const result={inquiry_start:0,generate_lead:0}; for(const row of data.rows || []) { const name=row.dimensionValues?.[0]?.value; if(name in result) (result as any)[name]=Number(row.metricValues?.[0]?.value||0); } return result; };
    const total = (index: number, eventIndex: number) => { const data=metric(index), counts=events(eventIndex); return data ? {users:data.totalUsers,sessions:data.sessions,views:data.screenPageViews,starts:counts?.inquiry_start??null,leads:counts?.generate_lead??null}:null; };
    return {status:'connected',message:'Google Analytics Data API · nur aggregierte Messwerte',current:total(0,2),previous:total(1,3),trackingStarted:TRACKING_STARTED,
      daily:(get(4)?.rows || []).map((r:any)=>({date:r.dimensionValues[0].value.replace(/^(\d{4})(\d{2})(\d{2})$/,'$1-$2-$3'),sessions:Number(r.metricValues[0].value),views:Number(r.metricValues[1].value)})),
      dailyStatus:get(4)?'connected':'unavailable',
      channels:(get(5)?.rows || []).map((r:any)=>({name:r.dimensionValues[0].value,sessions:Number(r.metricValues[0].value)})),channelsStatus:get(5)?'connected':'unavailable',
      realtime:metric(6)?.activeUsers??null,realtimeStatus:get(6)?'connected':'unavailable',
      partial:reports.slice(1).some(result=>result.status==='rejected') };
  } catch { return blank; }
}
export async function buildReport(range: Period) {
  const [inquiries,customers,offers,store,ga] = await Promise.all([crm.listInquiries(),crm.listCustomers(),crm.listOffers(),readStore(),analytics(range)]);
  const before=previousPeriod(range);
  const current=aggregateCrm(inquiries,customers,offers,range), previous=aggregateCrm(inquiries,customers,offers,before);
  const snapshot=[...store.snapshots].sort((a,b)=>b.observedAt.localeCompare(a.observedAt))[0] || null;
  const metrics={range,previousRange:before,crm:{current,previous},ga,profile:snapshot};
  // Exclude the rolling realtime count from the analysis fingerprint, but retain period metrics.
  const fingerprint=createHash('sha256').update(stableJson({...metrics,ga:{...ga,realtime:null}})).digest('hex');
  const analysis=store.analyses.filter(item=>item.start===range.start&&item.end===range.end).sort((a,b)=>b.createdAt.localeCompare(a.createdAt))[0]||null;
  return {...metrics,fingerprint,analysis,analysisStale:!!analysis&&analysis.fingerprint!==fingerprint,revision:store.revision,generatedAt:new Date().toISOString(),timezone:'Europe/Berlin',
    caveats:['Analytics misst nur mit Zustimmung und kann durch Blocker eingeschränkt sein. CRM-Anfragen sind die gesonderte Geschäftsgrundlage.',
      ...(range.start<TRACKING_STARTED?['Vor dem 11.12.2026 besteht eine bestätigte Tracking-Lücke. Vergleiche der Website-Messung sind dadurch eingeschränkt.']:[]),
      'Zu Kunden übernommen bezieht sich auf Anfragen aus dem gewählten Zeitraum mit verknüpftem CRM-Kunden, nicht auf bestätigte Buchungen.',
      'Zahlungseingänge sind erfasste Zahlungen nach Zahlungsdatum, kein berechneter Auftragsumsatz.']};
}
export default async function handler(req: KpiRequest,res: VercelResponse) {
  res.removeHeader?.('Access-Control-Allow-Origin');
  res.setHeader('Cache-Control','private, no-store'); res.setHeader('X-Robots-Tag','noindex, nofollow');
  if(!authorized(req)) return res.status(401).json({error:'Bitte im Adminbereich anmelden.'});
  const action=String(req.query.action||'report');
  try {
    if(req.method==='GET'&&action==='report') { const today=berlinDay(); return res.status(200).json(await buildReport(period(req.query.start||today,req.query.end||today))); }
    if(req.method!=='POST') return res.status(405).json({error:'Methode nicht erlaubt.'});
    const store=await readStore();
    if(!Number.isSafeInteger(req.body?.revision)||req.body.revision!==store.revision) return res.status(409).json({error:'Der Datenstand hat sich geändert. Bitte aktualisieren; deine Eingabe bleibt erhalten.'});
    if(action==='profile') {
      const snapshot={...validateProfile(req.body.snapshot),id:randomUUID(),observedAt:new Date().toISOString()};
      // Append imports; preserve prior reports instead of overwriting them.
      if(store.snapshots.length>=1000) return res.status(400).json({error:'Import-Limit erreicht. Bestehende Berichte bleiben erhalten.'});
      store.snapshots.push(snapshot); await saveStore(store,store.revision); return res.status(200).json({saved:true});
    }
    if(action==='analysis') {
      const input=validateAnalysis(req.body.analysis);
      const report=await buildReport(period(input.start,input.end));
      if(input.fingerprint!==report.fingerprint) return res.status(409).json({error:'Die Kennzahlen haben sich geändert. Bitte mit den aktuellen Berichtsdaten erneut auswerten.'});
      const analysis={...input,id:randomUUID(),author:'ChatGPT im Chat' as const,createdAt:new Date().toISOString(),actions:input.actions.map(item=>({...item,id:randomUUID(),status:'offen' as const}))};
      store.analyses.push(analysis); if(store.analyses.length>200) return res.status(400).json({error:'Das Auswertungsarchiv ist voll. Vorhandene Auswertungen bleiben erhalten.'});
      await saveStore(store,store.revision); return res.status(200).json({saved:true});
    }
    if(action==='task') {
      if(!['offen','erledigt','spaeter'].includes(req.body.status)) throw new Error('Ungültiger Maßnahmenstatus.');
      const analysis=store.analyses.find(item=>item.id===req.body.analysisId);const task=analysis?.actions.find(item=>item.id===req.body.taskId);
      if(!task) return res.status(404).json({error:'Maßnahme nicht gefunden.'});
      task.status=req.body.status;await saveStore(store,store.revision);return res.status(200).json({saved:true});
    }
    return res.status(400).json({error:'Unbekannte Aktion.'});
  } catch(error:any) { const message=error?.message||''; const validation=/Bitte|Messwerte|Ungültig|KI-Auswertung|Datenstand/.test(message); return res.status(error?.status|| (validation?400:503)).json({error:validation?message:'Die Daten sind gerade nicht abrufbar. Bitte erneut versuchen; bestehende Daten bleiben erhalten.'}); }
}
