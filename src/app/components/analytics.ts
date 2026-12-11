import { getConsent } from './consent';
import { publicPaths } from '../../content/seo';
const measurementId = import.meta.env?.VITE_GA_MEASUREMENT_ID || 'G-YPBWYFCNYX';
// The existing stream belongs to Google's migrated tag container. Its G- alias
// returns 404; load the working GT- container and send events only to this stream.
const tagId = import.meta.env?.VITE_GOOGLE_TAG_ID || (measurementId === 'G-YPBWYFCNYX' ? 'GT-W6X7KF8B' : measurementId);
const validId = /^G-[A-Z0-9]+$/.test(measurementId) && /^(G|GT)-[A-Z0-9]+$/.test(tagId);
const privateRoute = (path: string) => /^\/(admin|kundenportal|angebot)(\/|$)/.test(path);
let initialized = false;
let lastPage = '';
// Keep only campaign labels, never arbitrary queries, email addresses or portal tokens.
const entryUrl = typeof location === 'undefined' ? null : new URL(location.href);
function pageLocation(path: string) {
  const url = new URL(path, location.origin);
  if (entryUrl && path === entryUrl.pathname) {
    for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_id', 'utm_content']) {
      const value = entryUrl.searchParams.get(key);
      if (value && /^[a-zA-Z0-9._~-]{1,100}$/.test(value)) url.searchParams.set(key, value);
    }
  }
  return url.href;
}
function externalReferrer() {
  try {
    const referrer = new URL(document.referrer);
    if (!['http:', 'https:'].includes(referrer.protocol) || referrer.hostname === location.hostname) return '';
    return referrer.origin + '/';
  } catch { return ''; }
}
const allowed = () => validId && publicPaths.includes(location.pathname) && !new URLSearchParams(location.search).has('cms-preview') && getConsent()?.analytics === true;
const disabledKey = `ga-disable-${measurementId}`;
declare global { interface Window { dataLayer: any[]; gtag: (...args: any[]) => void; } }
function clearAnalyticsCookies() {
  const hosts = location.hostname.split('.');
  const domains = ['', location.hostname, ...hosts.map((_, index) => '.' + hosts.slice(index).join('.'))];
  for (const entry of document.cookie.split(';')) {
    const name = entry.trim().split('=')[0];
    if (!/^(_ga(?:_|$)|_gid$|_gat)/.test(name)) continue;
    for (const domain of domains) document.cookie = `${name}=; Max-Age=0; path=/${domain ? '; domain=' + domain : ''}; SameSite=Lax`;
  }
}
export function updateGoogleConsent() {
  (window as any)[disabledKey] = !allowed();
  if (!allowed()) {
    if (initialized) window.gtag?.('consent', 'update', { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    clearAnalyticsCookies();
    lastPage = '';
    return;
  }
  if (!initialized) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('consent', 'default', { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    window.gtag('consent', 'update', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    window.gtag('js', new Date());
    window.gtag('config', measurementId, { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false, cookie_expires: 15552000, cookie_update: false, page_location: pageLocation(location.pathname), page_referrer: externalReferrer() });
    const script = document.createElement('script');
    script.id = 'mario-analytics';
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(tagId);
    document.head.appendChild(script);
    initialized = true;
  } else window.gtag('consent', 'update', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
  trackPageView(location.pathname);
}
export function trackPageView(url: string, title?: string) {
  const path = url.split(/[?#]/)[0];
  if (!allowed() || privateRoute(path) || !initialized) return;
  if (lastPage === path) return;
  const pageReferrer = lastPage ? location.origin + lastPage : externalReferrer();
  lastPage = path;
  window.gtag('set', { page_location: pageLocation(path), page_referrer: pageReferrer });
  window.gtag('event', 'page_view', { page_location: pageLocation(path), page_referrer: pageReferrer, page_title: title || document.title, send_to: measurementId });
}
export function restoreConsentFromStorage() { updateGoogleConsent(); }
export function trackLeadEvent(event: 'inquiry_start' | 'generate_lead', leadType: string): boolean {
  if (!allowed() || !initialized || !['wedding', 'animal', 'portrait', 'general'].includes(leadType)) return false;
  // Only the category and public page are sent; never names, contact details or messages.
  try {
    window.gtag('event', event, { lead_type: leadType, form_id: 'contact-inquiry', page_location: pageLocation(location.pathname), send_to: measurementId });
    return true;
  } catch { return false; } // Analytics must not interrupt a successfully saved enquiry.
}
if (typeof window !== 'undefined') window.addEventListener('mario:consent', updateGoogleConsent);
