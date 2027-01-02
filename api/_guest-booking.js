import {createHash,createHmac,randomUUID,timingSafeEqual} from 'node:crypto';
import {validateBookingVehicle,bookingVehicleMetadata} from '../src/lib/bookingVehicle.js';
import {configuredLegalRelease,validateLegalAcknowledgment,validateLegalReceipt,ensureLegalPolicyReady,isPublishedLegalRelease} from './_legal-acceptance.js';

// Guest capabilities are independent of Supabase authentication and grant access
// only to the reservation attached to their private participant UUID.
export const GUEST_COOKIE='__Host-parkshare_guest';
const DAY=86400, MAX_AGE=430*DAY, MAX_TOKEN_LENGTH=2048;
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const EMAIL=/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
export class GuestBookingError extends Error {
  constructor(message,status=401,code='guest_access_required'){super(message);this.status=status;this.code=code;}
}
function key(env=process.env){
  const value=env.GUEST_BOOKING_SECRET;
  if(typeof value!=='string'||Buffer.byteLength(value,'utf8')<32)throw new GuestBookingError('Guest booking access is unavailable.',503,'guest_unavailable');
  return value;
}
export function guestEnvironment(env=process.env){
  return createHash('sha256').update([env.SUPABASE_URL||'',env.VERCEL_PROJECT_ID||'',env.VERCEL_ENV||env.NODE_ENV||'development'].join('|')).digest('hex');
}
export function guestCheckoutEnabled(env=process.env){
  try{return env.GUEST_CHECKOUT_ENABLED==='true'&&Boolean(env.SUPABASE_URL)&&Boolean(key(env));}catch{return false;}
}
export function parseGuestDetails(payload={},{env=process.env,release}={}){
  if(!payload||typeof payload!=='object'||Array.isArray(payload))throw new GuestBookingError('Complete your guest booking details.',400,'guest_details_invalid');
  if(payload.acceptTerms!==true)throw new GuestBookingError('Accept the parking terms before continuing.',400,'guest_terms_required');
  const email=typeof payload.email==='string'?payload.email.trim().toLowerCase():'';
  if(email.length>254||/[\x00-\x1f\x7f]/.test(email)||!EMAIL.test(email))throw new GuestBookingError('Enter a valid email for your booking confirmation.',400,'guest_details_invalid');
  const candidate={...(payload.vehicle||{})};
  // "guest" is a profile-origin label, not a vehicle body type.
  if(candidate.vehicleType==='guest')candidate.vehicleType='';
  const checked=validateBookingVehicle(candidate);
  if(!checked.valid)throw new GuestBookingError('Complete your vehicle make, model, colour and licence plate.',400,'guest_details_invalid');
  const active=configuredLegalRelease(env,release);
  const legal=active?validateLegalAcknowledgment({acceptTerms:payload.acceptTerms,releaseId:payload.releaseId},active):null;
  let name;
  if(isPublishedLegalRelease(legal)){
    name=typeof payload.name==='string'?payload.name.trim():'';
    if(name.length<1||name.length>120||/[\x00-\x1f\x7f-\x9f\u2028\u2029]/.test(name))throw new GuestBookingError('Enter your name for the booking agreement (1–120 characters).',400,'guest_name_required');
  }
  return {email,vehicle:{id:'primary',...checked.vehicle},acceptTerms:true,...(legal?{releaseId:legal.id}:{}),...(name?{name}:{})};
}
export function createGuestToken({participantId,purpose='manage',expiresAt,version=1},{env=process.env,now=Date.now()}={}){
  if(!UUID.test(participantId||'')||!['checkout','manage'].includes(purpose)||!Number.isSafeInteger(version)||version<1)throw new GuestBookingError('Guest booking access is invalid.');
  const issued=Math.floor(now/1000),expires=Math.floor(new Date(expiresAt).getTime()/1000);
  if(!Number.isSafeInteger(expires)||expires<=issued||expires>issued+MAX_AGE)throw new GuestBookingError('Guest booking access has expired.');
  const body=Buffer.from(JSON.stringify({v:1,aud:guestEnvironment(env),sub:participantId,purpose,iat:issued,exp:expires,version})).toString('base64url');
  return body+'.'+createHmac('sha256',key(env)).update('parkshare-guest-v1.'+body).digest('base64url');
}
export function verifyGuestToken(token,{purpose,env=process.env,now=Date.now()}={}){
  const failure=()=>{throw new GuestBookingError('This guest booking link is invalid or expired.');};
  if(typeof token!=='string'||token.length>MAX_TOKEN_LENGTH||!/^[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+$/.test(token))return failure();
  const [body,signature]=token.split('.');
  const expected=createHmac('sha256',key(env)).update('parkshare-guest-v1.'+body).digest();
  const received=Buffer.from(signature,'base64url');
  if(received.length!==expected.length||!timingSafeEqual(received,expected))return failure();
  let claims;try{claims=JSON.parse(Buffer.from(body,'base64url').toString('utf8'));}catch{return failure();}
  const clock=Math.floor(now/1000);
  if(claims.v!==1||claims.aud!==guestEnvironment(env)||!UUID.test(claims.sub||'')||!['checkout','manage'].includes(claims.purpose)
    ||purpose&&claims.purpose!==purpose||!Number.isSafeInteger(claims.version)||claims.version<1
    ||!Number.isSafeInteger(claims.iat)||!Number.isSafeInteger(claims.exp)||claims.iat>clock+60||claims.exp<=clock
    ||claims.exp<=claims.iat||claims.exp-claims.iat>MAX_AGE)return failure();
  return claims;
}
export function setGuestCookie(res,token,{now=Date.now()}={}){
  const claims=verifyGuestToken(token,{now}),age=Math.max(0,claims.exp-Math.floor(now/1000));
  const cookie=`${GUEST_COOKIE}=${token}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;
  const previous=res.getHeader?.('Set-Cookie');
  res.setHeader('Set-Cookie',previous?[...(Array.isArray(previous)?previous:[previous]),cookie]:cookie);
}
export function clearGuestCookie(res){res.setHeader('Set-Cookie',`${GUEST_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);}
export function readGuestToken(req){
  const raw=req.headers?.cookie;
  if(typeof raw!=='string'||raw.length>8192)return null;
  const matches=raw.split(';').map(x=>x.trim()).filter(x=>x.startsWith(GUEST_COOKIE+'='));
  if(matches.length!==1)return null;
  return matches[0].slice(GUEST_COOKIE.length+1);
}
export function assertGuestOrigin(req,{origin}={}){
  // __Host cookies cannot follow a cross-host Stripe return. Reject an
  // inconsistent trusted return origin before creating an identity or hold.
  if(origin){
    let trusted;try{trusted=new URL(origin);}catch{throw new GuestBookingError('Guest checkout is temporarily unavailable.',503,'guest_origin_unavailable');}
    if(trusted.protocol!=='https:'||trusted.username||trusted.password||trusted.pathname!=='/'||trusted.search||trusted.hash
      ||typeof req.headers?.host!=='string'||trusted.host.toLowerCase()!==req.headers.host.toLowerCase())
      throw new GuestBookingError('Open this booking on the configured MyParkShare website.',403,'guest_origin_invalid');
  }
  if(!['POST','PUT','PATCH','DELETE'].includes(req.method))return;
  const supplied=req.headers?.origin;
  const host=req.headers?.host;
  const expected=origin|| (typeof host==='string'&&!/[\s\\/]/.test(host)?'https://'+host:null);
  if(typeof supplied!=='string'||!expected||supplied!==expected||req.headers?.['sec-fetch-site']==='cross-site')throw new GuestBookingError('Open this booking on MyParkShare before continuing.',403,'guest_origin_invalid');
}
function data(result){if(result?.error)throw new GuestBookingError('Guest booking access is temporarily unavailable.',503,'guest_unavailable');return result?.data;}
export async function resolveBookingRecipient(db,renterId){
  if(!UUID.test(renterId||''))return null;
  return data(await db.rpc('guest_resolve_participant',{p_id:renterId}));
}
function actorFrom(recipient,claims){
  if(!recipient||recipient.kind!=='guest'||recipient.id!==claims.sub||recipient.version!==claims.version||recipient.revokedAt
    ||!Number.isFinite(Date.parse(recipient.expiresAt))||Date.parse(recipient.expiresAt)<=Date.now())throw new GuestBookingError('This guest booking link is invalid or expired.');
  return {id:recipient.id,email:recipient.email,name:recipient.name||'Guest driver',guest:true,isGuest:true,guestPurpose:claims.purpose,
    expiresAt:recipient.expiresAt,version:recipient.version,termsVersion:recipient.termsVersion,termsAcceptedAt:recipient.termsAcceptedAt,bookingId:recipient.bookingId||null,initialHoldId:recipient.initialHoldId||null,
    user_metadata:bookingVehicleMetadata(recipient.vehicle||{}),vehicle:{id:'primary',...(recipient.vehicle||{})}};
}
function fail(res,error){const e=error instanceof GuestBookingError?error:new GuestBookingError('Guest booking access is unavailable.',503,'guest_unavailable');res.status(e.status).json({error:e.message,code:e.code});return null;}
export async function readGuestActor(req,res,{db,required=true,origin}={}){
  const token=readGuestToken(req);
  if(!token){if(required)return fail(res,new GuestBookingError('Open your guest booking link to continue.'));return null;}
  try{assertGuestOrigin(req,{origin});const claims=verifyGuestToken(token);return actorFrom(await resolveBookingRecipient(db,claims.sub),claims);}catch(error){if(!required&&error instanceof GuestBookingError&&error.status===401){clearGuestCookie(res);return null;}return fail(res,error);}
}
export async function requireBookingActor(req,res,{db,authenticateUser,origin}={}){
  if(req.headers?.authorization!==undefined)return authenticateUser(req,res);
  return readGuestActor(req,res,{db,origin});
}
export async function createGuestActor(req,res,{db,details,expiresAt,origin,release}={}){
  if(!guestCheckoutEnabled())throw new GuestBookingError('Guest checkout is not available yet.',503,'guest_disabled');
  assertGuestOrigin(req,{origin});
  details=parseGuestDetails(details,{release});
  const active=configuredLegalRelease(process.env,release);
  const legal=active?validateLegalAcknowledgment({acceptTerms:details.acceptTerms,releaseId:details.releaseId},active):null;
  const now=Date.now(),expiry=expiresAt||new Date(now+MAX_AGE*1000).toISOString();
  const participantId=randomUUID();
  // Trusted platform forwarding is present on Vercel. Without a trustworthy
  // source use one shared unknown bucket, never mint unthrottled identities.
  const forwarded=process.env.VERCEL==='1'?req.headers?.['x-vercel-forwarded-for']:null;
  const ip=typeof forwarded==='string'?forwarded.split(',')[0].trim():req.socket?.remoteAddress||'unknown';
  const digest=value=>createHmac('sha256',key()).update('guest-throttle-v1|'+guestEnvironment()+'|'+value).digest('hex');
  if(legal)await ensureLegalPolicyReady(db,legal);
  const named=isPublishedLegalRelease(legal);
  const result=await db.rpc(named?'guest_create_participant_with_named_legal':legal?'guest_create_participant_with_legal':'guest_create_participant',{p_id:participantId,p_email:details.email,p_vehicle:details.vehicle,
    p_ip_digest:digest('ip:'+ip),p_email_digest:digest('email:'+details.email),p_expires_at:expiry,
    ...(legal?{p_release_id:legal.id,p_bundle_sha256:legal.bundleSha256,p_documents:legal.documents}:{}),...(named?{p_contact_name:details.name}:{})});
  if(result?.error?.code==='P0091')throw new GuestBookingError('Please wait before starting another guest checkout.',429,'guest_checkout_limited');
  const recipient=data(result);
  const acceptance=legal?validateLegalReceipt(recipient?.legalAcceptance,{subjectId:participantId,subjectKind:'guest',role:'driver',context:'guest_checkout',release:legal}):null;
  if(legal&&(recipient.termsVersion!==legal.id||recipient.termsAcceptedAt!==acceptance.acceptedAt))throw new GuestBookingError('Guest legal acceptance could not be confirmed.',503,'guest_unavailable');
  if(named&&recipient.name!==details.name)throw new GuestBookingError('Your booking agreement name could not be confirmed.',503,'guest_unavailable');
  const token=createGuestToken({participantId,purpose:'checkout',expiresAt:recipient.expiresAt,version:recipient.version});
  setGuestCookie(res,token);
  const actor=actorFrom(recipient,verifyGuestToken(token));
  if(acceptance)actor.legalAcceptance=acceptance;
  // Non-enumerable so JSON serialization never accidentally leaks a bearer.
  Object.defineProperty(actor,'accessToken',{value:token,enumerable:false});
  return actor;
}
export function guestManagementUrl(recipient,origin=process.env.APP_URL||'https://www.myparkshare.ca'){
  if(!recipient?.isGuest&&recipient?.kind!=='guest')return null;
  const bookingId=String(recipient.bookingId ?? '');
  if(!/^[1-9]\d*$/.test(bookingId))throw new GuestBookingError('Guest booking links are unavailable.',503,'guest_unavailable');
  const parsed=new URL(origin);
  if(parsed.protocol!=='https:'||parsed.username||parsed.password||parsed.pathname!=='/'||parsed.search||parsed.hash)throw new GuestBookingError('Guest booking links are unavailable.',503,'guest_unavailable');
  const token=createGuestToken({participantId:recipient.id,purpose:'manage',expiresAt:recipient.expiresAt,version:recipient.version});
  // The nonsecret booking reference pins the first read after exchange, even
  // when another browser tab has just replaced the shared guest cookie.
  return parsed.origin+'/guest-booking?guest_booking='+bookingId+'#access='+token;
}
export async function exchangeGuestAccess(req,res,token,{db,origin}={}){
  try{
    assertGuestOrigin(req,{origin});
    const claims=verifyGuestToken(token,{purpose:'manage'});
    const actor=actorFrom(await resolveBookingRecipient(db,claims.sub),claims);
    if(!actor.bookingId)throw new GuestBookingError('This guest reservation is not confirmed yet.',409,'guest_booking_pending');
    setGuestCookie(res,token);return actor;
  }catch(error){return fail(res,error);}
}
