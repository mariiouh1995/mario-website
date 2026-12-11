import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const blobRequire=createRequire(require.resolve('@vercel/blob'));
const oidcRequire=createRequire(blobRequire.resolve('@vercel/oidc'));
const config=oidcRequire('@vercel/cli-config');

test('patched Zod preserves Vercel config parsing without reading real credentials',()=>{
 const input={currentTeam:'team_local_test',telemetry:{enabled:false},unknownFutureSetting:'preserved'};
 assert.deepEqual(config.parseGlobalConfig(input),input);
 assert.throws(()=>config.parseGlobalConfig({currentTeam:123}));
 const auth={token:'LOCAL-NOT-A-REAL-TOKEN',refreshToken:'LOCAL-NOT-A-REAL-REFRESH',expiresAt:123456};
 assert.deepEqual(config.parseAuthConfig(auth),auth);
 assert.throws(()=>config.parseAuthConfig({expiresAt:'invalid'}));
});

test('updated Blob SDK retains the existing upload and media-management exports',async()=>{
 const client=await import('@vercel/blob/client');
 const server=await import('@vercel/blob');
 for(const name of ['upload','handleUpload']) assert.equal(typeof client[name],'function');
 for(const name of ['put','list','del']) assert.equal(typeof server[name],'function');
});
