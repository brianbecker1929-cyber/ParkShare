import test from 'node:test';
import assert from 'node:assert/strict';
import {legalPolicyQaEnabled,acceptRegisteredLegal,createLegalAcceptanceHandler,validateLegalAcknowledgment} from '../api/_legal-acceptance.js';

const USER='00000000-0000-4000-8000-000000000101',OTHER='00000000-0000-4000-8000-000000000102';
const RECEIPT='00000000-0000-4000-8000-000000000103';
const release={id:'2027-01-01-draft',bundleSha256:'a'.repeat(64),documents:[{id:'terms',url:'/legal/versions/2027-01-01-draft/terms.html',sha256:'b'.repeat(64)}]};
const env={LEGAL_POLICY_QA_ENABLED:'true',VERCEL_ENV:'preview',VERCEL_PROJECT_ID:'prj_HKX5OcxoBCUDEwqeDNsPD2vh87wC',
 SUPABASE_URL:'https://heqxirlsorcztsawaldg.supabase.co',VITE_SUPABASE_URL:'https://heqxirlsorcztsawaldg.supabase.co',STRIPE_SECRET_KEY:'sk_test_synthetic'};
const body={acceptTerms:true,releaseId:release.id};
function database({role='driver',receipt={},error=null,ready=true}={}){
 const calls=[];
 const db={calls,from(table){assert.equal(table,'profiles');return {select(columns){assert.equal(columns,'role');return this;},eq(column,id){assert.equal(column,'id');assert.equal(id,USER);return this;},async maybeSingle(){return {data:{role},error:null};}};},
  async rpc(name,args){calls.push({name,args});if(['legal_policy_acceptances_ready','booking_legal_copies_ready'].includes(name))return {data:ready,error:null};
   assert.equal(name,'record_legal_policy_acceptance');return {data:{id:RECEIPT,subjectId:args.p_subject_id,subjectKind:'registered',role:args.p_role,context:args.p_context,
    releaseId:args.p_release_id,bundleSha256:args.p_bundle_sha256,acceptedAt:'2027-01-01T23:00:00+00:00',...receipt},error};}};
 return db;
}
function response(){return {code:200,headers:{},setHeader(k,v){this.headers[k]=v;},status(n){this.code=n;return this;},json(value){this.body=value;return this;}};}

test('draft acceptance is off by default and explicit activation rejects every non-QA binding',()=>{
 assert.equal(legalPolicyQaEnabled({}),false);
 assert.equal(legalPolicyQaEnabled({...env,LEGAL_POLICY_QA_ENABLED:'false',VERCEL_ENV:'production'}),false);
 assert.equal(legalPolicyQaEnabled(env),true);
 assert.equal(legalPolicyQaEnabled({...env,STRIPE_SECRET_KEY:'rk_test_synthetic'}),true);
 for(const change of [{VERCEL_ENV:'production'},{VERCEL_PROJECT_ID:'other'},
  {SUPABASE_URL:'https://production.invalid'},{VITE_SUPABASE_URL:'https://other.invalid'},
  {STRIPE_SECRET_KEY:'sk_live_synthetic'},{STRIPE_SECRET_KEY:'rk_live_synthetic'}]){
  assert.throws(()=>legalPolicyQaEnabled({...env,...change}),{code:'legal_policy_qa_configuration'});
 }
});

test('the authenticated account and persisted role determine the stored subject; timestamps come from the database',async()=>{
 const db=database();const saved=await acceptRegisteredLegal({db,user:{id:USER,user_metadata:{role:'host',legal_agreed_at:'1999-01-01'}},body,env,release});
 assert.equal(saved.subjectId,USER);assert.equal(saved.role,'driver');assert.equal(saved.context,'driver_terms');assert.equal(saved.acceptedAt,'2027-01-01T23:00:00+00:00');
 assert.deepEqual(db.calls.map(x=>x.name),['legal_policy_acceptances_ready','booking_legal_copies_ready','record_legal_policy_acceptance']);
 assert.deepEqual(db.calls[2].args,{p_subject_id:USER,p_subject_kind:'registered',p_role:'driver',p_context:'driver_terms',p_release_id:release.id,p_bundle_sha256:release.bundleSha256,p_documents:release.documents});
});

test('request fields cannot spoof identity, role, context, digest or an acceptance timestamp',async()=>{
 for(const injected of [{subjectId:OTHER},{actorId:OTHER},{role:'host'},{context:'host_application'},{acceptedAt:'1999-01-01'},{bundleSha256:'c'.repeat(64)}]){
  const db=database();await assert.rejects(()=>acceptRegisteredLegal({db,user:{id:USER},body:{...body,...injected},env,release}),{code:'legal_acceptance_invalid'});assert.equal(db.calls.length,0);
 }
});

test('missing acknowledgement and stale releases cannot be saved',async()=>{
 for(const [input,code] of [[{acceptTerms:false,releaseId:release.id},'legal_acceptance_required'],[{acceptTerms:true,releaseId:'legacy'},'legal_release_changed'],[undefined,'legal_acceptance_invalid']]){
  const db=database();await assert.rejects(()=>acceptRegisteredLegal({db,user:{id:USER},body:input,env,release}),{code});assert.equal(db.calls.length,0);
 }
 assert.throws(()=>validateLegalAcknowledgment(body,{...release,bundleSha256:'not-configured'}),{code:'legal_acceptance_unavailable'});
});

test('Hosts can accept Driver terms for parking while Drivers cannot assert Host authority',async()=>{
 const db=database({role:'host'});const receipt=await acceptRegisteredLegal({db,user:{id:USER},body,env,release,role:'driver',context:'driver_checkout'});assert.equal(receipt.role,'driver');
 await assert.rejects(()=>acceptRegisteredLegal({db:database(),user:{id:USER},body,env,release,role:'host',context:'host_application'}),{code:'legal_acceptance_role'});
 const host=await acceptRegisteredLegal({db:database({role:'host'}),user:{id:USER},body,env,release,context:'host_application'});assert.equal(host.role,'host');
});

test('a missing schema, database failure, or mismatched receipt is never acknowledged as saved',async()=>{
 for(const options of [{ready:false},{error:{code:'PGRST202'}},{receipt:{id:null}},{receipt:{subjectId:OTHER}},
  {receipt:{releaseId:'legacy'}},{receipt:{acceptedAt:'invalid'}},{receipt:{bundleSha256:'c'.repeat(64)}}]){
  await assert.rejects(()=>acceptRegisteredLegal({db:database(options),user:{id:USER},body,env,release}),{code:'legal_acceptance_unavailable'});
 }
});

test('the endpoint validates authentication, supports POST only and refuses activation before authentication on Production',async()=>{
 let authCalls=0;const db=database();const handler=createLegalAcceptanceHandler({db,env,release,requireUser:async()=>{authCalls++;return {id:USER};}});
 const success=response();await handler({method:'POST',body},success);assert.equal(success.code,200);assert.equal(success.body.acceptance.id,RECEIPT);assert.equal(success.headers['Cache-Control'],'private, no-store');
 const get=response();await handler({method:'GET'},get);assert.equal(get.code,405);assert.equal(authCalls,1);
 const production=response();await createLegalAcceptanceHandler({db,env:{...env,VERCEL_ENV:'production'},release,requireUser:async()=>assert.fail('Production cannot enter draft acceptance')})({method:'POST',body},production);
 assert.equal(production.code,503);assert.equal(production.body.acceptance,undefined);
 const unauthenticated=response();await createLegalAcceptanceHandler({db,env,release,requireUser:async(req,res)=>{res.status(401).json({error:'Sign in required'});return null;}})({method:'POST',body},unauthenticated);assert.equal(unauthenticated.code,401);
});
