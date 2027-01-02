import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {deploymentAppUrl} from './_deployment-app-url.js';
import {scheduledCancellationText,BOOK_NOW_CANCELLATION_TEXT} from '../src/lib/bookingCancellation.js';
import {savedPricingReceipt,formatParkingCents} from '../src/lib/bookingPricingPresentation.js';

const IDS=['terms','payments','cancellations','liability','privacy'];
const VERSION=/^[a-z0-9][a-z0-9-]{0,79}$/;
const HASH=/^[0-9a-f]{64}$/;
const sha=value=>createHash('sha256').update(value).digest('hex');
const escape=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');

export async function readBookingLegalCopy(db,booking) {
  const result=await db.rpc('read_booking_legal_copy',{p_booking_id:booking.id,p_subject_id:booking.renter_id});
  // Existing deployments and legacy reservations retain their original email
  // path. Activated QA checkouts separately require this migration's readiness.
  if(['PGRST202','42883'].includes(result.error?.code))return null;
  if(result.error)throw Error('Unable to read the booking agreement copy');
  const copy=result.data;
  if(copy===null)return null;
  if(!copy||copy.bookingId!==booking.id||copy.subjectId!==booking.renter_id
    ||copy.snapshot?.booking?.id!==booking.id||copy.snapshot?.booking?.renter_id!==booking.renter_id
    ||!VERSION.test(copy.releaseId||'')||!HASH.test(copy.bundleSha256||'')
    ||!Number.isFinite(Date.parse(copy.acceptedAt)))throw Error('Booking agreement copy does not match the reservation');
  return copy;
}

// The archive generator emits a deliberately small HTML vocabulary. Read only
// the article so navigation/review banners are not mistaken for contract text.
export function archivedPolicyText(html) {
  const article=html.match(/<article>([\s\S]*?)<\/article>/)?.[1];
  if(!article||/<(?:script|iframe|object)\b/i.test(article))throw Error('The archived policy text is unavailable');
  return article.replace(/<li>/g,'\n- ').replace(/<\/li>/g,'\n')
    .replace(/<\/(?:h[1-6]|p|ul|section)>/g,'\n\n').replace(/<\/tr>/g,'\n')
    .replace(/<\/(?:td|th)>\s*<(?:td|th)(?:\s[^>]*)?>/g,' | ')
    .replace(/<[^>]*>/g,'').replace(/&quot;/g,'"').replace(/&gt;/g,'>').replace(/&lt;/g,'<').replace(/&amp;/g,'&')
    .replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').trim();
}

export async function bookingAgreementAttachment(copy,{origin=deploymentAppUrl(process.env)||'https://www.myparkshare.ca',root=process.cwd()}={}) {
  if(!VERSION.test(copy.releaseId||'')||!HASH.test(copy.bundleSha256||''))throw Error('The booking agreement archive is invalid');
  const base=new URL(origin);
  if(base.protocol!=='https:'||base.username||base.password||base.pathname!=='/'||base.search||base.hash)throw Error('The booking agreement origin is invalid');
  const folder=path.join(root,'public','legal','versions',copy.releaseId);
  const manifest=JSON.parse(await readFile(path.join(folder,'manifest.json'),'utf8'));
  const documentsIn=Array.isArray(copy.documents)?copy.documents.map(x=>({id:x.id,url:x.url,sha256:x.sha256})):[];
  if(manifest.id!==copy.releaseId||manifest.bundleSha256!==copy.bundleSha256
    ||JSON.stringify(manifest.documents)!==JSON.stringify(documentsIn)
    ||sha(JSON.stringify(documentsIn))!==copy.bundleSha256
    ||JSON.stringify(documentsIn.map(x=>x.id))!==JSON.stringify(IDS))throw Error('The booking agreement archive does not match the accepted release');
  const documents=await Promise.all(documentsIn.map(async document=>{
    const expected=`/legal/versions/${copy.releaseId}/${document.id}.html`;
    if(document.url!==expected||!HASH.test(document.sha256||''))throw Error('The booking agreement document is invalid');
    const bytes=await readFile(path.join(folder,document.id+'.html'));
    if(sha(bytes)!==document.sha256)throw Error('The accepted booking agreement document has changed');
    return {id:document.id,url:base.origin+expected,text:archivedPolicyText(bytes.toString('utf8'))};
  }));
  const s=copy.snapshot,b=s.booking;
  const money=value=>`${Number(value).toFixed(2)} CAD`;
  const cancellation=b.booking_date&&b.scheduled_starts_at?scheduledCancellationText(b.cancellation_policy_version):BOOK_NOW_CANCELLATION_TEXT;
  const pricing=savedPricingReceipt(b.accepted_pricing_quote,Math.round(Number(b.total)*100));
  const summary=[
    'MyParkShare — retained booking agreement',`Booking: PK-${b.id}`,`Policy version: ${copy.releaseId}`,
    `Policy acceptance recorded: ${copy.acceptedAt}`,`Booking confirmed: ${b.created_at||b.paid_at}`,
    `Driver: ${s.driver.name}`,`Driver email: ${s.driver.email||'Not supplied'}`,
    `Parking Host: ${s.host.name}`,`Parking listing: ${s.listing.title}`,`Parking address: ${s.listing.address}`,
    `Parking/access instructions: ${s.listing.instructions||'Refer to the accepted listing instructions.'}`,
    `Reserved space: ${b.spot_label||'Not specified'}`,`Arrival: ${s.startsAt}`,`Departure: ${s.endsAt}`,
    `Property time zone: ${b.property_time_zone||'Not supplied'}`,
    `Vehicle: ${[b.vehicle_make,b.vehicle_model,b.vehicle_colour,b.license_plate].filter(Boolean).join(' · ')}`,
    `Parking subtotal: ${money(b.subtotal)}`,`Service fee: ${money(b.service_fee)}`,`Total charged: ${money(b.total)}`,
    ...(pricing?pricing.rows.map(x=>`Accepted price item — ${x.label}: ${formatParkingCents(x.amountCents)}`):[]),
    `Accepted cancellation terms: ${cancellation}`,
    `Platform supplier: ${s.supplier.name} (${s.supplier.service})`,
    `Platform contact: ${s.supplier.email} · ${s.supplier.phone} · ${s.supplier.city}`,
    ...(s.supplier.address ? [`Platform business address: ${s.supplier.address}`] : []),
    '', 'Keep this copy with subsequent booking changes and payment/refund receipts. The original booking details above are preserved; later changes do not replace the policy version.',
  ];
  const text=summary.join('\n')+'\n\n'+documents.map(x=>x.text+'\n\nArchived copy: '+x.url).join('\n\n--------------------\n\n')+'\n';
  return {attachment:{filename:`MyParkShare_PK-${b.id}_Agreement_${copy.releaseId}.txt`,content:Buffer.from(text,'utf8').toString('base64')},
    html:`<div style="margin:12px 0;font-size:12px;line-height:18px"><strong>Your accepted booking agreement</strong><p style="margin:4px 0">Version ${escape(copy.releaseId)}. A complete copy with your original booking details is attached. Keep it for future reference.</p>${documents.map(x=>`<a href="${escape(x.url)}">${escape(({terms:'Terms',payments:'Payments',cancellations:'Cancellations and refunds',liability:'Safety and liability',privacy:'Privacy'})[x.id])}</a>`).join(' · ')}</div>`};
}
