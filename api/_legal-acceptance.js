import {LEGAL_DRAFT_RELEASE} from '../shared/legalRelease.js';
import {LEGAL_PUBLISHED_RELEASE} from '../shared/legalPublishedRelease.js';
import {LEGAL_PREVIOUS_PUBLISHED_RELEASE} from '../shared/legalPreviousRelease.js';

const QA_PROJECT='prj_HKX5OcxoBCUDEwqeDNsPD2vh87wC';
const QA_DATABASE='https://heqxirlsorcztsawaldg.supabase.co';
const PRODUCTION_PROJECT='prj_oGpk1UWJ0NfPfAIxBYQv6bkv437z';
const PRODUCTION_DATABASE='https://oyxrussraxjgqwzpwyca.supabase.co';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SHA256=/^[0-9a-f]{64}$/;
const PUBLISHED_RELEASES=new Map([LEGAL_PREVIOUS_PUBLISHED_RELEASE,LEGAL_PUBLISHED_RELEASE].map(release=>[release.id,release]));
const RELEASE_IDS=new Set([LEGAL_DRAFT_RELEASE.id,...PUBLISHED_RELEASES.keys()]);
const CONTEXTS={driver:new Set(['driver_terms','driver_checkout','account_signup']),host:new Set(['host_terms','host_onboarding','host_application','account_signup'])};

export class LegalAcceptanceError extends Error {
  constructor(message,status=503,code='legal_acceptance_unavailable') {super(message);this.status=status;this.code=code;}
}

// A retained final release keeps its receipt requirements when a newer package
// is prepared. The trusted deployment still selects one exact release.
export function isPublishedLegalRelease(release){return PUBLISHED_RELEASES.has(release?.id);}

// Both modes default off. Their targets and key classes are independent, so a
// copied Preview flag or stale review branch cannot activate live acceptance.
export function legalPolicyConfiguration(env=process.env) {
  const qa=env.LEGAL_POLICY_QA_ENABLED==='true',production=env.LEGAL_POLICY_PRODUCTION_ENABLED==='true';
  if(qa&&production)throw new LegalAcceptanceError('Only one legal release mode can be active.',503,'legal_policy_configuration');
  if(!qa&&!production)return null;
  const supplierAddress=typeof env.LEGAL_SUPPLIER_ADDRESS==='string'?env.LEGAL_SUPPLIER_ADDRESS.trim():'';
  const addressValid=Boolean(supplierAddress)&&supplierAddress.length<=500&&!/[\x00-\x1f\x7f-\x9f\u2028\u2029]/.test(supplierAddress)
    &&env.VITE_LEGAL_SUPPLIER_ADDRESS===supplierAddress;
  if(production){
    if(env.VERCEL_ENV!=='production'||env.VERCEL_PROJECT_ID!==PRODUCTION_PROJECT
      ||env.SUPABASE_URL!==PRODUCTION_DATABASE||env.VITE_SUPABASE_URL!==PRODUCTION_DATABASE
      ||!/^(?:sk|rk)_live_[^\s]+$/.test(env.STRIPE_SECRET_KEY||'')
      ||env.LEGAL_POLICY_RELEASE_ID!==undefined&&env.LEGAL_POLICY_RELEASE_ID!==LEGAL_PUBLISHED_RELEASE.id||!addressValid) {
      throw new LegalAcceptanceError('The published legal release requires the verified Production project, database, Stripe Live mode and approved supplier address.',503,'legal_policy_production_configuration');
    }
    return {mode:'production',release:LEGAL_PUBLISHED_RELEASE,supplierAddress};
  }
  if(env.VERCEL_ENV!=='preview'||env.VERCEL_PROJECT_ID!==QA_PROJECT
      ||env.SUPABASE_URL!==QA_DATABASE||env.VITE_SUPABASE_URL!==QA_DATABASE
      ||!/^(?:sk|rk)_test_[^\s]+$/.test(env.STRIPE_SECRET_KEY||'')) {
    throw new LegalAcceptanceError('The legal review requires the isolated QA Recovery database and Stripe Test mode.',503,'legal_policy_qa_configuration');
  }
  const id=env.LEGAL_POLICY_RELEASE_ID??LEGAL_DRAFT_RELEASE.id;
  if(!RELEASE_IDS.has(id))throw new LegalAcceptanceError('The configured legal release is unavailable.',503,'legal_policy_configuration');
  if((supplierAddress||env.VITE_LEGAL_SUPPLIER_ADDRESS)&&!addressValid)throw new LegalAcceptanceError('The server and browser supplier address must match.',503,'legal_policy_qa_configuration');
  return {mode:'qa',release:id===LEGAL_DRAFT_RELEASE.id?LEGAL_DRAFT_RELEASE:PUBLISHED_RELEASES.get(id),supplierAddress:addressValid?supplierAddress:null};
}

export function legalPolicyEnabled(env=process.env){return legalPolicyConfiguration(env)!==null;}
// Retain the historical helper for callers/tests that inspect QA specifically.
export function legalPolicyQaEnabled(env=process.env){return legalPolicyConfiguration(env)?.mode==='qa';}
export function resolveLegalPolicyRelease(env=process.env){return legalPolicyConfiguration(env)?.release??null;}

export function configuredLegalRelease(env=process.env,trustedReleaseOverride){
  const configuration=legalPolicyConfiguration(env);if(!configuration)return null;
  const expected=configuration.release,release=trustedReleaseOverride??expected;
  if(release?.id!==expected.id||configuration.mode==='production'&&(
    release.bundleSha256!==expected.bundleSha256||JSON.stringify(release.documents)!==JSON.stringify(expected.documents))) {
    throw new LegalAcceptanceError('The active legal release does not match this deployment.',503,'legal_policy_configuration');
  }
  return validateLegalRelease(release);
}

export function validateLegalRelease(release=LEGAL_DRAFT_RELEASE) {
  if(!release||!RELEASE_IDS.has(release.id)||!SHA256.test(release.bundleSha256||'')
    ||!Array.isArray(release.documents)||release.documents.length<1||release.documents.length>12) {
    throw new LegalAcceptanceError('The archived legal release is not configured.');
  }
  const ids=new Set();
  const documents=release.documents.map(document=>{
    if(!document||!/^[a-z][a-z0-9-]{0,59}$/.test(document.id||'')||ids.has(document.id)
      ||document.url!==`/legal/versions/${release.id}/${document.id}.html`||!SHA256.test(document.sha256||'')) {
      throw new LegalAcceptanceError('The archived legal release is not configured.');
    }
    ids.add(document.id);return {id:document.id,url:document.url,sha256:document.sha256};
  });
  return {id:release.id,bundleSha256:release.bundleSha256,documents};
}

export function validateLegalAcknowledgment(body,release=LEGAL_DRAFT_RELEASE) {
  const archived=validateLegalRelease(release);
  if(!body||typeof body!=='object'||Array.isArray(body)
    ||Object.keys(body).some(key=>!['acceptTerms','releaseId'].includes(key))) {
    throw new LegalAcceptanceError('Submit only your acceptance of the displayed legal release.',400,'legal_acceptance_invalid');
  }
  if(body.acceptTerms!==true)throw new LegalAcceptanceError('Read and accept the displayed terms before continuing.',400,'legal_acceptance_required');
  if(body.releaseId!==archived.id)throw new LegalAcceptanceError('The legal release changed. Refresh and review the displayed terms before continuing.',409,'legal_release_changed');
  return archived;
}

export function validateLegalReceipt(receipt,{subjectId,subjectKind='registered',role,context,release}) {
  if(!receipt||!UUID.test(receipt.id||'')||receipt.subjectId!==subjectId||receipt.subjectKind!==subjectKind
    ||receipt.role!==role||receipt.context!==context||receipt.releaseId!==release.id
    ||receipt.bundleSha256!==release.bundleSha256||typeof receipt.acceptedAt!=='string'
    ||!Number.isFinite(Date.parse(receipt.acceptedAt))) {
    throw new LegalAcceptanceError('We could not confirm that your legal acceptance was saved. Please try again.');
  }
  return {id:receipt.id,subjectId:receipt.subjectId,subjectKind:receipt.subjectKind,role:receipt.role,context:receipt.context,
    releaseId:receipt.releaseId,bundleSha256:receipt.bundleSha256,acceptedAt:receipt.acceptedAt};
}

export async function ensureLegalPolicyReady(db,release) {
  const result=await db.rpc('legal_policy_acceptances_ready');
  if(result.error||result.data!==true)throw new LegalAcceptanceError('The legal acceptance service is not ready. Please try again.');
  const copies=await db.rpc('booking_legal_copies_ready');
  if(copies.error||copies.data!==true)throw new LegalAcceptanceError('The booking agreement copy service is not ready. Please try again.');
  if(isPublishedLegalRelease(release)){
    const published=await db.rpc('legal_policy_published_release_ready',{p_release_id:release.id,p_bundle_sha256:release.bundleSha256});
    if(published.error||published.data!==true)throw new LegalAcceptanceError('The published legal release is not installed. Please try again.');
  }
}

// role/context are trusted server arguments, never request-body authority.
// A Host may also accept Driver terms when using the parking checkout.
export async function acceptRegisteredLegal({db,user,body,env=process.env,release,role,context}) {
  const active=configuredLegalRelease(env,release);
  if(!active)throw new LegalAcceptanceError('The legal release is not active.',404,'legal_policy_disabled');
  const archived=validateLegalAcknowledgment(body,active);
  if(!user||user.isGuest||!UUID.test(user.id||''))throw new LegalAcceptanceError('Sign in to accept these terms.',401,'legal_acceptance_auth_required');
  const needsConsumerName=isPublishedLegalRelease(archived)&&context==='driver_checkout';
  const profile=await db.from('profiles').select(needsConsumerName?'role,name':'role').eq('id',user.id).maybeSingle();
  if(profile.error)throw new LegalAcceptanceError('Your account role could not be verified. Please try again.');
  const accountRole=profile.data?.role;
  const acceptedRole=role||accountRole;
  if(!['driver','host'].includes(accountRole)||!['driver','host'].includes(acceptedRole)
    ||acceptedRole==='host'&&accountRole!=='host')throw new LegalAcceptanceError('Your account cannot accept terms for that role.',403,'legal_acceptance_role');
  const acceptedContext=context||(acceptedRole==='host'?'host_terms':'driver_terms');
  if(!CONTEXTS[acceptedRole].has(acceptedContext))throw new LegalAcceptanceError('The legal acceptance context is unavailable.');
  let consumerName;
  if(needsConsumerName){
    consumerName=typeof profile.data?.name==='string'?profile.data.name.trim():'';
    if(consumerName.length<1||consumerName.length>120||/[\x00-\x1f\x7f-\x9f\u2028\u2029]/.test(consumerName)){
      throw new LegalAcceptanceError('Add your full name in Profile before booking so it can appear in your agreement.',409,'legal_consumer_name_required');
    }
  }
  await ensureLegalPolicyReady(db,archived);
  const saved=await db.rpc('record_legal_policy_acceptance',{
    p_subject_id:user.id,p_subject_kind:'registered',p_role:acceptedRole,p_context:acceptedContext,
    p_release_id:archived.id,p_bundle_sha256:archived.bundleSha256,p_documents:archived.documents,
  });
  if(saved.error)throw new LegalAcceptanceError('We could not save your legal acceptance. Please try again.');
  const receipt=validateLegalReceipt(saved.data,{subjectId:user.id,role:acceptedRole,context:acceptedContext,release:archived});
  // Freeze the authoritative pre-payment name alongside the trusted hold. A
  // later Profile edit must not change the contract or block paid settlement.
  return consumerName?{...receipt,consumerName}:receipt;
}

export function createLegalAcceptanceHandler({db,requireUser,env=process.env,release}) {
  return async(req,res)=>{
    res.setHeader('Cache-Control','private, no-store');
    if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Method not allowed'});}
    try {
      if(!legalPolicyEnabled(env))throw new LegalAcceptanceError('The legal release is not active.',404,'legal_policy_disabled');
      const user=await requireUser(req,res);if(!user)return;
      const acceptance=await acceptRegisteredLegal({db,user,body:req.body,env,release});
      return res.status(200).json({acceptance});
    }catch(error) {
      if(error instanceof LegalAcceptanceError)return res.status(error.status).json({error:error.message,code:error.code});
      return res.status(503).json({error:'We could not save your legal acceptance. Please try again.',code:'legal_acceptance_unavailable'});
    }
  };
}
