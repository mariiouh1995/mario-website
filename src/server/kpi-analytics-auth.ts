import { google } from 'googleapis';

export function analyticsConnection(env: Record<string, string | undefined> = process.env) {
  const oauth = (dedicated: boolean) => {
    const prefix = dedicated ? 'GOOGLE_ANALYTICS_' : 'GOOGLE_';
    const id = env[prefix+'CLIENT_ID'], secret = env[prefix+'CLIENT_SECRET'], token = env[prefix+'REFRESH_TOKEN'];
    if (!id || !secret || !token) return null;
    const auth = new google.auth.OAuth2(id,secret); auth.setCredentials({refresh_token:token});
    return {auth,connection:{mode:dedicated?'analytics_oauth':'google_oauth',email:null as string|null,project:null as string|null}};
  };
  const dedicated = oauth(true); if (dedicated) return dedicated;
  const raw = env.GOOGLE_ANALYTICS_SERVICE_ACCOUNT_JSON || env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (raw) {
    const credentials = JSON.parse(raw);
    if (credentials.private_key) credentials.private_key = credentials.private_key.replace(/\\n/g,'\n');
    const auth = new google.auth.GoogleAuth({credentials,scopes:['https://www.googleapis.com/auth/analytics.readonly']});
    // Only public account metadata leaves this module. No keys, tokens or client secrets.
    const email = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.gserviceaccount\.com$/.test(credentials.client_email||'') ? credentials.client_email : null;
    const project = /^[a-z][a-z0-9-]{4,62}$/.test(credentials.project_id||'') ? credentials.project_id : null;
    return {auth,connection:{mode:'service_account',email,project}};
  }
  return oauth(false) || {auth:null,connection:{mode:'missing',email:null,project:null}};
}

export function analyticsFailure(error: any) {
  const data = error?.response?.data?.error;
  const details = Array.isArray(data?.details) ? data.details : [];
  const reason = details.find((detail:any)=>String(detail?.['@type']||'').endsWith('ErrorInfo'))?.reason;
  const status = Number(error?.response?.status || error?.code || data?.code);
  if (reason==='SERVICE_DISABLED') return {reason:'api_disabled',message:'Die Google Analytics Data API ist im Cloud-Projekt noch nicht aktiviert.'};
  if (reason==='ACCESS_TOKEN_SCOPE_INSUFFICIENT') return {reason:'scope_missing',message:'Der Google-Verbindung fehlt die Freigabe zum Lesen von Analytics-Daten.'};
  if (status===403 || data?.status==='PERMISSION_DENIED') return {reason:'permission_denied',message:'Der Server-Verbindung fehlt der Lesezugriff auf die Analytics-Property 521522654.'};
  if (status===401 || error?.response?.data?.error==='invalid_grant') return {reason:'authentication_failed',message:'Die Google-Anmeldung der Server-Verbindung muss erneuert werden.'};
  if (status===429) return {reason:'quota',message:'Google hat das Abruflimit vorübergehend erreicht. Bitte später aktualisieren.'};
  return {reason:'request_failed',message:'Google Analytics ist derzeit nicht abrufbar. Verbindung und Data API prüfen.'};
}
