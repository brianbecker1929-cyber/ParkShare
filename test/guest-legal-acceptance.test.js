import test,{afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {parseGuestDetails,createGuestActor} from '../api/_guest-booking.js';
import {LEGAL_PUBLISHED_RELEASE} from '../shared/legalPublishedRelease.js';
import {LEGAL_PREVIOUS_PUBLISHED_RELEASE} from '../shared/legalPreviousRelease.js';

const release={id:'2027-01-01-draft',bundleSha256:'a'.repeat(64),documents:[{id:'terms',url:'/legal/versions/2027-01-01-draft/terms.html',sha256:'b'.repeat(64)}]};
const qa={LEGAL_POLICY_QA_ENABLED:'true',VERCEL_ENV:'preview',VERCEL_PROJECT_ID:'prj_HKX5OcxoBCUDEwqeDNsPD2vh87wC',
 SUPABASE_URL:'https://heqxirlsorcztsawaldg.supabase.co',VITE_SUPABASE_URL:'https://heqxirlsorcztsawaldg.supabase.co',STRIPE_SECRET_KEY:'sk_test_synthetic',
 GUEST_CHECKOUT_ENABLED:'true',GUEST_BOOKING_SECRET:'guest-legal-test-only-key-at-least-32-bytes'};
const original=Object.fromEntries([...Object.keys(qa),'LEGAL_POLICY_RELEASE_ID','LEGAL_POLICY_PRODUCTION_ENABLED','LEGAL_SUPPLIER_ADDRESS','VITE_LEGAL_SUPPLIER_ADDRESS'].map(key=>[key,process.env[key]]));
afterEach(()=>{for(const [key,value] of Object.entries(original))if(value===undefined)delete process.env[key];else process.env[key]=value;});
const details={email:'guest@example.invalid',acceptTerms:true,releaseId:release.id,vehicle:{vehicleMake:'Honda',vehicleModel:'Civic',vehicleColour:'Blue',licensePlate:'LEGAL123'}};
const request={method:'POST',headers:{host:'qa-legal.invalid',origin:'https://qa-legal.invalid'},socket:{remoteAddress:'192.0.2.1'}};
const response=()=>({headers:{},setHeader(k,v){this.headers[k]=v;},getHeader(k){return this.headers[k];}});
function dbFixture({badReceipt=false,ready=true,badName=false}={}){
 const calls=[];return {calls,async rpc(name,args){calls.push({name,args});if(['legal_policy_acceptances_ready','booking_legal_copies_ready','legal_policy_published_release_ready'].includes(name))return {data:ready};
  const acceptedAt='2027-01-01T23:00:00+00:00';
  return {data:{id:args.p_id,kind:'guest',isGuest:true,name:badName?'Different name':args.p_contact_name,version:1,email:args.p_email,vehicle:args.p_vehicle,expiresAt:args.p_expires_at,
   termsVersion:args.p_release_id||'guest-checkout-2026-12-31',termsAcceptedAt:acceptedAt,
   ...(['guest_create_participant_with_legal','guest_create_participant_with_named_legal'].includes(name)?{legalAcceptance:{id:'00000000-0000-4000-8000-000000000103',subjectId:args.p_id,subjectKind:'guest',role:'driver',context:'guest_checkout',releaseId:args.p_release_id,bundleSha256:badReceipt?'c'.repeat(64):args.p_bundle_sha256,acceptedAt}}:{})}};}};
}

test('new QA guests must accept the exact displayed release before an identity can be created',()=>{
 assert.throws(()=>parseGuestDetails({...details,releaseId:undefined},{env:qa,release}),{code:'legal_release_changed'});
 assert.equal(parseGuestDetails(details,{env:qa,release}).releaseId,release.id);
 assert.equal(parseGuestDetails(details,{env:{...qa,LEGAL_POLICY_QA_ENABLED:'false'},release}).releaseId,undefined);
});

test('QA guest creation stores a versioned audit before issuing its private capability',async()=>{
 Object.assign(process.env,qa);const db=dbFixture(),res=response();const actor=await createGuestActor(request,res,{db,details,origin:'https://qa-legal.invalid',release});
 assert.deepEqual(db.calls.map(x=>x.name),['legal_policy_acceptances_ready','booking_legal_copies_ready','guest_create_participant_with_legal']);
 assert.equal(db.calls[2].args.p_release_id,release.id);assert.deepEqual(db.calls[2].args.p_documents,release.documents);
 assert.equal(actor.legalAcceptance.subjectId,actor.id);assert.equal(actor.termsVersion,release.id);assert.ok(res.headers['Set-Cookie']);
});

test('offdefault guest creation retains the original RPC and original terms without a new audit',async()=>{
 Object.assign(process.env,{...qa,LEGAL_POLICY_QA_ENABLED:'false'});const db=dbFixture();const actor=await createGuestActor(request,response(),{db,details,origin:'https://qa-legal.invalid',release});
 assert.deepEqual(db.calls.map(x=>x.name),['guest_create_participant']);assert.equal(actor.termsVersion,'guest-checkout-2026-12-31');assert.equal(actor.legalAcceptance,undefined);
});

test('missing schema or an unverified guest audit cannot issue a cookie or claim success',async()=>{
 Object.assign(process.env,qa);
 for(const options of [{ready:false},{badReceipt:true}]){const res=response();await assert.rejects(()=>createGuestActor(request,res,{db:dbFixture(options),details,origin:'https://qa-legal.invalid',release}));assert.equal(res.headers['Set-Cookie'],undefined);}
});

test('only final guests require a bounded printable consumer name; mononyms are retained after trimming',()=>{
 const env={...qa,LEGAL_POLICY_RELEASE_ID:LEGAL_PUBLISHED_RELEASE.id},input={...details,releaseId:LEGAL_PUBLISHED_RELEASE.id};
 for(const name of [undefined,null,'','  ','a'.repeat(121),'Name\nInjected','Name\u0085Injected','Name\u2028Injected']){
  assert.throws(()=>parseGuestDetails({...input,name},{env}),{code:'guest_name_required'});
 }
 assert.equal(parseGuestDetails({...input,name:'  Prince  '},{env}).name,'Prince');
 assert.equal(parseGuestDetails({...details,name:'Name\nIgnored'},{env:qa,release}).name,undefined);
 assert.equal(parseGuestDetails({...details,name:undefined},{env:{}}).name,undefined);
});

test('final guest creation uses the named RPC and validates its stored name before issuing access',async()=>{
 Object.assign(process.env,qa,{LEGAL_POLICY_RELEASE_ID:LEGAL_PUBLISHED_RELEASE.id});
 const input={...details,releaseId:LEGAL_PUBLISHED_RELEASE.id,name:'  Prince  '};const db=dbFixture(),res=response();
 const actor=await createGuestActor(request,res,{db,details:input,origin:'https://qa-legal.invalid'});
 assert.deepEqual(db.calls.map(x=>x.name),['legal_policy_acceptances_ready','booking_legal_copies_ready','legal_policy_published_release_ready','guest_create_participant_with_named_legal']);
 assert.equal(db.calls[3].args.p_contact_name,'Prince');assert.equal(db.calls[3].args.p_release_id,LEGAL_PUBLISHED_RELEASE.id);assert.equal(actor.name,'Prince');assert.ok(res.headers['Set-Cookie']);
 const failed=response();await assert.rejects(()=>createGuestActor(request,failed,{db:dbFixture({badName:true}),details:input,origin:'https://qa-legal.invalid'}),{code:'guest_unavailable'});assert.equal(failed.headers['Set-Cookie'],undefined);
});

test('retained January 2 guest checkout still requires and verifies its name and exact archived release',async()=>{
 const previous=LEGAL_PREVIOUS_PUBLISHED_RELEASE;
 Object.assign(process.env,qa,{LEGAL_POLICY_RELEASE_ID:previous.id});
 const input={...details,releaseId:previous.id,name:'  Prince  '};
 assert.throws(()=>parseGuestDetails({...input,name:undefined},{env:process.env}),{code:'guest_name_required'});
 const db=dbFixture(),res=response(),actor=await createGuestActor(request,res,{db,details:input,origin:'https://qa-legal.invalid'});
 assert.deepEqual(db.calls.map(call=>call.name),['legal_policy_acceptances_ready','booking_legal_copies_ready','legal_policy_published_release_ready','guest_create_participant_with_named_legal']);
 assert.deepEqual(db.calls[2].args,{p_release_id:previous.id,p_bundle_sha256:previous.bundleSha256});
 assert.equal(db.calls[3].args.p_contact_name,'Prince');assert.deepEqual(db.calls[3].args.p_documents,previous.documents);
 assert.equal(actor.termsVersion,previous.id);assert.equal(actor.name,'Prince');assert.ok(res.headers['Set-Cookie']);
});
