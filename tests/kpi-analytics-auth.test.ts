import {test} from 'node:test';
import assert from 'node:assert/strict';
import {analyticsConnection,analyticsFailure} from '../src/server/kpi-analytics-auth.ts';
const service={type:'service_account',client_email:'dashboard@test-project.iam.gserviceaccount.com',project_id:'test-project',private_key:'TEST-NOT-A-KEY'};
test('existing service account is not shadowed by unrelated Google OAuth credentials',()=>{
 const result=analyticsConnection({GOOGLE_SERVICE_ACCOUNT_JSON:JSON.stringify(service),GOOGLE_CLIENT_ID:'test-id',GOOGLE_CLIENT_SECRET:'test-secret',GOOGLE_REFRESH_TOKEN:'test-token'});
 assert.deepEqual(result.connection,{mode:'service_account',email:service.client_email,project:service.project_id});
 assert.equal(JSON.stringify(result.connection).includes(service.private_key),false);
});
test('dedicated Analytics OAuth wins without mixing incomplete credential sets',()=>{
 const base={GOOGLE_SERVICE_ACCOUNT_JSON:JSON.stringify(service),GOOGLE_CLIENT_ID:'other-id',GOOGLE_CLIENT_SECRET:'other-secret',GOOGLE_REFRESH_TOKEN:'other-token',GOOGLE_ANALYTICS_CLIENT_ID:'analytics-id'};
 assert.equal(analyticsConnection(base).connection.mode,'service_account');
 assert.equal(analyticsConnection({...base,GOOGLE_ANALYTICS_CLIENT_SECRET:'analytics-secret',GOOGLE_ANALYTICS_REFRESH_TOKEN:'analytics-token'}).connection.mode,'analytics_oauth');
 assert.equal(analyticsConnection({}).auth,null);
});
test('Google failures expose actionable reasons without request secrets',()=>{
 const error={response:{status:403,data:{error:{message:'SECRET-MUST-NOT-LEAK',details:[{'@type':'type.googleapis.com/google.rpc.ErrorInfo',reason:'SERVICE_DISABLED'}]}}},config:{headers:{Authorization:'SECRET-TOKEN'}}};
 assert.equal(analyticsFailure(error).reason,'api_disabled');
 assert.equal(JSON.stringify(analyticsFailure(error)).includes('SECRET'),false);
 assert.equal(analyticsFailure({response:{status:403}}).reason,'permission_denied');
 assert.equal(analyticsFailure({response:{status:403,data:{error:{details:[{'@type':'type.googleapis.com/google.rpc.ErrorInfo',reason:'ACCESS_TOKEN_SCOPE_INSUFFICIENT'}]}}}}).reason,'scope_missing');
});
