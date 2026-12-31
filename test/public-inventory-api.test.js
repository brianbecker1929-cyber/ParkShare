import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {excludedPublicListingIds,isPublicListingExcluded,PublicInventoryError} from '../api/_public-inventory.js';
import {validId,canReadPreciseLocation} from '../src/lib/privateListingAccess.js';
import {publicDiscoveryListing,PUBLIC_DISCOVERY_COLUMNS} from '../src/lib/publicDiscovery.js';

const response=()=>({code:200,headers:{},status(code){this.code=code;return this;},
  setHeader(key,value){this.headers[key]=value;},json(body){this.body=body;return this;},end(){return this;}});
const method=(req,res,allowed='POST')=>{if(req.method===allowed)return true;res.setHeader('Allow',allowed);res.status(405).end();return false;};
async function compile(name,dependencies) {
  const source=(await readFile(new URL('../api/'+name+'.js',import.meta.url),'utf8'))
    .replace(/^import .*\n/gm,'').replace('export default async function handler','return async function handler');
  return new Function(...Object.keys(dependencies),source)(...Object.values(dependencies));
}

test('inventory helper queries only bounded requested IDs and normalizes PostgREST bigint values',async()=>{
  const requests=[];
  const db={rpc:async(name,args)=>{requests.push({name,args});return{data:[{listing_id:'7'}],error:null};}};
  assert.deepEqual(await excludedPublicListingIds(db,[7,'7',8]),new Set([7]));
  assert.deepEqual(requests,[{name:'excluded_public_listing_ids',args:{p_listing_ids:[7,8]}}]);
  assert.equal(await isPublicListingExcluded(db,7),true);
  assert.deepEqual(await excludedPublicListingIds({rpc:()=>assert.fail('No query for empty page')},[]),new Set());
  for(const ids of [null,{},[0],['01'],[true],[null],['1 OR true'],[Number.MAX_SAFE_INTEGER+1],Array(101).fill(7)]) {
    await assert.rejects(()=>excludedPublicListingIds({rpc:()=>assert.fail('No query for invalid IDs')},ids),PublicInventoryError);
  }
});

test('inventory helper never treats provider errors or malformed/unscoped results as visible',async()=>{
  for(const result of [{error:{code:'PGRST202'}},null,{data:null},{data:{}},{data:[null]},
    {data:[{listing_id:8}]},{data:[{listing_id:'07'}]},{data:[{listing_id:true}]},
    {data:[{listing_id:7},{listing_id:'7'}]}]) {
    await assert.rejects(()=>isPublicListingExcluded({rpc:async()=>result},7),error=>error.status===503&&error.code==='public_inventory_unavailable');
  }
  await assert.rejects(()=>isPublicListingExcluded({rpc:async()=>{throw Error('private');}},7),error=>error.status===503&&!error.message.includes('private'));
});

for(const name of ['listing-photo','listing-photos','listing-bookability','listing-availability','public-reviews']) {
  test(`excluded ${name} responds404 before listing, Storage, review or Stripe reads`,async()=>{
    let lookups=0;
    const db={rpc:async(name,args)=>{assert.equal(name,'excluded_public_listing_ids');assert.deepEqual(args,{p_listing_ids:[7]});lookups++;return{data:[{listing_id:'7'}]};},
      from:()=>assert.fail('Excluded listing content must not be read'),storage:{from:()=>assert.fail('No Storage read')}};
    const handler=await compile(name,{supabaseAdmin:db,jsonMethod:method,isPublicListingExcluded,validId,
      isValidBookingDuration:()=>true,createAccountBookabilityReader:()=>()=>assert.fail('No Stripe account read'),stripe:{},
      sharp:()=>assert.fail('No photograph transform'),console:{error(){},warn(){}}});
    const res=response();await handler({method:'GET',query:{listingId:'7',hours:'1'}},res);
    assert.equal(res.code,404);assert.equal(lookups,1);assert.equal(res.headers['Cache-Control'],'no-store');
    assert.ok(!JSON.stringify(res.body||{}).includes('test'));
  });

  test(`${name} inventory outage remains a503 instead of an invented404 or successful empty result`,async()=>{
    const db={rpc:async()=>({error:{code:'PGRST202'}}),from:()=>assert.fail('No content read on inventory failure')};
    const handler=await compile(name,{supabaseAdmin:db,jsonMethod:method,isPublicListingExcluded,validId,
      isValidBookingDuration:()=>true,createAccountBookabilityReader:()=>()=>assert.fail('No provider read'),stripe:{},console:{error(){},warn(){}}});
    const res=response();await handler({method:'GET',query:{listingId:'7',hours:'1'}},res);
    assert.equal(res.code,503);assert.equal(res.headers['Cache-Control'],'no-store');
  });
}

test('public feed defensively removes excluded rows without inventing a terminal pagination cursor',async()=>{
  const raw=Array.from({length:51},(_,index)=>({id:100-index,price:5,spaces:1}));
  const seen=[];
  const db={rpc:async(name,args)=>name==='public_parking_page'?{data:raw}:
    (assert.deepEqual(args.p_listing_ids,raw.slice(0,50).map(row=>row.id)),{data:[{listing_id:'100'}]}),
    from:table=>({select:fields=>({in:async(key,ids)=>{
      seen.push({table,fields,ids});return{data:ids.map(id=>({id,title:'Genuine parking',address:'Public address',lat:43.6,lng:-79.4}))};
    }})})};
  const handler=await compile('public-parking',{supabaseAdmin:db,jsonMethod:method,excludedPublicListingIds,
    PUBLIC_DISCOVERY_COLUMNS,publicDiscoveryListing,publicListingBookability:async()=>new Map(),console:{error(){}}});
  const res=response();await handler({method:'GET',query:{}},res);
  assert.equal(res.code,200);assert.equal(res.body.listings.length,49);assert.equal(res.body.nextCursor,'51');
  assert.ok(!res.body.listings.some(row=>row.id===100));assert.ok(seen.every(call=>!call.ids.includes(100)));
});

test('hidden listing reviews remain available to their Host and paid participant, but not unrelated accounts',async()=>{
  const host='host',driver='driver';
  for(const actor of [host,driver,'unrelated']) {
    let inventoryReads=0,reviewReads=0;
    const db={rpc:async()=>{inventoryReads++;return{data:[{listing_id:7}]};},from:table=>{
      const q={select(){return q;},eq(){return q;},in(){return q;},not(){return q;},limit(){return q;},
        maybeSingle:async()=>({data:table==='listings'?{id:7,host_id:host}:actor===driver?
          {renter_id:driver,listing_id:7,status:'completed',paid_at:'2026-12-20T00:00Z',stripe_checkout_session_id:'cs_synthetic'}:null}),
        order(){reviewReads++;return{limit:async()=>({data:[{rating:5,created_at:'2026-12-20T00:00Z',text:'Saved review'}]})};}};
      return q;
    }};
    const handler=await compile('listing-reviews',{supabaseAdmin:db,jsonMethod:method,isPublicListingExcluded,validId,canReadPreciseLocation,
      requireUser:async()=>({id:actor}),console:{error(){}}});
    const res=response();await handler({method:'GET',query:{listingId:'7'},headers:{}},res);
    if(actor==='unrelated') {assert.equal(res.code,404);assert.equal(inventoryReads,1);assert.equal(reviewReads,0);}
    else {assert.equal(res.code,200);assert.equal(res.body.reviews[0].text,'Saved review');assert.equal(inventoryReads,0);assert.equal(reviewReads,1);}
    assert.equal(res.headers['Cache-Control'],'private, no-store');
  }
});
