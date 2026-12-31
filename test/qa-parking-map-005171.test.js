import {displayListingRate} from '../src/lib/listingPricing.js';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {before,test} from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {transform} from 'esbuild';
let factory, pinFactory;
before(async()=>{
  const source=await readFile(process.env.PARKING_MAP_SOURCE || new URL('../src/App.jsx',import.meta.url),'utf8');
  const pinStart=source.indexOf('function ParkingMapPin(');
  const pinCode=await transform(source.slice(pinStart,source.indexOf('function ListingsMap(',pinStart)),{loader:'jsx',jsx:'transform'});
  pinFactory=new Function('deps',`const {displayListingRate,React,ListingThumb,WalkingTimeLabel,C,money}=deps;${pinCode.code};return ParkingMapPin;`);
  const start=source.indexOf('function ListingsMap(');
  const code=source.slice(start,source.indexOf('// ─── Messaging Panel',start)).replaceAll('import.meta.env.VITE_GOOGLE_MAPS_API_KEY','"synthetic"');
  const compiled=await transform(code,{loader:'jsx',jsx:'transform'});
  factory=new Function('deps',`const {displayListingRate,React,useState,useRef,useEffect,useJsApiLoader,GOOGLE_MAPS_LIBRARIES,GoogleMap,OverlayView,ParkingMapPin,ListingThumb,WalkingTimeLabel,C,MAP_STYLE,money,window}=deps;${compiled.code};return ListingsMap;`);
});
const first={id:'db-1',lat:43.7,lng:-79.4,title:'Private parking available',price:10};
const second={...first,id:'db-2',lat:43.71,lng:-79.41};
function nodes(root){return !root||typeof root!=='object'?[]:Array.isArray(root)?root.flatMap(nodes):[root,...nodes(root.props?.children)];}
function harness({mobile=false,loaded=true,loadError=null,selected=null,listings=[first,second],userLoc=null,demoMode=false}={}){
  const states=[],refs=[],effects=[],frames=new Map(),calls=[];let si,ri,ei,dirty,root,frame=0;
  let props={listings,selected,userLoc,demoMode,onSelect:()=>{},onViewListing:()=>{},onPreviewRoute:()=>{}};
  const GoogleMap=()=>null,OverlayView=()=>null,ParkingMapPin=()=>null;
  const map={panTo:p=>calls.push(['panTo',p]),panBy:(...p)=>calls.push(['panBy',...p]),setZoom:z=>calls.push(['zoom',z]),fitBounds:b=>calls.push(['bounds',b.points])};
  const deps={displayListingRate,React,GoogleMap,OverlayView,ParkingMapPin,ListingThumb:()=>null,WalkingTimeLabel:()=>null,C:{},MAP_STYLE:[],money:x=>`$${x}`,GOOGLE_MAPS_LIBRARIES:[],
    useState(initial){const i=si++;if(!(i in states))states[i]=initial;return [states[i],v=>{states[i]=v;dirty=true;}];},
    useRef(initial){const i=ri++;return refs[i] ||= {current:initial};},
    useEffect(fn,dependencies){const i=ei++,old=effects[i];if(!old||dependencies.some((d,j)=>!Object.is(d,old.dependencies[j])))effects[i]={fn,dependencies,pending:true,cleanup:old?.cleanup};},
    useJsApiLoader:()=>({isLoaded:loaded,loadError}),
    window:{google:{maps:{ControlPosition:{RIGHT_TOP:3},LatLngBounds:class{points=[];extend(p){this.points.push(p);}}}},matchMedia:()=>({matches:mobile}),
      requestAnimationFrame:fn=>{frames.set(++frame,fn);return frame;},cancelAnimationFrame:id=>frames.delete(id)},
  };
  const MapView=factory(deps);
  function render(){for(let pass=0;pass<20;pass++){si=ri=ei=0;dirty=false;root=MapView(props);for(const effect of effects){if(effect.pending){effect.cleanup?.();effect.pending=false;effect.cleanup=effect.fn();}}if(!dirty)return;}throw Error('Unstable map effects');}
  render();
  return {calls,map,html:()=>renderToStaticMarkup(root),nodes:()=>nodes(root),google:()=>nodes(root).find(n=>n.type===GoogleMap)?.props,
    pins:()=>nodes(root).filter(n=>n.type===ParkingMapPin).map(n=>n.props),
    ready(){nodes(root).find(n=>n.type===GoogleMap).props.onLoad(map);render();},
    update(next){props={...props,...next};render();},
    loaded(){loaded=true;render();},
    frames(){for(const [id,fn] of frames){frames.delete(id);fn();}},
  };
}
test('desktop selection pans to the matching non-first pin, even with a destination',()=>{
  const h=harness({userLoc:{lat:43.8,lng:-79.5}});h.ready();h.calls.length=0;
  h.update({selected:second});assert.deepEqual(h.calls,[['panTo',{lat:second.lat,lng:second.lng}]]);
  assert.deepEqual(h.pins().map(p=>p.selected),[false,true]);
});
test('map readiness centers a selection made while Google Maps was loading',()=>{
  const h=harness({loaded:false,selected:second});assert.equal(h.google(),undefined);
  h.loaded();h.ready();assert.deepEqual(h.calls,[['panTo',{lat:second.lat,lng:second.lng}]]);
});
test('rerenders preserve the initial center object and do not reset a selected camera',()=>{
  const h=harness();const center=h.google().center;h.ready();h.update({selected:second});h.calls.length=0;
  h.update({listings:[{...first},{...second}],selected:{...second}});
  assert.equal(h.google().center,center);assert.deepEqual(h.calls,[]);
});
test('tablet/mobile selection reserves room for its preview and cancels stale offsets',()=>{
  const h=harness({mobile:true});h.ready();h.update({selected:first});h.update({selected:second});h.frames();
  assert.deepEqual(h.calls.filter(c=>c[0]==='panBy'),[['panBy',0,-105]]);
  assert.deepEqual(h.calls.filter(c=>c[0]==='panTo').at(-1),['panTo',{lat:second.lat,lng:second.lng}]);
});
test('dismissing the preview restores the destination anchor',()=>{
  const destination={lat:43.8,lng:-79.5};const h=harness({selected:second,userLoc:destination});h.ready();h.calls.length=0;
  h.update({selected:null});assert.deepEqual(h.calls,[['panTo',destination],['zoom',14]]);
});
test('without a selection or destination the map fits all finite listing coordinates',()=>{
  const h=harness({listings:[first,second,{...first,id:'invalid',lat:NaN}]});h.ready();
  assert.deepEqual(h.calls,[['bounds',[{lat:first.lat,lng:first.lng},{lat:second.lat,lng:second.lng}]]]);
});
test('removed selections cannot leave a preview for a filtered-out listing',()=>{
  const h=harness({selected:second});h.ready();h.update({listings:[first]});
  assert.equal(h.pins().some(p=>p.selected),false);
  assert.equal(h.nodes().some(n=>n.props?.className==='ps-mobile-map-listing-preview'),false);
});
test('changed coordinates for the same selected ID update the camera',()=>{
  const h=harness({selected:second});h.ready();h.calls.length=0;
  h.update({listings:[first,{...second,lat:43.72}]});assert.deepEqual(h.calls,[['panTo',{lat:43.72,lng:second.lng}]]);
});

test('sorting markers does not refit the map or reset a manually panned centre',()=>{
 const h=harness();h.ready();h.calls.length=0;h.update({listings:[second,first]});assert.deepEqual(h.calls,[]);
});
test('map idle publishes the actual centre independently of device location',()=>{
 const h=harness();h.ready();let centre;
 h.map.getCenter=()=>({lat:()=>45.8,lng:()=>24.9});
 h.update({onSearchCenterChange:value=>centre=value});h.google().onIdle();
 assert.deepEqual(centre,{lat:45.8,lng:24.9});
});


test('a complete empty inventory renders a real Toronto basemap with no invented driveway pins',()=>{
  const h=harness({listings:[]});
  assert.deepEqual(h.google().center,{lat:43.6532,lng:-79.3832});
  assert.equal(h.google().zoom,13);assert.deepEqual(h.pins(),[]);
  assert.equal(h.google().options.zoomControlOptions.position,3,'Empty-map controls stay above the welcome card');
  assert.match(h.html(),/ps-listings-map/);
  assert.doesNotMatch(h.html(),/No driveways to show on the map|View parking|View example/);
  h.ready();assert.deepEqual(h.calls,[],'An empty overview does not invent a listing camera');
});

test('an empty map honors a supplied destination or location without adding driveway markers',()=>{
  const destination={lat:45.5,lng:-73.6};const h=harness({listings:[],userLoc:destination});
  assert.equal(h.google().center,destination);h.ready();
  assert.deepEqual(h.calls,[['panTo',destination],['zoom',14]]);assert.deepEqual(h.pins(),[]);
});

test('empty map loading and provider errors remain distinct from a ready zero-pin map',()=>{
  const loading=harness({listings:[],loaded:false});
  assert.equal(loading.google(),undefined);assert.match(loading.html(),/Loading map/);
  loading.loaded();assert.ok(loading.google());assert.deepEqual(loading.pins(),[]);
  const failed=harness({listings:[],loadError:new Error('Synthetic provider failure')});
  assert.equal(failed.google(),undefined);assert.match(failed.html(),/Couldn&#x27;t load Google Maps/);
});

test('demo map forwards explicit example mode to every pin and labels the map as illustrative',()=>{
  const h=harness({demoMode:true});
  assert.ok(h.pins().every(pin=>pin.demoMode===true));
  assert.match(h.html(),/Demonstration map — illustrative locations only/);
  const normal=harness();assert.ok(normal.pins().every(pin=>pin.demoMode===false));
  assert.doesNotMatch(normal.html(),/Demonstration map/);
});

test('mobile demo preview exposes only a read-only example action, with no route or fabricated reviews',()=>{
  let viewed=null,routed=0,selection='not dismissed';
  const listing={...first,img:'/parkshare-driveway-photo-example.webp',address:'Private fixture address must not be shown',rating:4.9,reviewCount:27,walkLabel:'3 min walk',searchPeriod:{},timeZone:'Example/Zone'};
  const h=harness({mobile:true,demoMode:true,selected:listing,listings:[listing]});
  h.update({onViewListing:row=>viewed=row,onPreviewRoute:()=>routed++,onSelect:row=>selection=row});
  const html=h.html();
  assert.match(html,/Demo preview of/);assert.match(html,/Illustrative location — unavailable to book/);
  assert.match(html,/Demo · illustrative pricing/);assert.match(html,/View example/);
  assert.match(html,/src="\/parkshare-driveway-photo-example\.webp"/);
  assert.doesNotMatch(html,/Private fixture address|★|4\.9|27|Preview route|View parking|Selected dates|3 min walk/);
  h.nodes().find(node=>node.type==='button'&&node.props.children==='View example').props.onClick();
  assert.equal(viewed.id,listing.id);assert.equal(routed,0);
  const dismiss=h.nodes().find(node=>node.props?.['aria-label']==='Close example preview');
  assert.ok(dismiss);dismiss.props.onClick();assert.equal(selection,null);
});

test('normal mobile preview retains its route, listing detail and existing rating display',()=>{
  const h=harness({selected:{...first,rating:4.5,reviewCount:2},listings:[{...first,rating:4.5,reviewCount:2}]});
  const html=h.html();assert.match(html,/Preview route/);assert.match(html,/View parking/);assert.match(html,/★/);
  assert.doesNotMatch(html,/Demo · illustrative pricing|View example/);
  let selection='not dismissed';h.update({onSelect:row=>selection=row});
  h.nodes().find(node=>node.props?.['aria-label']==='Close parking preview').props.onClick();assert.equal(selection,null);
});

function pinHarness({demoMode=false,selected=true,...callbacks}={}){
  const calls=[];
  const listing={...first,img:'/parkshare-driveway-photo-example.webp',rating:4.9,walkLabel:'3 min walk',searchPeriod:{},timeZone:'Example/Zone'};
  const Pin=pinFactory({displayListingRate,React,ListingThumb:()=>null,WalkingTimeLabel:()=>React.createElement('span',null,'3 min walk'),C:{},money:x=>`$${x}`});
  const root=Pin({listing,selected,demoMode,onSelect:row=>calls.push(['select',row]),onViewListing:row=>calls.push(['view',row]),onPreviewRoute:row=>calls.push(['route',row]),...callbacks});
  return {calls,listing,nodes:()=>nodes(root),html:()=>renderToStaticMarkup(root)};
}

test('desktop demo popover labels its illustrative price and offers View example without route or ratings',()=>{
  const h=pinHarness({demoMode:true});const html=h.html();
  assert.match(html,/Demo preview of/);assert.match(html,/Demo — unavailable to book · Illustrative pricing/);
  assert.match(html,/Example listing/);assert.match(html,/View example/);
  assert.match(html,/src="\/parkshare-driveway-photo-example\.webp"/);
  assert.doesNotMatch(html,/★|4\.9|Selected dates|3 min walk|↗ Route|View parking/);
  const event={stopPropagation(){}};
  h.nodes().find(node=>node.type==='button'&&node.props.children==='View example').props.onClick(event);
  assert.deepEqual(h.calls.map(call=>call[0]),['view']);
  assert.equal(h.calls[0][1],h.listing);
});

test('unselected demo pins announce their example status and cannot expose route or booking actions',()=>{
  const h=pinHarness({demoMode:true,selected:false});
  const marker=h.nodes().find(node=>node.type==='button'&&node.props['aria-expanded']===false);
  assert.match(marker.props['aria-label'],/Demo example, illustrative price/);
  assert.match(marker.props['aria-label'],/unavailable to book/);
  assert.equal(marker.props.title,'Preview example — unavailable to book');
  assert.doesNotMatch(h.html(),/View parking|View example|Route/);
  marker.props.onClick({stopPropagation(){}});
  assert.deepEqual(h.calls.map(call=>call[0]),['select']);
});

test('normal desktop pins retain both route and parking-detail actions',()=>{
  const h=pinHarness();const html=h.html();assert.match(html,/↗ Route/);assert.match(html,/View parking/);assert.match(html,/★/);
  const event={stopPropagation(){}};
  h.nodes().find(node=>node.type==='button'&&String(node.props.children).includes('Route')).props.onClick(event);
  h.nodes().find(node=>node.type==='button'&&node.props.children==='View parking').props.onClick(event);
  assert.deepEqual(h.calls.map(call=>call[0]),['route','view']);
});
