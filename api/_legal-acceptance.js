import {LEGAL_DRAFT_RELEASE} from '../shared/legalRelease.js';

const QA_PROJECT='prj_HKX5OcxoBCUDEwqeDNsPD2vh87wC';
const QA_DATABASE='https://heqxirlsorcztsawaldg.supabase.co';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SHA256=/^[0-9a-f]{64}$/;
const RELEASE_ID='2027-01-01-draft';
const CONTEXTS={driver:new Set(['driver_terms','driver_checkout','account_signup']),host:new Set(['host_terms','host_onboarding','host_application','account_signup'])};

export class LegalAcceptanceError extends Error {
  constructor(message,status=503,code='legal_acceptance_unavailable') {super(message);this.status=status;this.code=code;}
}

// This draft cannot change the terms or consent path on Production. Inactive
// callers retain their legacy path; an explicitly misconfigured QA fails closed.
export function legalPolicyQaEnabled(env=process.env) {
  if(env.LEGAL_POLICY_QA_ENABLED!=='true')return false;
  if(env.VERCEL_ENV!=='preview'||env.VERCEL_PROJECT_ID!==QA_PROJECT
    ||env.SUPABASE_URL!==QA_DATABASE||env.VITE_SUPABASE_URL!==QA_DATABASE
    ||!/^sk_test_[^\s]+$/.test(env.STRIPE_SECRET_KEY||'')) {
    throw new LegalAcceptanceError('The draft legal release requires the isolated QA Recovery database and Stripe Test mode.',503,'legal_policy_qa_configuration');
  }
  return true;
}

export function validateLegalRelease(release=LEGAL_DRAFT_RELEASE) {
  if(!release||release.id!==RELEASE_ID||!SHA256.test(release.bundleSha256||'')
    ||!Array.isArray(release.documents)||release.documents.length<1||release.documents.length>12) {
    throw new LegalAcceptanceError('The archived draft legal release is not configured.');
  }
  const ids=new Set();
  const documents=release.documents.map(document=>{
    if(!document||!/^[a-z][a-z0-9-]{0,59}$/.test(document.id||'')||ids.has(document.id)
      ||document.url!==`/legal/versions/${RELEASE_ID}/${document.id}.html`||!SHA256.test(document.sha256||'')) {
      throw new LegalAcceptanceError('The archived draft legal release is not configured.');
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

export async function ensureLegalPolicyReady(db) {
  const result=await db.rpc('legal_policy_acceptances_ready');
  if(result.error||result.data!==true)throw new LegalAcceptanceError('The draft legal acceptance service is not ready. Please try again.');
  const copies=await db.rpc('booking_legal_copies_ready');
  if(copies.error||copies.data!==true)throw new LegalAcceptanceError('The draft booking agreement copy service is not ready. Please try again.');
}

// role/context are trusted server arguments, never request-body authority.
// A Host may also accept Driver terms when using the parking checkout.
export async function acceptRegisteredLegal({db,user,body,env=process.env,release=LEGAL_DRAFT_RELEASE,role,context}) {
  if(!legalPolicyQaEnabled(env))throw new LegalAcceptanceError('The draft legal release is not active.',404,'legal_policy_qa_disabled');
  const archived=validateLegalAcknowledgment(body,release);
  if(!user||user.isGuest||!UUID.test(user.id||''))throw new LegalAcceptanceError('Sign in to accept these terms.',401,'legal_acceptance_auth_required');
  const profile=await db.from('profiles').select('role').eq('id',user.id).maybeSingle();
  if(profile.error)throw new LegalAcceptanceError('Your account role could not be verified. Please try again.');
  const accountRole=profile.data?.role;
  const acceptedRole=role||accountRole;
  if(!['driver','host'].includes(accountRole)||!['driver','host'].includes(acceptedRole)
    ||acceptedRole==='host'&&accountRole!=='host')throw new LegalAcceptanceError('Your account cannot accept terms for that role.',403,'legal_acceptance_role');
  const acceptedContext=context||(acceptedRole==='host'?'host_terms':'driver_terms');
  if(!CONTEXTS[acceptedRole].has(acceptedContext))throw new LegalAcceptanceError('The legal acceptance context is unavailable.');
  await ensureLegalPolicyReady(db);
  const saved=await db.rpc('record_legal_policy_acceptance',{
    p_subject_id:user.id,p_subject_kind:'registered',p_role:acceptedRole,p_context:acceptedContext,
    p_release_id:archived.id,p_bundle_sha256:archived.bundleSha256,p_documents:archived.documents,
  });
  if(saved.error)throw new LegalAcceptanceError('We could not save your legal acceptance. Please try again.');
  return validateLegalReceipt(saved.data,{subjectId:user.id,role:acceptedRole,context:acceptedContext,release:archived});
}

export function createLegalAcceptanceHandler({db,requireUser,env=process.env,release=LEGAL_DRAFT_RELEASE}) {
  return async(req,res)=>{
    res.setHeader('Cache-Control','private, no-store');
    if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Method not allowed'});}
    try {
      if(!legalPolicyQaEnabled(env))throw new LegalAcceptanceError('The draft legal release is not active.',404,'legal_policy_qa_disabled');
      const user=await requireUser(req,res);if(!user)return;
      const acceptance=await acceptRegisteredLegal({db,user,body:req.body,env,release});
      return res.status(200).json({acceptance});
    }catch(error) {
      if(error instanceof LegalAcceptanceError)return res.status(error.status).json({error:error.message,code:error.code});
      return res.status(503).json({error:'We could not save your legal acceptance. Please try again.',code:'legal_acceptance_unavailable'});
    }
  };
}
