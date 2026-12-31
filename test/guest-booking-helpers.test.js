import test,{after,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {createGuestToken,verifyGuestToken,guestCheckoutEnabled,parseGuestDetails,createGuestActor,readGuestActor,requireBookingActor,
  exchangeGuestAccess,guestManagementUrl,setGuestCookie,readGuestToken,assertGuestOrigin,GUEST_COOKIE,GuestBookingError} from '../api/_guest-booking.js';

const ID='00000000-0000-4000-8000-00000000f101',OTHER='00000000-0000-4000-8000-00000000f102';
const saved={...process.env};
const vehicle={vehicleType:'sedan',vehicleMake:'Toyota',vehicleModel:'Corolla',vehicleColour:'White',licensePlate:'ABCD 123'};
const guest=()=>({id:ID,kind:'guest',isGuest:true,email:'driver@example.invalid',name:'Guest driver',vehicle,expiresAt:new Date(Date.now()+86400000).toISOString(),version:1,bookingId:null,initialHoldId:null});
const res=()=>({headers:{},statusCode:200,body:null,setHeader(k,v){this.headers[k]=v;},getHeader(k){return this.headers[k];},status(n){this.statusCode=n;return this;},json(v){this.body=v;return this;}});
const request=(changes={})=>({method:'GET',headers:{host:'www.myparkshare.ca'},...changes});
const token=(changes={})=>createGuestToken({participantId:ID,purpose:'manage',expiresAt:new Date(Date.now()+86400000).toISOString(),...changes});
const db=recipient=>({rpc:async(name,args)=>({data:typeof recipient==='function'?recipient(name,args):recipient,error:null})});
beforeEach(()=>{process.env.GUEST_BOOKING_SECRET='isolated-guest-test-signing-key-32-bytes';process.env.GUEST_CHECKOUT_ENABLED='true';process.env.SUPABASE_URL='https://isolated.example.invalid';process.env.VERCEL_PROJECT_ID='guest-isolated';process.env.VERCEL_ENV='preview';delete process.env.VERCEL;});
after(()=>{for(const k of Object.keys(process.env))if(!(k in saved))delete process.env[k];Object.assign(process.env,saved);});

test('guest creation is disabled by default and with an absent/short signing secret',()=>{
 assert.equal(guestCheckoutEnabled(),true);delete process.env.GUEST_CHECKOUT_ENABLED;assert.equal(guestCheckoutEnabled(),false);
 process.env.GUEST_CHECKOUT_ENABLED='true';process.env.GUEST_BOOKING_SECRET='short';assert.equal(guestCheckoutEnabled(),false);
 assert.throws(()=>token(),e=>e.status===503);
});
test('server guest validation requires affirmative terms, email, complete genuine vehicle fields',()=>{
 const valid=parseGuestDetails({email:' Driver@Example.invalid ',vehicle,acceptTerms:true});assert.equal(valid.email,'driver@example.invalid');assert.equal(valid.vehicle.licensePlate,'ABCD 123');
 for(const bad of [null,[],{},{email:'a\x01@example.invalid',vehicle,acceptTerms:true}, {email:'x',vehicle,acceptTerms:true},{email:'x@y.ca',vehicle:{},acceptTerms:true},{email:'x@y.ca',vehicle,acceptTerms:'true'}])assert.throws(()=>parseGuestDetails(bad),e=>e instanceof GuestBookingError&&e.status===400);
 assert.equal(parseGuestDetails({email:'x@y.ca',vehicle:{...vehicle,vehicleType:'guest'},acceptTerms:true}).vehicle.vehicleType,'');
});
test('signed tokens are purpose- and environment-bound, expire and reject tampering',()=>{
 const now=Date.now(),signed=token();assert.equal(verifyGuestToken(signed).sub,ID);assert.throws(()=>verifyGuestToken(signed,{purpose:'checkout'}));
 assert.throws(()=>verifyGuestToken(signed,{now:now+2*86400000}));
 const parts=signed.split('.');const fake=Buffer.from(JSON.stringify({...verifyGuestToken(signed),sub:OTHER})).toString('base64url')+'.'+parts[1];assert.throws(()=>verifyGuestToken(fake));
 assert.throws(()=>verifyGuestToken(signed,{env:{...process.env,SUPABASE_URL:'https://different.example.invalid'}}));
 for(const malformed of ['',null,'x.y','a.'.repeat(3000),'a.b.c'])assert.throws(()=>verifyGuestToken(malformed));
 assert.throws(()=>token({expiresAt:new Date(now+431*86400000)}));
});
test('guest cookies are host-only Secure HttpOnly SameSite=Lax; duplicate cookies are refused',()=>{
 const response=res(),signed=token();setGuestCookie(response,signed);assert.match(response.headers['Set-Cookie'],/^__Host-parkshare_guest=/);assert.match(response.headers['Set-Cookie'],/; Path=\/; Max-Age=\d+; HttpOnly; Secure; SameSite=Lax$/);assert.doesNotMatch(response.headers['Set-Cookie'],/Domain=/);
 assert.equal(readGuestToken(request({headers:{cookie:`${GUEST_COOKIE}=${signed}`}})),signed);
 assert.equal(readGuestToken(request({headers:{cookie:`${GUEST_COOKIE}=${signed}; ${GUEST_COOKIE}=${signed}`}})),null);
});
test('mutating guest requests require exact same-origin and reject cross-site fetches',()=>{
 assertGuestOrigin(request({method:'POST',headers:{host:'www.myparkshare.ca',origin:'https://www.myparkshare.ca'}}));
 for(const headers of [{host:'www.myparkshare.ca'}, {host:'www.myparkshare.ca',origin:'https://other.example.invalid'}, {host:'www.myparkshare.ca',origin:'https://www.myparkshare.ca','sec-fetch-site':'cross-site'}])assert.throws(()=>assertGuestOrigin(request({method:'POST',headers})),e=>e.status===403);
});
test('bearer authentication takes precedence and never falls back to a valid guest cookie',async()=>{
 const response=res();let calls=0;
 const result=await requireBookingActor(request({headers:{authorization:'Bearer invalid',cookie:`${GUEST_COOKIE}=${token()}`}}),response,{db:db(guest()),authenticateUser:async()=>{calls++;return null;}});
 assert.equal(result,null);assert.equal(calls,1);
});
test('guest read access survives new-checkout disable, while revoked/wrong actor/version is denied',async()=>{
 process.env.GUEST_CHECKOUT_ENABLED='false';const signed=token(),req=request({headers:{cookie:`${GUEST_COOKIE}=${signed}`}});
 const actor=await readGuestActor(req,res(),{db:db(guest())});assert.equal(actor.id,ID);assert.equal(actor.user_metadata.vehicle_make,'Toyota');
 for(const changed of [{id:OTHER},{kind:'registered'},{revokedAt:new Date().toISOString()},{version:2},{expiresAt:'invalid'}]){
  const response=res();assert.equal(await readGuestActor(req,response,{db:db({...guest(),...changed})}),null);assert.equal(response.statusCode,401);
 }
});
test('optional expired-cookie inspection clears it, but database failures remain visible',async()=>{
 const response=res();assert.equal(await readGuestActor(request({headers:{cookie:`${GUEST_COOKIE}=bad`}}),response,{db:db(guest()),required:false}),null);assert.equal(response.body,null);assert.match(response.headers['Set-Cookie'],/Max-Age=0/);
 const failed=res();await readGuestActor(request({headers:{cookie:`${GUEST_COOKIE}=${token()}`}}),failed,{db:{rpc:async()=>({error:{code:'unavailable'}})},required:false});assert.equal(failed.statusCode,503);
});
test('creation normalizes details, uses server identity and digests IP/email without trusting forwarded header',async()=>{
 let recorded;const response=res();const actor=await createGuestActor(request({method:'POST',headers:{host:'www.myparkshare.ca',origin:'https://www.myparkshare.ca','x-forwarded-for':'attacker-controlled'},socket:{remoteAddress:'192.0.2.4'}}),response,{details:{email:'Driver@Example.invalid',vehicle,acceptTerms:true},db:db((name,args)=>{recorded={name,args};return {...guest(),id:args.p_id,expiresAt:args.p_expires_at};})});
 assert.equal(recorded.name,'guest_create_participant');assert.equal(recorded.args.p_email,'driver@example.invalid');assert.match(recorded.args.p_ip_digest,/^[a-f0-9]{64}$/);assert.notEqual(actor.id,ID);assert.equal(actor.isGuest,true);assert.equal(JSON.stringify(actor).includes('accessToken'),false);
 assert.equal(response.headers['Set-Cookie'].includes('HttpOnly'),true);
 const second=res();let ip2;await createGuestActor(request({method:'POST',headers:{host:'www.myparkshare.ca',origin:'https://www.myparkshare.ca','x-forwarded-for':'different-spoof'},socket:{remoteAddress:'192.0.2.4'}}),second,{details:{email:'driver@example.invalid',vehicle,acceptTerms:true},db:db((name,args)=>{ip2=args.p_ip_digest;return {...guest(),id:args.p_id,expiresAt:args.p_expires_at};})});assert.equal(ip2,recorded.args.p_ip_digest);
});
test('management URLs keep bearer out of query, exchange requires manage purpose and bound reservation',async()=>{
 const recipient={...guest(),bookingId:1},url=new URL(guestManagementUrl(recipient,'https://qa.example.invalid'));
 assert.equal(url.pathname,'/guest-booking');assert.equal(url.search,'?guest_booking=1');assert.equal(url.searchParams.has('access'),false);assert.match(url.hash,/^#access=/);
 const req=request({method:'POST',headers:{host:'qa.example.invalid',origin:'https://qa.example.invalid'}}),response=res();assert.equal((await exchangeGuestAccess(req,response,url.hash.slice(8),{db:db(recipient)})).bookingId,1);
 const missing=res();assert.equal(await exchangeGuestAccess(req,missing,url.hash.slice(8),{db:db(guest())}),null);assert.equal(missing.statusCode,409);
 const wrong=res();await exchangeGuestAccess(req,wrong,token({purpose:'checkout'}),{db:db(recipient)});assert.equal(wrong.statusCode,401);
 assert.throws(()=>guestManagementUrl(recipient,'http://qa.example.invalid'));assert.equal(guestManagementUrl({isGuest:false}),null);
 for(const bookingId of [null,0,-1,'1&access=leak','not-owned'])assert.throws(()=>guestManagementUrl({...recipient,bookingId},'https://qa.example.invalid'),e=>e.status===503);
});

test('guest identity and exchange refuse a cross-host trusted return before any database access',async()=>{
 const req=request({method:'POST',headers:{host:'immutable.example.invalid',origin:'https://immutable.example.invalid'}}),response=res();let calls=0;
 const database={rpc:async()=>{calls++;return {data:guest()};}};
 await assert.rejects(()=>createGuestActor(req,response,{db:database,origin:'https://canonical.example.invalid',details:{email:'driver@example.invalid',vehicle,acceptTerms:true}}),e=>e.status===403);
 assert.equal(calls,0);assert.equal(response.headers['Set-Cookie'],undefined);
 const exchanged=res();assert.equal(await exchangeGuestAccess(req,exchanged,token(),{db:database,origin:'https://canonical.example.invalid'}),null);assert.equal(exchanged.statusCode,403);assert.equal(calls,0);
 const read=res();assert.equal(await readGuestActor(request({headers:{host:'immutable.example.invalid',cookie:`${GUEST_COOKIE}=${token()}`}}),read,{db:database,origin:'https://canonical.example.invalid'}),null);assert.equal(read.statusCode,403);assert.equal(calls,0);
});
