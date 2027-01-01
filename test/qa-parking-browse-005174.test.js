import {searchParkingQuote,compareSearchParkingTotals} from '../src/lib/parkingSearchPricing.js';
import {listingRateSummary} from '../src/lib/listingPricing.js';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {before,test} from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {transform} from 'esbuild';
import * as search from '../src/lib/parkingSearch.js';
import {buildWalkingLabel,estimateWalkingMinutes} from '../src/lib/walkingTime.js';
let factory;
before(async()=>{
  const source=await readFile(process.env.PARKING_BROWSE_SOURCE || new URL('../src/App.jsx',import.meta.url),'utf8');
  const code=source.slice(source.indexOf('function BrowseView('),source.indexOf('// ─── Host Dashboard',source.indexOf('function BrowseView(')))
    .replaceAll('import.meta.env.VITE_GOOGLE_MAPS_API_KEY','"synthetic"');
  const compiled=await transform(code,{loader:'jsx',jsx:'transform'});
  factory=new Function('deps',`const {${[
    'searchParkingQuote','compareSearchParkingTotals','listingRateSummary','ParkingSearchDates','React','useMemo','useState','useRef','useEffect','useLayoutEffect','useJsApiLoader','GOOGLE_MAPS_LIBRARIES','useAllListings',
    'computeWalkingRoutes','buildWalkingLabel','estimateWalkingMinutes',...Object.keys(search),
    'milesBetween','C','ListingsMap','ListingThumb','PriceTag','WalkingTimeLabel','ListingDetail','HostDemoPreview','Btn','normalizeEventRow',
    'supabase','window','google','navigator','setTimeout','clearTimeout',
  ].join(',')}}=deps;${compiled.code};return {BrowseView,ParkingSearchEmptyState:typeof ParkingSearchEmptyState === "function" ? ParkingSearchEmptyState : null};`);
});
const toronto={lat:43.8,lng:-79.5};
const near={id:'db-1',...toronto,title:'Private parking available',address:'Approximate location',locationPrecision:'approximate',price:10,timeZone:'America/Toronto'};
const far={...near,id:'db-2',lat:45.4,lng:-75.7};
const treeNodes=root=>{
  const result=[];
  function visit(node){if(!node||typeof node!=='object')return;if(Array.isArray(node)){node.forEach(visit);return;}
    result.push(node);visit(node.props?.children);}
  visit(root);return result;
};
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
function harness({listings=[near,far],props={},route=async()=>({}),place=null,autocomplete=null,loaded=true,listingError=null,listingLoading=false,hasMore=false,location,browserAvailable=true}={}){
  const state=[],refs=[],effects=[],layouts=[],timers=new Map();let si=0,ri=0,ei=0,li=0,id=0,dirty=false,root,mapProps,positionSuccess,positionError;
  let refreshCount=0,loadMoreCount=0;
  const routesCalled=[];
  const Stub=({children})=>React.createElement('span',null,children);
  const Maps=props=>{mapProps=props;return React.createElement('div',{'data-testid':'map','data-ids':props.listings.map(l=>l.id).join(',')});};
  const HostPreview=()=>React.createElement('section',{'data-testid':'host-demo-preview'},'Demo — unavailable to book');
  const google={maps:{importLibrary:async()=>({AutocompleteSessionToken:class {},AutocompleteSuggestion:{fetchAutocompleteSuggestions:autocomplete || (async()=>({suggestions:place?[{placePrediction:place}]:[]}))}})}};
  const deps={React,searchParkingQuote,compareSearchParkingTotals,listingRateSummary,ParkingSearchDates:()=>null,useMemo:fn=>fn(),...search,buildWalkingLabel,estimateWalkingMinutes,
    useState(initial){const index=si++;if(!(index in state))state[index]=typeof initial==='function'?initial():initial;return [state[index],value=>{state[index]=typeof value==='function'?value(state[index]):value;dirty=true;}];},
    useRef(initial){const index=ri++;if(!(index in refs))refs[index]={current:initial};return refs[index];},
    useEffect(fn,dependencies){const index=ei++;const old=effects[index];if(!old||dependencies.some((d,i)=>!Object.is(d,old.dependencies[i])))effects[index]={fn,dependencies,pending:true,cleanup:old?.cleanup};},
    useLayoutEffect(fn,dependencies){const index=li++;const old=layouts[index];if(!old||dependencies.some((d,i)=>!Object.is(d,old.dependencies[i])))layouts[index]={fn,dependencies,pending:true};},
    useJsApiLoader:()=>({isLoaded:loaded}),GOOGLE_MAPS_LIBRARIES:[],
    useAllListings:()=>({listings,loading:listingLoading,error:listingError,hasMore,refresh:()=>refreshCount++,loadMore:()=>loadMoreCount++}),
    computeWalkingRoutes:async(items,destination)=>{routesCalled.push({items,destination});return route(items,destination);},
    milesBetween:(lat,lng,otherLat,otherLng)=>search.parkingDistanceKm({lat,lng},{lat:otherLat,lng:otherLng})/1.60934,
    C:{white:'#fff',navy:'#000',concrete:'#ddd',muted:'#777',warmWhite:'#fafafa',red:'#f00'},
    ListingsMap:Maps,HostDemoPreview:HostPreview,ListingThumb:Stub,PriceTag:Stub,WalkingTimeLabel:({label})=>React.createElement('span',null,label),ListingDetail:Stub,Btn:Stub,
    normalizeEventRow:x=>x,
    supabase:{from:()=>({select:()=>({eq:async()=>({data:[]})})})},
    window:browserAvailable?{location,google,getComputedStyle:column=>({overflowY:column.overflowY||'auto'})}:undefined,google,navigator:{geolocation:{getCurrentPosition:(ok,fail)=>{positionSuccess=ok;positionError=fail;}}},
    setTimeout:fn=>{timers.set(++id,fn);return id;},clearTimeout:key=>timers.delete(key),
  };
  const {BrowseView,ParkingSearchEmptyState}=factory(deps);
  function render(){si=ri=ei=li=0;dirty=false;root=BrowseView(props);return root;}
  function settle(){for(let pass=0;pass<20;pass++){render();for(const effect of layouts){if(effect.pending){effect.pending=false;effect.fn();}}for(const effect of effects){if(effect.pending){effect.cleanup?.();effect.pending=false;effect.cleanup=effect.fn();}}if(!dirty)return;}throw Error('Unstable component effects');}
  settle();
  return {
    render:()=>{settle();return root;},
    nodes:()=>treeNodes(root),
    html:()=>{settle();mapProps=null;return renderToStaticMarkup(root);},
    map:()=>{settle();renderToStaticMarkup(root);return mapProps;},
    demo:()=>{settle();return treeNodes(root).find(node=>node.type===HostPreview)?.props;},
    input(value){treeNodes(root).find(n=>n.type==='input').props.onChange({target:{value}});settle();},
    async suggest(){for(const [key,fn] of [...timers]){timers.delete(key);await fn();}settle();},
    pick(){const node=treeNodes(root).find(n=>n.props?.onClick&&treeNodes(n).some(c=>c.props?.children==='📍')&&n.type==='div');assert.ok(node,'suggestion exists');const promise=node.props.onClick();settle();return promise;},
    chooseView(view){treeNodes(root).find(n=>n.type==='button'&&n.props['aria-label']===view).props.onClick();settle();},
    locate(){treeNodes(root).find(n=>n.props?.className==='ps-browse-location-button').props.onClick();settle();},
    position(point){positionSuccess({coords:{latitude:point.lat,longitude:point.lng}});settle();},
    denied(){positionError();settle();},
    clear(){treeNodes(root).find(n=>n.type===ParkingSearchEmptyState).props.onClear();settle();},
    async flush(){settle();await new Promise(resolve=>setImmediate(resolve));settle();},
    dates(period){treeNodes(root).find(n=>n.type===deps.ParkingSearchDates).props.onChange(period);settle();},
    inventory(next){
      if('listings' in next)listings=next.listings;
      if('loading' in next)listingLoading=next.loading;
      if('error' in next)listingError=next.error;
      if('hasMore' in next)hasMore=next.hasMore;
      settle();
    },
    refreshCount:()=>refreshCount,loadMoreCount:()=>loadMoreCount,
    routesCalled,
  };
}
for(const view of ['Split map and list view','List view','Map view']){
  test(`selected remote destination displays no nearby parking in ${view}`,()=>{
    const h=harness({props:{initialLocation:{lat:49,lng:-123},initialQuery:'Vancouver'}});h.chooseView(view);
    const html=h.html();assert.match(html,/No parking nearby/);assert.match(html,/within 5 km/);
    assert.doesNotMatch(html,/ps-browse-listing-card/);if(view!=='List view')assert.equal(h.map().listings.length,0);
  });
  test(`unmatched My location search has a visible empty state in ${view}`,()=>{
    const h=harness();h.locate();h.position(toronto);h.input('zz-no-match');h.chooseView(view);
    assert.match(h.html(),/No parking matches your search/);assert.match(h.html(),/within 5 km of your location/);
  });
}
test('destination limits list/map to nearby rows and marks coarse walking estimates',()=>{
  const h=harness({props:{initialLocation:toronto,initialQuery:'Mall'}});
  assert.deepEqual(h.map().listings.map(l=>l.id),['db-1']);
  assert.match(h.html(),/approximate area/);assert.equal(h.routesCalled.length,0);
});
test('clearing an empty search restores browse and removes map anchor',()=>{
  const h=harness({props:{initialLocation:{lat:49,lng:-123}}});h.clear();
  assert.equal(h.map().listings.length,2);assert.equal(h.map().userLoc,null);assert.doesNotMatch(h.html(),/No parking nearby/);
});
test('typing after selecting a destination clears that destination instead of retaining its radius',()=>{
  const h=harness({props:{initialLocation:{lat:49,lng:-123}}});h.input('Private');
  assert.equal(h.map().listings.length,2);assert.equal(h.map().userLoc,null);
});
test('My location after a selected destination requests device position',()=>{
  const h=harness({props:{initialLocation:{lat:49,lng:-123}}});h.locate();h.position(toronto);
  assert.equal(h.map().userLoc.lat,toronto.lat);assert.equal(h.map().listings.length,1);
  assert.match(h.html(),/km from your location/);
});
test('delayed geolocation cannot replace a newer text search',()=>{
  const h=harness();h.locate();h.input('zz-no-match');h.position(toronto);
  assert.equal(h.map().userLoc,null);assert.match(h.html(),/No parking matches your search/);
});
test('geolocation denial displays actionable error without fabricated location',()=>{
  const h=harness();h.locate();h.denied();assert.match(h.html(),/check your browser\/location permissions/);assert.equal(h.map().userLoc,null);
});
test('delayed Place details cannot override newer text or restore destination selection',async()=>{
  const wait=deferred();const place={mainText:{text:'Old mall'},toPlace:()=>({fetchFields:()=>wait.promise,location:{lat:()=>43.8,lng:()=>-79.5}})};
  const h=harness({place});h.input('old mall');await h.suggest();const pending=h.pick();
  h.input('zz-no-match');wait.resolve();await pending;await h.flush();
  assert.match(h.html(),/No parking matches your search/);assert.equal(h.map().userLoc,null);
});
test('selected suggestion uses fetched coordinates and routes only nearby permitted listings',async()=>{
  const exact={...near,locationPrecision:'exact'};
  const place={mainText:{text:'Mall'},toPlace:()=>({fetchFields:async()=>{},displayName:'Mall',location:{lat:()=>43.8,lng:()=>-79.5}})};
  const h=harness({listings:[exact,far],place,route:async()=>({'db-1':{minutes:8,distanceMeters:600}})});
  h.input('mall');await h.suggest();await h.pick();await h.flush();
  assert.deepEqual(h.routesCalled[0].items.map(l=>l.id),['db-1']);assert.equal(h.routesCalled[0].destination.lat,43.8);
  assert.match(h.html(),/8 min walk/);
});
test('a route response from an old destination cannot show during a new search',async()=>{
  const wait=deferred();const h=harness({listings:[{...near,locationPrecision:'exact'}],props:{initialLocation:toronto},route:()=>wait.promise});
  assert.match(h.html(),/Calculating walk/);h.input('zz-no-match');wait.resolve({'db-1':{minutes:99,distanceMeters:1000}});await h.flush();
  assert.doesNotMatch(h.html(),/99 min/);assert.match(h.html(),/No parking matches/);
});
test('missing Place coordinates show error, not results from the previous destination',async()=>{
  const h=harness({place:{mainText:{text:'Missing'},toPlace:()=>({fetchFields:async()=>{}})}});
  h.input('missing');await h.suggest();await h.pick();await h.flush();
  assert.match(h.html(),/Couldn&#x27;t locate this destination/);assert.equal(h.map().userLoc,null);
});
test('loading and network errors have their own states, never a false no-nearby result',()=>{
  const loading=harness({listingLoading:true,props:{initialLocation:toronto}}).html();
  assert.match(loading,/Loading available driveways/);assert.doesNotMatch(loading,/No parking nearby/);
  const error=harness({listingError:'Synthetic fetch failure',props:{initialLocation:toronto}}).html();
  assert.match(error,/Driveways couldn&#x27;t be loaded/);assert.doesNotMatch(error,/No parking nearby/);
});
test('autocomplete cannot repopulate suggestions after the search has been cleared',async()=>{
  const wait=deferred();let called=false;
  const h=harness({autocomplete:()=>{called=true;return wait.promise;}});h.input('zz-no-match');
  const pending=h.suggest();await Promise.resolve();assert.equal(called,true);h.clear();
  wait.resolve({suggestions:[{placePrediction:{mainText:{text:'Old mall'}}}]});await pending;await h.flush();
  assert.equal(h.map().userLoc,null);assert.equal(h.map().listings.length,2);assert.doesNotMatch(h.html(),/Old mall/);
});
test('sorting cannot bring distant listings back into destination results',()=>{
  const h=harness({props:{initialLocation:toronto}});
  for(const sort of ['price','rating','distance']){
    h.nodes().find(n=>n.type==='select').props.onChange({target:{value:sort}});h.render();
    assert.deepEqual(h.map().listings.map(l=>l.id),['db-1']);
  }
});
test('query with no results has an empty state without device location',()=>{
  const h=harness();h.input('zz-no-match');assert.match(h.html(),/No parking matches your search/);
});
test('destination changes cannot reuse a previous walking response for the same listing',async()=>{
  const old=deferred();let calls=0;
  const place={mainText:{text:'New mall'},toPlace:()=>({fetchFields:async()=>{},displayName:'New mall',location:{lat:()=>43.801,lng:()=>-79.501}})};
  const h=harness({listings:[{...near,locationPrecision:'exact'}],props:{initialLocation:toronto},place,
    route:()=>++calls===1?old.promise:Promise.resolve({'db-1':{minutes:4,distanceMeters:300}})});
  h.input('new mall');await h.suggest();await h.pick();await h.flush();
  assert.equal(h.routesCalled.length,2);assert.match(h.html(),/4 min walk/);
  old.resolve({'db-1':{minutes:99,distanceMeters:10000}});await h.flush();
  assert.match(h.html(),/4 min walk/);assert.doesNotMatch(h.html(),/99 min/);
});

const cards=h=>h.nodes().filter(n=>n.props?.['data-listing-id']);
const selectedCards=h=>cards(h).filter(n=>n.props.className.includes('is-selected')).map(n=>n.props['data-listing-id']);
for(const entry of ['card','map'])test(`real listing ${entry} action opens the full overview with the spot picker closed`,()=>{
 const user={id:'driver-overview'},onRequestSignIn=()=>{},h=harness({listings:[{...near,bookingStatus:'ready'}],props:{user,onRequestSignIn}});
 if(entry==='card'){
  const action=h.nodes().find(node=>node.type==='button'&&node.props.children==='View parking');
  assert.ok(action);action.props.onClick({stopPropagation(){}});
 }else{
  const map=h.map();map.onViewListing(map.listings[0]);
 }
 const detail=h.render();
 assert.equal(detail.props.listing.id,near.id);
 assert.equal(detail.props.initialSpotPickerOpen,false);
 assert.equal(detail.props.user,user);assert.equal(detail.props.onRequestSignIn,onRequestSignIn);
 assert.equal(typeof detail.props.onBack,'function');detail.props.onBack();h.render();
 assert.equal(h.map().listings[0].id,near.id,'Back returns to the same real inventory');
});
test('BUG-005173: choosing a non-first pin selects its matching card despite identical titles',()=>{
  const h=harness();h.map().onSelect(far);h.render();
  assert.deepEqual(selectedCards(h),['db-2']);assert.equal(h.map().selected.id,'db-2');
  cards(h)[0].props.onMouseEnter?.();h.render();
  assert.deepEqual(selectedCards(h),['db-2']);assert.equal(h.map().selected.id,'db-2');
});
test('BUG-005171: card click and keyboard-accessible selection target the same map listing',()=>{
  const h=harness();cards(h)[1].props.onClick();h.render();assert.equal(h.map().selected.id,'db-2');
  const button=h.nodes().find(n=>n.type==='button'&&n.props.className==='ps-browse-listing-main');
  assert.equal(button.props['aria-pressed'],false);button.props.onClick({stopPropagation(){}});h.render();
  assert.equal(h.map().selected.id,'db-1');assert.deepEqual(selectedCards(h),['db-1']);
});
test('map selection survives sorting and view toggles and clears on search/dismissal',()=>{
  const h=harness({listings:[{...near,price:20},{...far,price:5}]});h.dates({arrival:'2026-12-24T09:00',departure:'2026-12-24T11:00'});h.map().onSelect(far);h.render();
  h.nodes().find(n=>n.type==='select').props.onChange({target:{value:'price'}});h.render();
  assert.equal(cards(h)[0].props['data-listing-id'],'db-2');assert.deepEqual(selectedCards(h),['db-2']);
  h.chooseView('List view');h.chooseView('Map view');assert.equal(h.map().selected.id,'db-2');
  h.map().onSelect(null);h.render();assert.equal(h.map().selected,null);
  h.chooseView('Split map and list view');assert.deepEqual(selectedCards(h),[]);
  h.map().onSelect(far);h.render();h.input('zz-no-match');assert.equal(h.map().selected,null);
});
function scrollFixture(h,{scrollTop=0,height=100,offset=500,overflowY='auto'}={}){
 const column={scrollHeight:2000,clientHeight:300,clientTop:2,scrollTop,overflowY,getBoundingClientRect:()=>({top:100})};
 let position=offset;
 const card={getBoundingClientRect:()=>({top:102+position-column.scrollTop,bottom:102+position-column.scrollTop+height}),scrollIntoView:()=>assert.fail('Must not scroll outer ancestors')};
 h.nodes().find(n=>n.props?.className==='ps-browse-listing-column').ref.current=column;cards(h)[1].ref(card);
 return {column,setOffset:value=>{position=value;}};
}
test('BUG-005437 pin reveal uses committed layout and only the desktop list scrollport',()=>{
 const h=harness(),f=scrollFixture(h,{scrollTop:1297,offset:1400});
 h.map().onSelect(far);assert.equal(f.column.scrollTop,1297,'Selection handler must not scroll stale DOM');
 f.setOffset(0);h.render();assert.equal(f.column.scrollTop,0,'Read the new card position after commit');
});
test('BUG-005437 map-centre re-sort reveals the selected card again after it moves to first place',()=>{
 const h=harness(),f=scrollFixture(h,{offset:800});h.map().onSelect(far);h.render();assert.equal(f.column.scrollTop,600);
 f.setOffset(0);h.map().onSearchCenterChange({lat:far.lat,lng:far.lng});h.render();
 assert.equal(cards(h)[0].props['data-listing-id'],'db-2');assert.equal(f.column.scrollTop,0);assert.deepEqual(selectedCards(h),['db-2']);
});
test('BUG-005437 reselecting the same pin reveals it after manual scrolling and leaves visible cards still',()=>{
 const h=harness(),f=scrollFixture(h,{offset:500});h.map().onSelect(far);h.render();assert.equal(f.column.scrollTop,300);
 f.column.scrollTop=1000;h.map().onSelect(far);h.render();assert.equal(f.column.scrollTop,500);
 h.map().onSelect(far);h.render();assert.equal(f.column.scrollTop,500,'Already-visible cards should not jump');
 f.setOffset(-50);h.map().onSelect(far);h.render();assert.equal(f.column.scrollTop,0,'Clamp at scrollport start');
 f.setOffset(2500);h.map().onSelect(far);h.render();assert.equal(f.column.scrollTop,1700,'Clamp at scrollport end');
});
test('BUG-005437 mobile flowing lists and map-only view never move the document',()=>{
 const h=harness(),f=scrollFixture(h,{scrollTop:900,offset:0,overflowY:'visible'});
 h.map().onSelect(far);h.render();assert.equal(f.column.scrollTop,900);
 f.column.overflowY='auto';h.chooseView('Map view');h.map().onSelect(far);h.render();assert.equal(f.column.scrollTop,900);
 h.chooseView('Split map and list view');assert.equal(f.column.scrollTop,0);
});

test('Nearest uses the panned map centre with My location inactive, without filtering to that point',()=>{
 const h=harness();assert.deepEqual(h.map().listings.map(l=>l.id),['db-1','db-2']);
 h.map().onSearchCenterChange({lat:far.lat,lng:far.lng});
 assert.deepEqual(h.map().listings.map(l=>l.id),['db-2','db-1']);assert.equal(h.map().userLoc,null);
 h.map().onSearchCenterChange(toronto);assert.deepEqual(h.map().listings.map(l=>l.id),['db-1','db-2']);
});

test('BUG-005490 browse marks incomplete and uncertain Hosts and opens details for a fresh check',()=>{
 const h=harness({listings:[{...near,bookingStatus:'not_ready'},{...far,bookingStatus:'unknown'}]});
 assert.match(h.html(),/Not bookable yet/);assert.match(h.html(),/Host setup incomplete/);assert.match(h.html(),/Booking status needs checking/);
 for(const row of [near,far])assert.match(h.html(),new RegExp(`aria-describedby="listing-bookability-${row.id}"`));
 const ready=harness({listings:[{...near,bookingStatus:'ready'}]});assert.doesNotMatch(ready.html(),/Not bookable yet|Booking status needs checking/);
});

test('BUG-005445 browse clearly marks paused listings before a Driver opens them',()=>{const h=harness({listings:[{...near,bookingStatus:'paused'}]});assert.match(h.html(),/Listing paused/);assert.match(h.html(),/not accepting bookings/);assert.doesNotMatch(h.html(),/Host setup incomplete/);});

test('date totals reach both the map and listing detail; clearing dates disables total sorting',()=>{
  const h=harness({listings:[near]});
  const priceOption=()=>h.nodes().find(n=>n.type==='option'&&n.props.value==='price');
  assert.equal(priceOption().props.disabled,true);
  const period={arrival:'2026-12-24T09:15',departure:'2026-12-25T09:15'};
  h.dates(period);
  assert.equal(priceOption().props.disabled,false);
  assert.equal(h.map().listings[0].searchQuote.totalCents,27600);
  assert.deepEqual(h.map().listings[0].searchPeriod,period);
  h.map().onViewListing(h.map().listings[0]);h.render();
  assert.deepEqual(h.nodes()[0].props.listing.searchPeriod,period);
  h.nodes()[0].props.onBack();h.render();h.dates(null);
  assert.equal(priceOption().props.disabled,true);assert.equal(h.map().listings[0].searchQuote,null);
});

for(const view of ['Split map and list view','List view','Map view'])for(const [context,props] of [
  ['without a search',{}],['with a text search',{initialQuery:'Toronto parking'}],
  ['with a selected destination',{initialQuery:'Vancouver',initialLocation:{lat:49,lng:-123}}],
])test(`complete empty inventory welcomes visitors ${context} in ${view}`,()=>{
  const h=harness({listings:[],props});h.chooseView(view);
  const html=h.html();
  assert.match(html,/Parking spaces are coming soon/);assert.match(html,/welcoming our first Hosts/);
  assert.match(html,/src="\/icons\/icon-192x192\.png"/);assert.doesNotMatch(html,/🅿️/);
  assert.match(html,/No bookable parking spaces are available yet/);assert.match(html,/Please check back soon/);
  assert.match(html,/Become a Host/);assert.match(html,/role="status"/);
  assert.doesNotMatch(html,/No parking nearby|No parking matches|ps-browse-listing-card|Sign in to browse/);
  assert.deepEqual(h.map().listings,[],'The real background map has no invented markers');
  assert.equal(h.map().demoMode,false);
  assert.match(html,/Preview a sample driveway/);
});

test('device location does not replace the complete-empty inventory message with a local no-match',()=>{
  const h=harness({listings:[]});h.locate();h.position(toronto);
  assert.match(h.html(),/Parking spaces are coming soon/);assert.doesNotMatch(h.html(),/No parking nearby/);
  assert.deepEqual(h.map().listings,[]);assert.deepEqual(h.map().userLoc,toronto);
});

test('Become a Host uses its existing route callback without requiring a browsing account',()=>{
  let hosted=0,signedIn=0;
  const h=harness({listings:[],props:{user:null,onHostClick:()=>hosted++,onRequestSignIn:()=>signedIn++}});
  h.nodes().find(node=>node.props?.children==='Become a Host').props.onClick();
  assert.equal(hosted,1);assert.equal(signedIn,0);
});

test('signed-out visitors explicitly enter and leave a separate read-only sample preview',()=>{
  let hosted=0,signedIn=0;
  const h=harness({listings:[],props:{user:null,onHostClick:()=>hosted++,onRequestSignIn:()=>signedIn++}});
  assert.equal(h.demo(),undefined);
  const entry=h.nodes().find(node=>node.type==='button'&&node.props.children==='Preview a sample driveway');
  let focused=0;entry.ref.current={focus:()=>focused++};
  entry.props.onClick();h.render();
  const preview=h.demo();assert.ok(preview);assert.equal(typeof preview.MapComponent,'function');
  assert.match(h.html(),/host-demo-preview/);assert.equal(h.map(),null);
  assert.equal(h.nodes().some(node=>node.props?.listing),false,'Examples never enter the real detail component');
  preview.onHostClick();assert.equal(hosted,1);assert.equal(signedIn,0);
  preview.onClose();h.render();
  assert.equal(h.demo(),undefined);assert.deepEqual(h.map().listings,[]);
  assert.equal(focused,1);assert.equal(signedIn,0);assert.deepEqual(h.routesCalled,[]);
});

test('returning from a sample preview preserves the real empty map destination',()=>{
  const h=harness({listings:[],props:{initialQuery:'Toronto',initialLocation:toronto}});
  h.chooseView('Map view');
  h.nodes().find(node=>node.type==='button'&&node.props.children==='Preview a sample driveway').props.onClick();h.render();
  h.demo().onClose();h.render();
  assert.deepEqual(h.map().userLoc,toronto);assert.deepEqual(h.map().listings,[]);
  assert.equal(h.map().demoMode,false);assert.deepEqual(h.routesCalled,[]);
});

test('genuine inventory arriving during a preview resumes real parking without mixing examples',()=>{
  const h=harness({listings:[]});
  h.nodes().find(node=>node.type==='button'&&node.props.children==='Preview a sample driveway').props.onClick();h.render();
  assert.ok(h.demo());
  h.inventory({listings:[near]});
  assert.equal(h.demo(),undefined);assert.deepEqual(h.map().listings.map(row=>row.id),[near.id]);
  assert.doesNotMatch(h.html(),/host-demo-preview|example-driveway-|Preview a sample driveway/);
  h.inventory({listings:[]});assert.equal(h.demo(),undefined,'An old preview cannot reopen when live inventory changes');
});

for(const [name,inventory,backMessage] of [
 ['nonempty',{listings:[near]},/ps-browse-listing-card/],
 ['loading',{listings:[],listingLoading:true},/Loading available driveways/],
 ['failed',{listings:[],listingError:'Synthetic inventory error'},/Synthetic inventory error/],
 ['empty',{listings:[]},/Parking spaces are coming soon/],
])test(`direct sample link stays read-only with ${name} inventory and Back returns to that inventory`,()=>{
 const h=harness({...inventory,location:{search:'?demo=driveway&listing=db-1&pay=1'},props:{
  user:null,onRequestSignIn:()=>assert.fail('A sample link must not request authentication'),
  onPreviewRoute:()=>assert.fail('A sample link must not preview a real route'),
  onNavigateToParking:()=>assert.fail('A sample link must not navigate to a real listing'),
 }});
 const preview=h.demo();assert.ok(preview);
 assert.deepEqual(Object.keys(preview).sort(),['MapComponent','onClose','onHostClick']);
 assert.match(h.html(),/host-demo-preview/);assert.equal(h.map(),null);
 assert.equal(h.nodes().some(node=>node.props?.listing),false,'No real detail or checkout is rendered');
 assert.deepEqual(h.routesCalled,[]);
 preview.onClose();h.render();
 assert.equal(h.demo(),undefined);assert.match(h.html(),backMessage);
 assert.doesNotMatch(h.html(),/host-demo-preview|example-driveway-/);
 h.inventory({listings:[far],loading:false,error:null});
 assert.equal(h.demo(),undefined,'Closing a linked preview must not reopen it from the unchanged query');
 assert.deepEqual(h.map().listings.map(row=>row.id),[far.id]);
});

test('explicit sample review remains isolated when genuine inventory arrives or fails',()=>{
 const h=harness({listings:[],listingLoading:true,location:{search:'?campaign=host&demo=driveway'}});
 assert.ok(h.demo());
 for(const inventory of [
  {listings:[near],loading:false,error:null},
  {listings:[],error:'Synthetic inventory error'},
  {listings:[far],error:null},
 ]){
  h.inventory(inventory);assert.ok(h.demo());assert.match(h.html(),/host-demo-preview/);assert.equal(h.map(),null);
  assert.equal(h.nodes().some(node=>node.props?.listing),false);
 }
 h.demo().onClose();h.render();
 assert.deepEqual(h.map().listings.map(row=>row.id),[far.id]);
 assert.deepEqual(h.routesCalled,[]);
});

for(const location of [undefined,{hash:'#/parking'},{search:''},{search:'?demo=other'},{search:'?demolition=driveway'},{search:'?demo=%E0%A4%A'}])test(`only the exact demo query opens a linked sample (${JSON.stringify(location)})`,()=>{
 const h=harness({listings:[near],location});
 assert.equal(h.demo(),undefined);assert.deepEqual(h.map().listings.map(row=>row.id),[near.id]);
});

for(const [listings,expected] of [[[],/Parking spaces are coming soon/],[[near],/ps-browse-listing-card/]])test(`browse renders ${listings.length?'real inventory':'the empty state'} without a browser window`,()=>{
 const h=harness({listings,browserAvailable:false,location:{search:'?demo=driveway'}});
 assert.match(h.html(),expected);
 assert.equal(h.demo(),undefined,'Server rendering must not infer a client query or open a sample');
 assert.deepEqual(h.map().listings.map(row=>row.id),listings.map(row=>row.id));
});

test('empty loading and failed requests retain their separate states and a working retry',()=>{
  const props={initialQuery:'Toronto',initialLocation:toronto};
  const loading=harness({listings:[],listingLoading:true,props});
  assert.match(loading.html(),/Loading available driveways/);assert.doesNotMatch(loading.html(),/Parking spaces are coming soon/);
  assert.doesNotMatch(loading.html(),/Preview a sample driveway/);
  const error=harness({listings:[],listingError:'Connection interrupted. Please retry.',props});
  assert.match(error.html(),/Driveways couldn&#x27;t be loaded/);assert.match(error.html(),/Connection interrupted/);assert.match(error.html(),/role="alert"/);
  assert.doesNotMatch(error.html(),/Parking spaces are coming soon/);
  assert.doesNotMatch(error.html(),/Preview a sample driveway/);
  error.nodes().find(node=>node.props?.children==='Try again').props.onClick();assert.equal(error.refreshCount(),1);
});

test('an empty intermediate page offers pagination without claiming the whole inventory is empty',()=>{
  const h=harness({listings:[],hasMore:true,props:{initialQuery:'Toronto'}});
  assert.match(h.html(),/More parking to explore/);assert.doesNotMatch(h.html(),/Parking spaces are coming soon|No parking matches/);
  h.nodes().find(node=>node.props?.children==='Load more parking').props.onClick();assert.equal(h.loadMoreCount(),1);
  h.inventory({hasMore:false});assert.match(h.html(),/Parking spaces are coming soon/);
});

test('a filtered no-match retains search guidance while genuine inventory remains',()=>{
  const h=harness({listings:[near]});h.input('zz-no-match');
  assert.match(h.html(),/No parking matches your search/);assert.doesNotMatch(h.html(),/Parking spaces are coming soon/);
  assert.deepEqual(h.map().listings,[]);
});

test('new genuine listings resume normal cards and markers after an empty inventory',()=>{
  const h=harness({listings:[]});assert.match(h.html(),/Parking spaces are coming soon/);
  h.inventory({listings:[near]});assert.doesNotMatch(h.html(),/Parking spaces are coming soon/);
  assert.match(h.html(),/ps-browse-listing-card/);assert.deepEqual(h.map().listings.map(row=>row.id),[near.id]);
});

test('a selected listing removed from the inventory cannot hide the coming-soon state or return over a future listing',()=>{
  const h=harness({listings:[near]});h.map().onViewListing(near);h.render();
  assert.equal(h.nodes()[0].props.listing.id,near.id);
  h.inventory({listings:[]});assert.match(h.html(),/Parking spaces are coming soon/);
  h.inventory({listings:[far]});assert.match(h.html(),/ps-browse-listing-card/);
  assert.deepEqual(h.map().listings.map(row=>row.id),[far.id]);
});
