import {test} from 'node:test';
import assert from 'node:assert/strict';
import handler, {analyticsValues} from '../src/server/kpi.ts';
import crmHandler from '../api/mario-crm.ts';
function response(){return {code:0,body:null as any,headers:{} as any,setHeader(key:string,value:string){this.headers[key]=value;},status(code:number){this.code=code;return this;},json(body:any){this.body=body;return this;}};}
test('successful empty Analytics reports retain requested zero metrics and populated reports follow header names',()=>{
 assert.deepEqual(analyticsValues({},['totalUsers','sessions','screenPageViews']),{totalUsers:0,sessions:0,screenPageViews:0});
 assert.deepEqual(analyticsValues({metricHeaders:[{name:'sessions'},{name:'totalUsers'}],rows:[{metricValues:[{value:'5'},{value:'3'}]}]},['totalUsers','sessions']),{sessions:5,totalUsers:3});
});
test('private KPI endpoint rejects anonymous requests and passwords in query/body',async()=>{
 process.env.ADMIN_PASSWORD='LOCAL-TEST-ONLY';
 for(const req of [{method:'GET',headers:{},query:{}},{method:'GET',headers:{},query:{password:'LOCAL-TEST-ONLY'}},{method:'POST',headers:{},query:{},body:{password:'LOCAL-TEST-ONLY'}}]){
  const res=response();await handler(req as any,res as any);assert.equal(res.code,401);assert.equal(res.headers['Cache-Control'],'private, no-store');assert.equal(JSON.stringify(res.body).includes('LOCAL-TEST-ONLY'),false);
 }
});
test('invalid report dates are rejected before touching the database',async()=>{
 const res=response();await handler({method:'GET',headers:{'x-admin-password':'LOCAL-TEST-ONLY'},query:{start:'invalid',end:'2026-12-11'}} as any,res as any);assert.equal(res.code,400);
});

test('existing CRM dispatcher forwards KPI requests without mutating platform request objects',async()=>{
 const req=Object.freeze({method:'GET',headers:{'x-admin-password':'LOCAL-TEST-ONLY'},query:Object.freeze({action:'kpi-report',start:'invalid',end:'2026-12-11'}),body:undefined});
 const res=response();await crmHandler(req as any,res as any);assert.equal(res.code,400);assert.equal(req.query.action,'kpi-report');
});
