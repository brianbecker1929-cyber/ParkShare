import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import React, {act} from 'react';
import {createRoot} from 'react-dom/client';
import {Simulate} from 'react-dom/test-utils';
import {JSDOM} from 'jsdom';
import {computeAccessibleName} from 'dom-accessibility-api';
import {build} from 'esbuild';
const built = await build({entryPoints:[new URL('../src/components/DrivewayPlanner.jsx',import.meta.url).pathname],bundle:true,platform:'node',format:'cjs',packages:'external',write:false,metafile:true});
const module = {exports:{}};
new Function('require','module','exports',built.outputFiles[0].text)(createRequire(import.meta.url),module,module.exports);
const Planner=module.exports.default;
const button=name=>[...document.querySelectorAll('button')].find(e=>computeAccessibleName(e)===name);
const field=name=>[...document.querySelectorAll('input')].find(e=>computeAccessibleName(e)===name);
const click=async e=>{assert.ok(e,'expected button');await act(async()=>Simulate.click(e));};
const change=async(e,value)=>{assert.ok(e,'expected input');await act(async()=>Simulate.change(e,{target:{value}}));};
async function withPlanner(run,{fetchImpl,setup}={}) {
 const dom=new JSDOM('<!doctype html><body><div id="root"></div></body>',{url:'https://review.example.invalid/driveway-planner.html',pretendToBeVisual:true});
 const keys=['window','document','navigator','IS_REACT_ACT_ENVIRONMENT','fetch'];
 const saved=new Map(keys.map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const calls=[];
 const values={window:dom.window,document:dom.window.document,navigator:dom.window.navigator,IS_REACT_ACT_ENVIRONMENT:true,
  fetch:(...args)=>{calls.push(args);if(fetchImpl)return fetchImpl(...args);throw Error('Sample must not call an API');}};
 for(const [key,value] of Object.entries(values))Object.defineProperty(globalThis,key,{value,writable:true,configurable:true});
 dom.window.confirm=()=>true;
 setup?.(dom);
 const root=createRoot(document.getElementById('root'));
 try {await act(async()=>root.render(React.createElement(Planner)));await run({dom,calls});}
 finally {await act(async()=>root.unmount());dom.window.close();for(const [key,d]of saved){if(d)Object.defineProperty(globalThis,key,d);else delete globalThis[key];}}
}

test('review bundle is isolated from account, booking, payment and Google SDKs',()=>{
 const inputs=Object.keys(built.metafile.inputs).join('\n');
 assert.doesNotMatch(inputs,/src\/App\.jsx|supabase|stripe|google-maps|_host-listing|_guest-booking/i);
 const imports=Object.values(built.metafile.outputs).flatMap(o=>o.imports).filter(i=>i.external).map(i=>i.path);
 assert.deepEqual([...new Set(imports)],['react']);
});
test('sample starts with two independently accessible rentable spaces and no provider calls',()=>withPlanner(async({calls})=>{
 assert.match(document.body.textContent,/draft, not a live listing/i);
 assert.match(document.querySelector('.dp-source').textContent,/Illustrated example/);
 assert.equal(document.querySelectorAll('.dp-space-list button').length,4);
 assert.equal(document.querySelectorAll('.dp-space-list .is-rentable').length,2);
 assert.equal(button('Review layout').disabled,true);
 assert.equal(document.querySelector('img[alt=""]').getAttribute('src'),'/icons/icon-192x192.png');
 assert.deepEqual(calls,[]);
}));
test('rent/private selection and invalid geometry immediately clear confirmation and block review',()=>withPlanner(async()=>{
 await act(async()=>Simulate.change(field('I have checked the dimensions, vehicle fit and independent access for every space offered for rent.'),{target:{checked:true}}));
 assert.equal(button('Review layout').disabled,false);
 await click(document.querySelectorAll('.dp-space-list button')[2]);
 await act(async()=>Simulate.change(field('Offer this space for rent'),{target:{checked:false}}));
 assert.equal(document.querySelectorAll('.dp-space-list .is-rentable').length,1);
 assert.equal(button('Review layout').disabled,true);
 await change(field('East / west (m)'),20);
 assert.match(document.querySelector('.dp-errors').textContent,/beyond the usable driveway/);
 await act(async()=>Simulate.change(field('I have checked the dimensions, vehicle fit and independent access for every space offered for rent.'),{target:{checked:true}}));
 assert.equal(button('Review layout').disabled,true);
}));
test('save and reopen retain edits only in browser and require confirmation again',()=>withPlanner(async({dom,calls})=>{
 await click(document.querySelectorAll('.dp-space-list button')[2]);
 await act(async()=>Simulate.change(field('Offer this space for rent'),{target:{checked:false}}));
 await click(button('Save draft on this device'));
 assert.match(document.querySelector('.dp-status').textContent,/Draft saved in this browser/);
 assert.equal(dom.window.localStorage.length,1);
 await click(button('Try the illustrated example'));
 assert.equal(document.querySelectorAll('.dp-space-list .is-rentable').length,2);
 await click(button('Open saved draft'));
 assert.equal(document.querySelectorAll('.dp-space-list .is-rentable').length,1);
 assert.equal(button('Review layout').disabled,true);
 assert.deepEqual(calls,[]);
}));
test('malformed stored data and unavailable browser storage leave a usable editor',()=>withPlanner(async({dom})=>{
 dom.window.localStorage.setItem('parkshare:driveway-planner-review:v1','{"version":999}');
 await click(button('Open saved draft'));
 assert.match(document.querySelector('.dp-status').textContent,/cannot be opened/);
 assert.equal(document.querySelectorAll('.dp-space-list button').length,4);
 Object.defineProperty(dom.window,'localStorage',{get(){throw Error('blocked');},configurable:true});
 await click(button('Save draft on this device'));
 assert.match(document.querySelector('.dp-status').textContent,/could not save/);
 assert.equal(document.querySelectorAll('.dp-space-list button').length,4);
}));
test('address candidate selection starts an empty real layout and image failure is explicit',()=>withPlanner(async({calls})=>{
 await change(field('Toronto street address'),'100 Queen St W');
 await act(async()=>Simulate.submit(document.querySelector('form')));
 assert.equal(calls.length,1);
 assert.equal(calls[0][0],'/api/driveway-planner-address?q=100%20Queen%20St%20W');
 await click(document.querySelector('.dp-search-results button'));
 assert.equal(document.querySelectorAll('.dp-space-list button').length,0);
 assert.match(document.querySelector('.dp-source').textContent,/Toronto aerial image/);
 const image=document.querySelector('svg image');assert.ok(image);
 await act(async()=>Simulate.error(image));
 assert.equal(document.querySelector('svg image'),null);
 assert.match(document.querySelector('.dp-image-note').textContent,/could not load/);
 assert.match(document.querySelector('.dp-image-note').textContent,/not a photograph/);
 assert.equal(button('Review layout').disabled,true);
},{fetchImpl:async()=>({ok:true,json:async()=>({results:[{label:'100 Queen St W, Toronto',lat:43.6534,lng:-79.384}]})})}));
test('manual dimensions generate suggestions without an address or provider',()=>withPlanner(async({calls})=>{
 await click(button('Start a new measured layout'));
 assert.equal(document.querySelectorAll('.dp-space-list button').length,0);
 await click(button('Apply measured rectangle'));
 await click(button('Generate grid'));
 assert.ok(document.querySelectorAll('.dp-space-list button').length>0);
 assert.match(document.querySelector('.dp-source').textContent,/Manual plan/);
 assert.deepEqual(calls,[]);
}));
test('old address results cannot reappear after resetting the planner',async()=>{
 let resolve;
 await withPlanner(async()=>{
  await change(field('Toronto street address'),'100 Queen St W');
  await act(async()=>{Simulate.submit(document.querySelector('form'));});
  await click(button('Start a new measured layout'));
  await act(async()=>resolve({ok:true,json:async()=>({results:[{label:'Old result',lat:43.6534,lng:-79.384}]})}));
  assert.equal(Boolean(document.querySelector('.dp-search-results')),false,'stale candidate list must remain absent');
 },{fetchImpl:()=>new Promise(r=>{resolve=r;})});
});
test('drawing a keep-clear polygon blocks colliding spaces and clears confirmation',()=>withPlanner(async()=>{
 const svg=document.querySelector('svg.dp-canvas');
 svg.getBoundingClientRect=()=>({left:0,top:0,width:600,height:600});
 const corners=document.querySelectorAll('.dp-space polygon')[2].getAttribute('points').split(' ').map(v=>v.split(',').map(Number));
 await act(async()=>Simulate.change(field('I have checked the dimensions, vehicle fit and independent access for every space offered for rent.'),{target:{checked:true}}));
 await click(button('Add keep-clear area'));
 assert.equal(field('I have checked the dimensions, vehicle fit and independent access for every space offered for rent.').disabled,true);
 for(const [clientX,clientY]of corners)await act(async()=>Simulate.click(svg,{clientX,clientY}));
 await click(button('Finish outline'));
 assert.match(document.querySelector('.dp-errors').textContent,/keep-clear area/);
 assert.equal(button('Review layout').disabled,true);
 assert.equal(field('I have checked the dimensions, vehicle fit and independent access for every space offered for rent.').checked,false);
}));
test('a typed outside-city address can label a manual plan without a lookup',()=>withPlanner(async({calls})=>{
 await change(field('Toronto street address'),'123 Example Road, Vaughan');
 await click(button('Start a new measured layout'));
 assert.match(document.querySelector('.dp-section-title p').textContent,/123 Example Road, Vaughan/);
 assert.match(document.querySelector('.dp-source').textContent,/Manual plan/);
 assert.deepEqual(calls,[]);
}));
test('a failed aerial view can be retried on the first click',()=>withPlanner(async()=>{
 await change(field('Toronto street address'),'100 Queen St W');
 await act(async()=>Simulate.submit(document.querySelector('form')));
 await click(document.querySelector('.dp-search-results button'));
 await act(async()=>Simulate.error(document.querySelector('svg image')));
 assert.equal(Boolean(document.querySelector('svg image')),false);
 await click(button('Try aerial image again'));
 assert.equal(Boolean(document.querySelector('svg image')),true);
},{fetchImpl:async()=>({ok:true,json:async()=>({results:[{label:'100 Queen St W, Toronto',lat:43.6534,lng:-79.384}]})})}));
