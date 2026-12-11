// Shared, aggregate-only dashboard model. No customer names or contact data leave this layer.
export type Period = { start: string; end: string };
export type ProfileSnapshot = Period & { id: string; observedAt: string; source: 'google_business_profile'; searchMobile: number; searchDesktop: number; mapsMobile: number; mapsDesktop: number; calls: number; directions: number; websiteClicks: number };
export type KpiAction = { id: string; title: string; evidence: string; nextStep: string; priority: 'hoch' | 'mittel' | 'niedrig'; status: 'offen' | 'erledigt' | 'spaeter' };
export type KpiAnalysis = Period & { id: string; createdAt: string; fingerprint: string; summary: string; actions: KpiAction[]; author: 'ChatGPT im Chat' };
export type KpiStore = { revision: number; snapshots: ProfileSnapshot[]; analyses: KpiAnalysis[] };
export const TRACKING_STARTED = '2026-12-11';
export const EMPTY_STORE: KpiStore = { revision: 0, snapshots: [], analyses: [] };
export function berlinDay(date = new Date()) { return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(date); }
export function shiftDay(day: string, amount: number) { const date = new Date(day + 'T12:00:00Z'); date.setUTCDate(date.getUTCDate() + amount); return date.toISOString().slice(0, 10); }
export function validDay(value: unknown): value is string { return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value + 'T12:00:00Z')) && new Date(value + 'T12:00:00Z').toISOString().slice(0,10) === value; }
export function period(start: unknown, end: unknown, today = berlinDay()): Period {
  if (!validDay(start) || !validDay(end) || start > end || end > today || Date.parse(end) - Date.parse(start) > 365 * 86400000) throw new Error('Bitte einen gültigen Zeitraum von höchstens 366 Tagen bis heute wählen.');
  return { start, end };
}
export function previousPeriod(range: Period): Period { const length = Math.round((Date.parse(range.end) - Date.parse(range.start)) / 86400000) + 1; return { start: shiftDay(range.start, -length), end: shiftDay(range.start, -1) }; }
export function inPeriod(timestamp: unknown, range: Period) { if (!(timestamp instanceof Date) && (typeof timestamp !== 'string' || !timestamp)) return false; const date = timestamp instanceof Date ? timestamp : new Date(timestamp.length === 10 ? timestamp + 'T12:00:00Z' : timestamp); return Number.isFinite(date.getTime()) && berlinDay(date) >= range.start && berlinDay(date) <= range.end; }
export function amount(value: unknown): number | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  let raw = String(value).trim().replace(/\s|€|EUR/gi, '');
  if (!raw || !/^-?\d[\d.,]*$/.test(raw)) return null;
  if (raw.includes(',') && raw.includes('.')) { const decimal = raw.lastIndexOf(',') > raw.lastIndexOf('.') ? ',' : '.'; raw = raw.replace(decimal === ',' ? /\./g : /,/g, '').replace(decimal, '.'); }
  else if (raw.includes(',')) raw = raw.replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(raw)) raw = raw.replace(/\./g, '');
  const number = Number(raw); return Number.isFinite(number) ? number : null;
}
export function aggregateCrm(inquiries: any[], customers: any[], offers: any[], range: Period) {
  const cohort = inquiries.filter(item => inPeriod(item.createdAt, range));
  const linked = new Set(customers.map(item => item.sourceInquiryId).filter(Boolean));
  const customerIds = new Set(customers.map(item => item.id));
  const converted = cohort.filter(item => linked.has(item.id) || (item.convertedCustomerId && customerIds.has(item.convertedCustomerId))).length;
  let payments = 0, missingAmounts = 0, undatedPayments = 0;
  for (const customer of customers) for (const payment of customer.payments || []) {
    if (!payment.paidAt) { undatedPayments++; continue; }
    if (!inPeriod(payment.paidAt, range)) continue;
    const value = amount(payment.amount); if (value === null) missingAmounts++; else payments += Math.round(value * 100);
  }
  const categories: Record<string, number> = { Hochzeit: 0, Tierfotografie: 0, Portrait: 0, Allgemein: 0 };
  const days = new Map<string, number>();
  for (let day = range.start; day <= range.end; day = shiftDay(day, 1)) days.set(day, 0);
  for (const inquiry of cohort) {
    const category = String(inquiry.category || '').toLowerCase();
    const key = /hochzeit|wedding/.test(category) ? 'Hochzeit' : /tier|animal/.test(category) ? 'Tierfotografie' : /portrait|porträt|famil|paar/.test(category) ? 'Portrait' : 'Allgemein';
    categories[key]++;
    const day = berlinDay(new Date(inquiry.createdAt)); days.set(day, (days.get(day) || 0) + 1);
  }
  return { inquiries: cohort.length, converted, takeoverRate: cohort.length ? converted / cohort.length : null, payments: payments / 100, missingAmounts, undatedPayments,
    acceptedOffers: offers.filter(item => item.status === 'angenommen' && inPeriod(item.respondedAt, range)).length,
    openInquiries: inquiries.filter(item => !['umgewandelt', 'abgesagt', 'gebucht'].includes(item.status)).length,
    unanswered: inquiries.filter(item => item.status === 'neu').length,
    missingInquiryDates: inquiries.filter(item => !item.createdAt || !Number.isFinite(Date.parse(item.createdAt))).length,
    categories: Object.entries(categories).map(([name, count]) => ({ name, count })), daily: [...days].map(([date, count]) => ({ date, count })) };
}
export function delta(current: number, previous: number) { return { absolute: current - previous, percent: previous === 0 ? null : (current - previous) / previous }; }
// PostgreSQL jsonb may reorder object keys without changing any report data.
export function stableJson(value: unknown): string {
  return JSON.stringify(value, (_key, item) => item && typeof item === 'object' && !Array.isArray(item)
    ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item);
}
function count(value: unknown) { if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value > 1e9) throw new Error('Messwerte müssen ganze, nicht negative Zahlen sein.'); return value; }
export function validateProfile(input: any, today = berlinDay()): Omit<ProfileSnapshot, 'id' | 'observedAt'> {
  const range = period(input?.start, input?.end, today);
  const result: any = { ...range, source: 'google_business_profile' };
  for (const key of ['searchMobile','searchDesktop','mapsMobile','mapsDesktop','calls','directions','websiteClicks']) result[key] = count(input[key]);
  return result;
}
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cell = '', quoted = false;
  for (let i=0; i<text.length; i++) { const char = text[i]; if (char === '"') { if (quoted && text[i+1] === '"') { cell += '"'; i++; } else quoted = !quoted; } else if (char === ',' && !quoted) { row.push(cell); cell=''; } else if ((char === '\n' || char === '\r') && !quoted) { if (char === '\r' && text[i+1] === '\n') i++; row.push(cell); if (row.some(Boolean)) rows.push(row); row=[]; cell=''; } else cell += char; }
  if (quoted) throw new Error('CSV-Datei ist unvollständig.');
  row.push(cell); if (row.some(Boolean)) rows.push(row); return rows;
}
export function profileFromCsv(text: string, range: Period) {
  const rows = parseCsv(text.replace(/^\uFEFF/, '')); const header = rows.shift()?.map(value => value.replace(/\s+/g,' ').trim()) || [];
  const number = (row: string[], label: string) => { const index = header.indexOf(label); const value = row[index]?.trim(); if (index < 0 || !/^\d+$/.test(value || '')) throw new Error('Im Google-Bericht fehlt ein numerischer Wert: ' + label); return Number(value); };
  const nameIndex = header.indexOf('Unternehmensname');
  const records = rows.filter(row => row[nameIndex]?.trim());
  if (records.length !== 1 || !/mario\s+schubert/i.test(records[0][nameIndex])) throw new Error('Bitte einen Google-Bericht ausschließlich für Mario Schubert importieren.');
  const row = records[0];
  return validateProfile({ ...range, searchMobile: number(row, 'Google Suche ‒ Mobilgeräte'), searchDesktop: number(row, 'Google Suche ‒ Desktop'), mapsMobile: number(row, 'Google Maps ‒ Mobilgeräte'), mapsDesktop: number(row, 'Google Maps ‒ Desktop'), calls: number(row, 'Anrufe'), directions: number(row, 'Route berechnen'), websiteClicks: number(row, 'Website-Klicks') });
}
export function validateAnalysis(input: any, today = berlinDay()) {
  const range = period(input?.start, input?.end, today);
  const text = (value: unknown, max: number) => { if (typeof value !== 'string' || !value.trim() || value.length > max) throw new Error('Die KI-Auswertung enthält ein ungültiges Textfeld.'); return value.trim(); };
  if (!/^[a-f0-9]{64}$/.test(input.fingerprint || '') || !Array.isArray(input.actions) || input.actions.length < 1 || input.actions.length > 3) throw new Error('Bitte eine Auswertung mit Datenstand und ein bis drei Maßnahmen speichern.');
  return { ...range, fingerprint: input.fingerprint, summary: text(input.summary, 800), actions: input.actions.map((action: any) => {
    if (!['hoch','mittel','niedrig'].includes(action.priority)) throw new Error('Ungültige Priorität.');
    return { title: text(action.title, 100), evidence: text(action.evidence, 400), nextStep: text(action.nextStep, 500), priority: action.priority as KpiAction['priority'] };
  }) };
}
