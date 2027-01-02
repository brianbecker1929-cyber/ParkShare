import test from 'node:test';
import assert from 'node:assert/strict';
import {legalPolicyConfiguration,configuredLegalRelease,acceptRegisteredLegal} from '../api/_legal-acceptance.js';
import {LEGAL_DRAFT_RELEASE} from '../shared/legalRelease.js';
import {LEGAL_PUBLISHED_RELEASE} from '../shared/legalPublishedRelease.js';
import {LEGAL_PREVIOUS_PUBLISHED_RELEASE} from '../shared/legalPreviousRelease.js';

const qa={LEGAL_POLICY_QA_ENABLED:'true',VERCEL_ENV:'preview',VERCEL_PROJECT_ID:'prj_HKX5OcxoBCUDEwqeDNsPD2vh87wC',
 SUPABASE_URL:'https://heqxirlsorcztsawaldg.supabase.co',VITE_SUPABASE_URL:'https://heqxirlsorcztsawaldg.supabase.co',STRIPE_SECRET_KEY:'sk_test_synthetic'};
const production={LEGAL_POLICY_PRODUCTION_ENABLED:'true',VERCEL_ENV:'production',VERCEL_PROJECT_ID:'prj_oGpk1UWJ0NfPfAIxBYQv6bkv437z',
 SUPABASE_URL:'https://oyxrussraxjgqwzpwyca.supabase.co',VITE_SUPABASE_URL:'https://oyxrussraxjgqwzpwyca.supabase.co',STRIPE_SECRET_KEY:'sk_live_synthetic',
 LEGAL_SUPPLIER_ADDRESS:'123 Synthetic Business Road, Toronto ON M5V 2T6',VITE_LEGAL_SUPPLIER_ADDRESS:'123 Synthetic Business Road, Toronto ON M5V 2T6'};
const USER='00000000-0000-4000-8000-00000000c101';
function database({publishedReady=true,name='Synthetic Consumer'}={}){
 const calls=[];return {calls,from(){return{select(columns){calls.push({columns});return this;},eq(){return this;},async maybeSingle(){return{data:{role:'driver',name}};}};},
 async rpc(name,args){calls.push({name,args});if(name==='legal_policy_published_release_ready')return{data:publishedReady};
 if(name.endsWith('_ready'))return{data:true};assert.equal(name,'record_legal_policy_acceptance');return{data:{id:'00000000-0000-4000-8000-00000000c102',
 subjectId:args.p_subject_id,subjectKind:'registered',role:args.p_role,context:args.p_context,releaseId:args.p_release_id,bundleSha256:args.p_bundle_sha256,acceptedAt:'2027-01-02T06:00:00Z'}};}};
}

test('both release modes stay off without an explicit flag, including a configured Live project',()=>{
 assert.equal(legalPolicyConfiguration({}),null);
 assert.equal(legalPolicyConfiguration({...production,LEGAL_POLICY_PRODUCTION_ENABLED:'false'}),null);
 assert.equal(legalPolicyConfiguration({...qa,LEGAL_POLICY_QA_ENABLED:'false',LEGAL_POLICY_RELEASE_ID:LEGAL_PUBLISHED_RELEASE.id}),null);
 assert.throws(()=>legalPolicyConfiguration({...production,LEGAL_POLICY_QA_ENABLED:'true'}),{code:'legal_policy_configuration'});
});

test('QA retains its historical draft default and only trusted deployment configuration selects the final archive',()=>{
 assert.equal(legalPolicyConfiguration(qa).release,LEGAL_DRAFT_RELEASE);
 assert.equal(legalPolicyConfiguration({...qa,STRIPE_SECRET_KEY:'rk_test_synthetic'}).release,LEGAL_DRAFT_RELEASE);
 assert.throws(()=>legalPolicyConfiguration({...qa,STRIPE_SECRET_KEY:'rk_live_synthetic'}),{code:'legal_policy_qa_configuration'});
 const active=legalPolicyConfiguration({...qa,LEGAL_POLICY_RELEASE_ID:LEGAL_PUBLISHED_RELEASE.id});
 assert.equal(active.release,LEGAL_PUBLISHED_RELEASE);assert.equal(active.supplierAddress,null);
 assert.equal(legalPolicyConfiguration({...qa,LEGAL_POLICY_RELEASE_ID:LEGAL_PREVIOUS_PUBLISHED_RELEASE.id}).release,LEGAL_PREVIOUS_PUBLISHED_RELEASE);
 assert.throws(()=>legalPolicyConfiguration({...qa,LEGAL_POLICY_RELEASE_ID:'future'}),{code:'legal_policy_configuration'});
 assert.throws(()=>configuredLegalRelease(qa,LEGAL_PUBLISHED_RELEASE),{code:'legal_policy_configuration'});
 assert.throws(()=>configuredLegalRelease({...qa,LEGAL_POLICY_RELEASE_ID:LEGAL_PUBLISHED_RELEASE.id},LEGAL_DRAFT_RELEASE),{code:'legal_policy_configuration'});
});

test('Production requires the exact project, both database URLs, Stripe Live, final release and matching approved address',()=>{
 assert.equal(legalPolicyConfiguration(production).release,LEGAL_PUBLISHED_RELEASE);
 assert.equal(legalPolicyConfiguration({...production,STRIPE_SECRET_KEY:'rk_live_synthetic'}).release,LEGAL_PUBLISHED_RELEASE);
 for(const change of [{VERCEL_ENV:'preview'},{VERCEL_PROJECT_ID:qa.VERCEL_PROJECT_ID},{SUPABASE_URL:qa.SUPABASE_URL},
 {VITE_SUPABASE_URL:qa.VITE_SUPABASE_URL},{SUPABASE_URL:'https://biydlfekindgaslgktsx.supabase.co',VITE_SUPABASE_URL:'https://biydlfekindgaslgktsx.supabase.co'},{STRIPE_SECRET_KEY:'sk_test_synthetic'},{STRIPE_SECRET_KEY:'rk_test_synthetic'},
 {LEGAL_POLICY_RELEASE_ID:LEGAL_DRAFT_RELEASE.id},{LEGAL_POLICY_RELEASE_ID:LEGAL_PREVIOUS_PUBLISHED_RELEASE.id},{LEGAL_SUPPLIER_ADDRESS:undefined},{LEGAL_SUPPLIER_ADDRESS:'  '},
 {VITE_LEGAL_SUPPLIER_ADDRESS:undefined},{VITE_LEGAL_SUPPLIER_ADDRESS:'Different address'},
 {LEGAL_SUPPLIER_ADDRESS:'Synthetic\nAddress',VITE_LEGAL_SUPPLIER_ADDRESS:'Synthetic\nAddress'},
 {LEGAL_SUPPLIER_ADDRESS:'a'.repeat(501),VITE_LEGAL_SUPPLIER_ADDRESS:'a'.repeat(501)}]){
  assert.throws(()=>legalPolicyConfiguration({...production,...change}),{code:'legal_policy_production_configuration'});
 }
 assert.throws(()=>configuredLegalRelease(production,{...LEGAL_PUBLISHED_RELEASE,bundleSha256:'0'.repeat(64)}),{code:'legal_policy_configuration'});
 assert.throws(()=>configuredLegalRelease(production,{...LEGAL_PUBLISHED_RELEASE,documents:LEGAL_PUBLISHED_RELEASE.documents.slice(1)}),{code:'legal_policy_configuration'});
});

test('the retained January 2 release keeps its own pinned readiness, acceptance and consumer-name requirements',async()=>{
 const previous=LEGAL_PREVIOUS_PUBLISHED_RELEASE,env={...qa,LEGAL_POLICY_RELEASE_ID:previous.id};
 const body={acceptTerms:true,releaseId:previous.id},db=database();
 const receipt=await acceptRegisteredLegal({db,user:{id:USER},body,env,role:'driver',context:'driver_checkout'});
 assert.equal(receipt.releaseId,'2027-01-02');assert.equal(receipt.bundleSha256,previous.bundleSha256);assert.equal(receipt.consumerName,'Synthetic Consumer');
 assert.equal(db.calls[0].columns,'role,name');
 assert.deepEqual(db.calls.find(call=>call.name==='legal_policy_published_release_ready').args,{p_release_id:previous.id,p_bundle_sha256:previous.bundleSha256});
 assert.deepEqual(db.calls.find(call=>call.name==='record_legal_policy_acceptance').args.p_documents,previous.documents);
 await assert.rejects(()=>acceptRegisteredLegal({db:database({name:null}),user:{id:USER},body,env,role:'driver',context:'driver_checkout'}),{code:'legal_consumer_name_required'});
 await assert.rejects(()=>acceptRegisteredLegal({db:database(),user:{id:USER},body:{...body,releaseId:LEGAL_PUBLISHED_RELEASE.id},env}),{code:'legal_release_changed'});
 await assert.rejects(()=>acceptRegisteredLegal({db:database({publishedReady:false}),user:{id:USER},body,env}),{code:'legal_acceptance_unavailable'});
});

test('final acceptance verifies the installed pinned release before saving and never lets a request choose its release',async()=>{
 const env={...qa,LEGAL_POLICY_RELEASE_ID:LEGAL_PUBLISHED_RELEASE.id};const db=database();
 const acceptance=await acceptRegisteredLegal({db,user:{id:USER},body:{acceptTerms:true,releaseId:LEGAL_PUBLISHED_RELEASE.id},env});
 assert.equal(acceptance.releaseId,LEGAL_PUBLISHED_RELEASE.id);
 const rpc=db.calls.filter(x=>x.name);assert.deepEqual(rpc.map(x=>x.name),['legal_policy_acceptances_ready','booking_legal_copies_ready','legal_policy_published_release_ready','record_legal_policy_acceptance']);
 assert.deepEqual(rpc[2].args,{p_release_id:LEGAL_PUBLISHED_RELEASE.id,p_bundle_sha256:LEGAL_PUBLISHED_RELEASE.bundleSha256});
 assert.deepEqual(rpc[3].args.p_documents,LEGAL_PUBLISHED_RELEASE.documents);
 const unavailable=database({publishedReady:false});await assert.rejects(()=>acceptRegisteredLegal({db:unavailable,user:{id:USER},body:{acceptTerms:true,releaseId:LEGAL_PUBLISHED_RELEASE.id},env}),{code:'legal_acceptance_unavailable'});
 assert.equal(unavailable.calls.some(x=>x.name==='record_legal_policy_acceptance'),false);
 const stale=database();await assert.rejects(()=>acceptRegisteredLegal({db:stale,user:{id:USER},body:{acceptTerms:true,releaseId:LEGAL_DRAFT_RELEASE.id},env}),{code:'legal_release_changed'});assert.equal(stale.calls.length,0);
});

test('final registered checkout requires the authoritative consumer name before saving acceptance or reserving payment',async()=>{
 const env={...qa,LEGAL_POLICY_RELEASE_ID:LEGAL_PUBLISHED_RELEASE.id},body={acceptTerms:true,releaseId:LEGAL_PUBLISHED_RELEASE.id};
 for(const name of [undefined,null,'','  ','a'.repeat(121),'Name\nInjected','Name\u0085Injected']){
  const db=database({name:name===undefined?null:name});await assert.rejects(()=>acceptRegisteredLegal({db,user:{id:USER,user_metadata:{name:'Spoofed name'}},body,env,role:'driver',context:'driver_checkout'}),{code:'legal_consumer_name_required',status:409});
  assert.deepEqual(db.calls,[{columns:'role,name'}]);
 }
 const db=database({name:'  Prince  '});await acceptRegisteredLegal({db,user:{id:USER},body,env,role:'driver',context:'driver_checkout'});assert.equal(db.calls[0].columns,'role,name');
 const draft=database({name:null});await acceptRegisteredLegal({db:draft,user:{id:USER},body:{acceptTerms:true,releaseId:LEGAL_DRAFT_RELEASE.id},env:qa,role:'driver',context:'driver_checkout'});assert.equal(draft.calls[0].columns,'role');
});
