import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';

const compiled=await build({entryPoints:['src/lib/legalPolicy.js'],bundle:true,platform:'node',format:'cjs',write:false,
 define:{__PARKSHARE_LEGAL_QA__:'true',__PARKSHARE_LEGAL_ACCEPTANCE_QA__:'true'}});
const module={exports:{}};
new Function('module','exports',compiled.outputFiles[0].text)(module,module.exports);
const {recordLegalAcceptance}=module.exports;
const session=id=>({auth:{getSession:async()=>({data:{session:{user:{id},access_token:'synthetic-session'}},error:null})}});
const acceptance={id:'synthetic-receipt',releaseId:'2027-01-01-draft'};

test('the acceptance client sends only consent and release under the owning session',async()=>{
 let request;
 const saved=await recordLegalAcceptance(session('owner'),'owner',true,async(url,options)=>{
  request={url,options};return {ok:true,json:async()=>({acceptance})};
 });
 assert.deepEqual(saved,acceptance);assert.equal(request.url,'/api/legal-acceptance');
 assert.equal(request.options.headers.Authorization,'Bearer synthetic-session');
 assert.equal(request.options.cache,'no-store');
 assert.deepEqual(JSON.parse(request.options.body),{acceptTerms:true,releaseId:'2027-01-01-draft'});
});
test('missing consent or a changed session cannot submit an acceptance',async()=>{
 let calls=0;const fetcher=async()=>{calls++;};
 await assert.rejects(recordLegalAcceptance(session('owner'),'owner',false,fetcher),/accept/);
 await assert.rejects(recordLegalAcceptance(session('other'),'owner',true,fetcher),/account changed/);
 await assert.rejects(recordLegalAcceptance({auth:{getSession:async()=>({data:{session:null}})}},'owner',true,fetcher),/account changed/);
 assert.equal(calls,0);
});
test('acceptance is not confirmed by a failed, missing or wrong-release receipt',async()=>{
 for(const response of [{ok:false,body:{error:'Synthetic service failure'}},{ok:true,body:{}},{ok:true,body:{acceptance:{...acceptance,releaseId:'old-release'}}}]) {
  await assert.rejects(recordLegalAcceptance(session('owner'),'owner',true,async()=>({ok:response.ok,json:async()=>response.body})),/failure|confirm/);
 }
});
