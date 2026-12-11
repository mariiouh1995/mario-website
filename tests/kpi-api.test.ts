import {test} from 'node:test';
import assert from 'node:assert/strict';
import handler from '../src/server/kpi.ts';
function response(){return {code:0,body:null as any,headers:{} as any,setHeader(key:string,value:string){this.headers[key]=value;},status(code:number){this.code=code;return this;},json(body:any){this.body=body;return this;}};}
test('private KPI endpoint rejects anonymous requests and passwords in query/body',async()=>{
 process.env.ADMIN_PASSWORD='LOCAL-TEST-ONLY';
 for(const req of [{method:'GET',headers:{},query:{}},{method:'GET',headers:{},query:{password:'LOCAL-TEST-ONLY'}},{method:'POST',headers:{},query:{},body:{password:'LOCAL-TEST-ONLY'}}]){
  const res=response();await handler(req as any,res as any);assert.equal(res.code,401);assert.equal(res.headers['Cache-Control'],'private, no-store');assert.equal(JSON.stringify(res.body).includes('LOCAL-TEST-ONLY'),false);
 }
});
test('invalid report dates are rejected before touching the database',async()=>{
 const res=response();await handler({method:'GET',headers:{'x-admin-password':'LOCAL-TEST-ONLY'},query:{start:'invalid',end:'2026-12-11'}} as any,res as any);assert.equal(res.code,400);
});
