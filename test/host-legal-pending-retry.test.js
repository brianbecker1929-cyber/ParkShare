import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import React from 'react';
import {transform} from 'esbuild';
import {listingRateOptions,listingPricingWrite,tariffFromOptions} from '../src/lib/listingPricing.js';
import {validatePreviewRates} from '../src/lib/parkingPricingPreview.js';
import {hasListingCoordinates,changeListingAddress} from '../src/lib/listingLocation.js';
import {validateCanadianPostalCode} from '../src/lib/canadianPostalCode.js';
import {AVAILABILITY_DAYS,createAvailabilityPreset,normalizeAvailability,formatAvailabilitySummary,hasAnyAvailability} from '../src/lib/listingAvailability.js';
import {validateHostAvailabilityExceptions} from '../src/lib/availabilityExceptionDates.js';
import {validateHourlyRate,NEW_LISTING_MAX_HOURLY_RATE_CAD} from '../src/lib/listingPrice.js';
import {createListingPublication} from '../src/lib/listingPublicationAttempt.js';
import {submitHostApplication} from '../src/lib/hostApplication.js';

const HOST='00000000-0000-4000-8000-00000000d101',APP='00000000-0000-4000-8000-00000000d102',REQUEST='00000000-0000-4000-8000-00000000d103';
const key=`parkshare:host-application:${HOST}`;
const payload={applicationId:APP,requestId:REQUEST,address:'123 Synthetic Street, Toronto ON M5V 2T6',price:12.5,
 pricing_tariff:{currency:'CAD',rates:{hourly:1250,daily:5000}},spots:[{forRent:true}],photos:['https://synthetic.invalid/retained-photo.webp']};
const app=readFileSync(new URL('../src/App.jsx',import.meta.url),'utf8');
const start=app.indexOf('function ListDrivewayView('),source=app.slice(start,app.indexOf('// ─── My Bookings',start));
const stateNames=[...source.matchAll(/const \[(\w+),[^\]]+\] = useState\(/g)].map(match=>match[1]);
const built=await transform(source,{loader:'jsx',define:{'import.meta.env.VITE_GOOGLE_MAPS_API_KEY':'MAP_KEY'}});
const legalSource=readFileSync(new URL('../src/lib/legalPolicy.js',import.meta.url),'utf8').replace(/\bexport\s+/g,'');
const legalFixture=enabled=>new Function('__PARKSHARE_LEGAL_QA__','__PARKSHARE_LEGAL_ACCEPTANCE_QA__',legalSource+';return {LEGAL_POLICY_PREVIEW,LEGAL_ACCEPTANCE_QA,LEGAL_DRAFT_VERSION,legalAgreementPath,legalAcceptancePayload};')(enabled,enabled);
function nodes(node,predicate){if(!React.isValidElement(node))return [];return [...(predicate(node)?[node]:[]),...React.Children.toArray(node.props.children).flatMap(child=>nodes(child,predicate))];}
function text(node){return typeof node==='string'||typeof node==='number'?String(node):React.isValidElement(node)?React.Children.toArray(node.props.children).map(text).join(''):'';}

function harness({enabled=true,serverStatus='draft',savedPayload=payload}={}){
 const savedReceipt=JSON.stringify({hostId:HOST,payload:savedPayload,paths:[HOST+'/retained-photo.webp']});
 const records=new Map([[key,savedReceipt]]);
 const storage={getItem:name=>records.get(name)||null,setItem:(name,value)=>records.set(name,value),removeItem:name=>records.delete(name)};
 const state=[],refs=[],memos=[],requests=[];let stateCursor=0,refCursor=0,memoCursor=0,journalCount=0;
 const legal=legalFixture(enabled);
 const client={auth:{getSession:async()=>({data:{session:{access_token:'synthetic',user:{id:HOST}}}})}};
 const fetcher=async(url,options)=>{
  assert.equal(url,'/api/host-applications');const sent=JSON.parse(options.body);requests.push(sent);
  assert.equal(records.get(key),savedReceipt,'Fresh consent changes only the outgoing copy, never the retained request');
  if(serverStatus==='draft'&&enabled&&!(sent.legalAcceptance?.acceptTerms===true&&sent.legalAcceptance.releaseId===legal.LEGAL_DRAFT_VERSION))return Response.json({error:'Review and accept the current Host policies before continuing.'},{status:400});
  return Response.json({application:{id:APP,status:'submitted'}});
 };
 const deps={...legal,listingRateOptions,listingPricingWrite,tariffFromOptions,validatePreviewRates,React,MAP_KEY:'',C:{},supabase:client,
  submitHostApplication,LegalAgreement:'legal-agreement',LegalAgreementText:'legal-agreement-text',
  createListingPublication:options=>{journalCount++;return createListingPublication({...options,storage,fetcher,
   upload:()=>assert.fail('A pending receipt must never upload its photos again'),remove:()=>assert.fail('A legal review refusal cannot delete retained photos')});},
  hasListingCoordinates,changeListingAddress,validateCanadianPostalCode,AVAILABILITY_DAYS,createAvailabilityPreset,normalizeAvailability,
  formatAvailabilitySummary,hasAnyAvailability,validateHostAvailabilityExceptions,validateHourlyRate,NEW_LISTING_MAX_HOURLY_RATE_CAD,
  MAX_LISTING_PHOTOS:6,Btn:'button',useEffect:()=>{},useCallback:fn=>fn,
  useMemo:(fn,dependencies)=>{const index=memoCursor++,previous=memos[index];if(previous&&dependencies.length===previous.dependencies.length&&dependencies.every((value,i)=>Object.is(value,previous.dependencies[i])))return previous.value;const value=fn();memos[index]={dependencies,value};return value;},
  useState:initial=>{const index=stateCursor++;if(!(index in state))state[index]=typeof initial==='function'?initial():initial;return [state[index],value=>{state[index]=typeof value==='function'?value(state[index]):value;}];},
  useRef:initial=>{const index=refCursor++;return refs[index]??={current:initial};}};
 const View=new Function(...Object.keys(deps),built.code+';return ListDrivewayView;')(...Object.values(deps));
 const render=()=>{stateCursor=0;refCursor=0;memoCursor=0;return View({user:{id:HOST,role:'host'}});};
 const button=()=>{const found=nodes(render(),node=>node.type==='button'&&text(node)==='Check application')[0];assert.ok(found);return found;};
 render();
 return {render,button,records,requests,get journalCount(){return journalCount;},get submitted(){return state[stateNames.indexOf('submitted')];},
  accept(){const agreement=nodes(render(),node=>node.type==='legal-agreement')[0];assert.ok(agreement);agreement.props.onChange(true);},
  get receipt(){return records.get(key);}};
}

test('a pending legacy Host draft can accept new policies and retry the saved request without replacing its journal or photos',async()=>{
 const h=harness(),original=h.receipt;
 assert.equal(h.button().props.disabled,false,'checking an unknown prior result does not require new consent');
 await h.button().props.onClick();assert.equal(h.submitted,false);assert.equal(h.receipt,original);
 assert.match(text(h.render()),/accept the current Host policies/);
 h.accept();assert.equal(h.journalCount,1,'changing consent must not recreate the pending journal');
 await h.button().props.onClick();assert.equal(h.submitted,true);assert.equal(h.receipt,undefined);
 assert.equal(h.requests.length,2);assert.equal(h.requests[0].legalAcceptance,undefined);
 assert.deepEqual(h.requests[1].legalAcceptance,{acceptTerms:true,releaseId:'2027-01-01-draft'});
 const {legalAcceptance,...second}=h.requests[1];assert.deepEqual(second,h.requests[0]);
 assert.equal(second.requestId,REQUEST);assert.equal(second.price,payload.price);assert.deepEqual(second.pricing_tariff,payload.pricing_tariff);assert.deepEqual(second.photos,payload.photos);
});

test('an already-submitted pending Host request replays without requiring or inventing new consent',async()=>{
 const h=harness({serverStatus:'submitted'});await h.button().props.onClick();assert.equal(h.submitted,true);
 assert.equal(h.requests.length,1);assert.equal(h.requests[0].legalAcceptance,undefined);assert.equal(h.requests[0].requestId,REQUEST);
});

test('QA disabled retains the original pending submission and has no new agreement control',async()=>{
 const h=harness({enabled:false});assert.equal(nodes(h.render(),node=>node.type==='legal-agreement').length,0);
 await h.button().props.onClick();assert.equal(h.submitted,true);assert.deepEqual(h.requests,[{...payload,action:'submit'}]);
});

test('a saved versioned Host receipt remains usable after reload without rewriting its prior acknowledgement',async()=>{
 const savedPayload={...payload,legalAcceptance:{acceptTerms:true,releaseId:'2027-01-01-draft'}},h=harness({savedPayload});
 await h.button().props.onClick();assert.equal(h.submitted,true);assert.deepEqual(h.requests,[{...savedPayload,action:'submit'}]);
});
