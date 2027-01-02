import test,{afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {createHostApplicationsHandler,propertyApplicationKey} from '../api/_host-applications.js';
import {createAvailabilityPreset} from '../src/lib/listingAvailability.js';
import {LEGAL_DRAFT_RELEASE} from '../shared/legalRelease.js';
import {LEGAL_PUBLISHED_RELEASE} from '../shared/legalPublishedRelease.js';

const HOST='00000000-0000-4000-8000-00000000c101',APP='00000000-0000-4000-8000-00000000c102',RECEIPT='00000000-0000-4000-8000-00000000c103';
const qa={LEGAL_POLICY_QA_ENABLED:'true',VERCEL_ENV:'preview',VERCEL_PROJECT_ID:'prj_HKX5OcxoBCUDEwqeDNsPD2vh87wC',SUPABASE_URL:'https://heqxirlsorcztsawaldg.supabase.co',VITE_SUPABASE_URL:'https://heqxirlsorcztsawaldg.supabase.co',STRIPE_SECRET_KEY:'sk_test_synthetic'};
const original=Object.fromEntries([...Object.keys(qa),'LEGAL_POLICY_RELEASE_ID','LEGAL_POLICY_PRODUCTION_ENABLED','LEGAL_SUPPLIER_ADDRESS','VITE_LEGAL_SUPPLIER_ADDRESS'].map(key=>[key,process.env[key]]));
afterEach(()=>{for(const [key,value] of Object.entries(original))if(value===undefined)delete process.env[key];else process.env[key]=value;});
const input=()=>({action:'submit',applicationId:APP,requestId:'00000000-0000-4000-8000-00000000c104',title:'Synthetic driveway',
 address:'123 Synthetic Street, Toronto ON M5V 2T6',lat:43.65,lng:-79.38,price:3,description:'Synthetic test listing',features:[],
 photos:[`${qa.SUPABASE_URL}/storage/v1/object/public/listing-photos/${HOST}/00000000-0000-4000-8000-00000000c105.jpg`],
 spots:[{forRent:true}],availability:createAvailabilityPreset('anytime','America/Toronto'),
 legalAcceptance:{acceptTerms:true,releaseId:LEGAL_DRAFT_RELEASE.id}});
function fixture({status='draft',owner=HOST,auditFailure=false,bindFailure=false,reviewer=false}={}){
 const calls=[],application={id:APP,host_id:owner,status,address:input().address,property_key:propertyApplicationKey(input()),document_uploaded_at:'2027-01-01T20:00:00Z'};
 const db={from(table){assert.equal(table,'profiles');return {select(){return this;},eq(){return this;},async maybeSingle(){return {data:{role:'host'}};}};},
  async rpc(name,args){calls.push({name,args});
   if(name==='host_listing_application'){
    if(args.p_action==='list')return {data:[application]};if(args.p_action==='get')return {data:application};
    if(args.p_action==='submit'||args.p_action==='review')return {data:{...application,status:'submitted'}};
   }
   if(name==='claim_host_application_notifications')return {data:[]};
   if(['legal_policy_acceptances_ready','booking_legal_copies_ready','legal_policy_published_release_ready'].includes(name))return {data:true};
   if(name==='record_legal_policy_acceptance')return auditFailure?{error:{code:'synthetic_failure'}}:{data:{id:RECEIPT,subjectId:HOST,subjectKind:'registered',role:'host',context:'host_application',releaseId:args.p_release_id,bundleSha256:args.p_bundle_sha256,acceptedAt:'2027-01-01T23:00:00+00:00'}};
   if(name==='bind_host_application_legal_acceptance')return bindFailure?{error:{code:'synthetic_failure'}}:{data:true};
   assert.fail(`Unexpected RPC ${name}`);
  }};
 const handler=createHostApplicationsHandler({db,requireUser:async()=>({id:HOST,email:'host@example.invalid',app_metadata:reviewer?{parkshare_staff:true}:{}}),
  stripe:{accounts:{retrieve:()=>assert.fail('No provider mutation is needed')}},buildEmailPayload:payload=>payload,sendEmailPayload:()=>assert.fail('No email is sent'),getOrigin:()=> 'https://qa-legal.invalid',storageUrl:qa.SUPABASE_URL});
 const call=async({body=input(),method='POST',query={}}={})=>{const res={code:200,headers:{},setHeader(k,v){this.headers[k]=v;},status(n){this.code=n;return this;},json(value){this.body=value;return this;}};await handler({method,body,query},res);return res;};
 return {call,calls};
}

test('new QA Host applications save and bind the Host audit before submission',async()=>{
 Object.assign(process.env,qa);const f=fixture(),res=await f.call();assert.equal(res.code,201);
 const names=f.calls.map(x=>x.name);assert.ok(names.indexOf('record_legal_policy_acceptance')<names.indexOf('bind_host_application_legal_acceptance'));
 assert.ok(names.indexOf('bind_host_application_legal_acceptance')<f.calls.findIndex(x=>x.name==='host_listing_application'&&x.args.p_action==='submit'));
 const args=f.calls.find(x=>x.name==='record_legal_policy_acceptance').args;assert.equal(args.p_subject_id,HOST);assert.equal(args.p_role,'host');assert.equal(args.p_context,'host_application');
 assert.deepEqual(f.calls.find(x=>x.name==='bind_host_application_legal_acceptance').args,{p_actor_id:HOST,p_application_id:APP,p_acceptance_id:RECEIPT});
});

test('missing/stale Host consent or audit/binding failures cannot publish an application',async()=>{
 Object.assign(process.env,qa);
 for(const scenario of [{legalAcceptance:undefined},{legalAcceptance:{acceptTerms:true,releaseId:'legacy'}},{auditFailure:true},{bindFailure:true}]){
  const f=fixture(scenario),body=input();if(Object.hasOwn(scenario,'legalAcceptance'))body.legalAcceptance=scenario.legalAcceptance;
  const res=await f.call({body});assert.ok([400,409,503].includes(res.code));assert.equal(f.calls.some(x=>x.name==='host_listing_application'&&x.args.p_action==='submit'),false);
 }
});

test('Host ownership failure prevents accepting terms on another application',async()=>{
 Object.assign(process.env,qa);const f=fixture({owner:'00000000-0000-4000-8000-00000000c199'}),res=await f.call();assert.equal(res.code,403);
 assert.equal(f.calls.some(x=>x.name==='record_legal_policy_acceptance'),false);
});

test('old submitted retries, GET and staff review never demand a new legal contract',async()=>{
 Object.assign(process.env,{...qa,VERCEL_ENV:'production'});
 const replay=fixture({status:'submitted'}),body=input();delete body.legalAcceptance;assert.equal((await replay.call({body})).code,200);
 const list=fixture();assert.equal((await list.call({method:'GET'})).code,200);
 const review=fixture({status:'approved',reviewer:true});assert.equal((await review.call({body:{action:'review',id:APP,decision:'approved'}})).code,200);
 for(const f of [replay,list,review])assert.equal(f.calls.some(x=>x.name==='record_legal_policy_acceptance'),false);
});

test('offdefault Host submission keeps its existing behaviour without changing acceptance history',async()=>{
 Object.assign(process.env,{...qa,LEGAL_POLICY_QA_ENABLED:'false'});const f=fixture(),body=input();delete body.legalAcceptance;
 assert.equal((await f.call({body})).code,201);assert.equal(f.calls.some(x=>x.name==='record_legal_policy_acceptance'),false);
});

test('a final QA Host submission binds only the server-selected final archive and retains submitted draft replays',async()=>{
 Object.assign(process.env,qa,{LEGAL_POLICY_RELEASE_ID:LEGAL_PUBLISHED_RELEASE.id});const f=fixture(),body=input();body.legalAcceptance.releaseId=LEGAL_PUBLISHED_RELEASE.id;
 assert.equal((await f.call({body})).code,201);const audit=f.calls.find(x=>x.name==='record_legal_policy_acceptance').args;
 assert.equal(audit.p_release_id,LEGAL_PUBLISHED_RELEASE.id);assert.deepEqual(audit.p_documents,LEGAL_PUBLISHED_RELEASE.documents);assert.equal(audit.p_bundle_sha256,LEGAL_PUBLISHED_RELEASE.bundleSha256);
 const stale=fixture();assert.equal((await stale.call()).code,409);assert.equal(stale.calls.some(x=>x.name==='bind_host_application_legal_acceptance'),false);
 const replay=fixture({status:'submitted'}),retry=input();delete retry.legalAcceptance;assert.equal((await replay.call({body:retry})).code,200);assert.equal(replay.calls.some(x=>x.name==='record_legal_policy_acceptance'),false);
});
