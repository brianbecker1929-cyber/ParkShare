import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import React, {act} from 'react';
import {createRoot} from 'react-dom/client';
import {Simulate} from 'react-dom/test-utils';
import {JSDOM} from 'jsdom';
import {computeAccessibleName} from 'dom-accessibility-api';
import {build} from 'esbuild';
import {createExamplePlan} from '../src/lib/drivewayPlanner.js';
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

test('simple review stays isolated from account, booking, payment and Google SDKs',()=>{
 const inputs=Object.keys(built.metafile.inputs).join('\n');
 assert.doesNotMatch(inputs,/src\/App\.jsx|supabase|stripe|google-maps|_host-listing|_guest-booking/i);
 assert.deepEqual([...new Set(Object.values(built.metafile.outputs).flatMap(o=>o.imports).filter(i=>i.external).map(i=>i.path))],['react']);
});
test('normal view mirrors the existing compact spot picker without advanced tools',()=>withPlanner(async({calls})=>{
 assert.match(document.body.textContent,/Choose your parking spots/);
 assert.equal(document.querySelectorAll('.dp-card').length,1);
 assert.equal(document.querySelectorAll('.dp-spot-chips button').length,4);
 assert.equal(document.querySelectorAll('.dp-spot-chips .is-rentable').length,2);
 assert.match(document.querySelector('.dp-count').textContent,/2 of 4 spots/);
 assert.equal(Boolean(document.querySelector('.dp-adjustments')),false);
 assert.equal(Boolean(field('East / west (m)')),false);
 assert.equal(Boolean(field('Space width (m)')),false);
 assert.equal(document.querySelector('.dp-canvas').getAttribute('viewBox').split(' ').at(-1),'320');
 assert.equal(document.querySelector('svg image').getAttribute('href'),'/driveway-template.png');
 assert.equal(button('Save layout').disabled,true);
 assert.deepEqual(calls,[]);
}));
test('tapping the actual aerial spot or its labelled chip toggles rent directly',()=>withPlanner(async()=>{
 await click(document.querySelectorAll('.dp-spot')[0]);
 assert.match(document.querySelector('.dp-count').textContent,/3 of 4 spots/);
 assert.equal(button('Toggle spot A').getAttribute('aria-pressed'),'true');
 await click(button('Toggle spot A'));
 assert.match(document.querySelector('.dp-count').textContent,/2 of 4 spots/);
 assert.equal(button('Toggle spot A').getAttribute('aria-pressed'),'false');
}));
test('adjustment controls stay collapsed and changing the whole layout clears confirmation',()=>withPlanner(async()=>{
 await act(async()=>Simulate.change(field('These spots fit vehicles and allow safe access.'),{target:{checked:true}}));
 assert.equal(button('Save layout').disabled,false);
 const before=document.querySelector('.dp-spot polygon').getAttribute('points');
 await click(button('Adjust layout'));
 assert.equal(button('Adjust layout').getAttribute('aria-expanded'),'true');
 await click(button('Move layout right'));
 assert.notEqual(document.querySelector('.dp-spot polygon').getAttribute('points'),before);
 assert.equal(button('Save layout').disabled,true);
 await change(field('Turn aerial view'),'30');
 assert.equal(Boolean(document.querySelector('[role="alert"]')),false,'rotating the box and its spots must retain fit');
 assert.equal(field('These spots fit vehicles and allow safe access.').checked,false);
}));
test('simple save/reopen retains choices and preserves the earlier advanced draft',()=>withPlanner(async({dom,calls})=>{
 const oldKey='parkshare:driveway-planner-review:v1';dom.window.localStorage.setItem(oldKey,'original advanced draft');
 await click(button('Toggle spot A'));
 await act(async()=>Simulate.change(field('These spots fit vehicles and allow safe access.'),{target:{checked:true}}));
 await click(button('Save layout'));
 assert.match(document.querySelector('.dp-notice').textContent,/Layout saved on this device/);
 await click(button('Use example'));
 assert.match(document.querySelector('.dp-count').textContent,/2 of 4/);
 await click(button('Open saved layout'));
 assert.match(document.querySelector('.dp-count').textContent,/3 of 4/);
 assert.equal(button('Save layout').disabled,true);
 assert.equal(dom.window.localStorage.getItem(oldKey),'original advanced draft');
 assert.deepEqual(calls,[]);
}));
test('three driveway marks generate a grid and automatically align the actual aerial view',()=>withPlanner(async({calls})=>{
 await change(field('Driveway address'),'100 Queen St W');
 await act(async()=>Simulate.submit(document.querySelector('form')));
 await click(document.querySelector('.dp-search-results button'));
 assert.equal(document.querySelectorAll('.dp-spot-chips button').length,0);
 await act(async()=>Simulate.load(document.querySelector('svg image')));
 const svg=document.querySelector('svg');svg.getBoundingClientRect=()=>({left:0,top:0,width:560,height:320});
 await act(async()=>Simulate.click(svg,{clientX:252,clientY:104}));
 assert.equal(document.querySelectorAll('.dp-spot-chips button').length,0);
 await act(async()=>Simulate.click(svg,{clientX:308,clientY:104}));
 assert.equal(document.querySelectorAll('.dp-spot-chips button').length,0);
 await act(async()=>Simulate.click(svg,{clientX:280,clientY:216}));
 assert.equal(document.querySelectorAll('.dp-spot-chips button').length,4);
 assert.equal(svg.getAttribute('data-fitted'),'true');
 assert.equal(Number(svg.getAttribute('data-bearing')),180);
 assert.ok(Number(svg.getAttribute('data-view-span'))<60);
 assert.match(document.querySelector('.dp-aerial-image').getAttribute('transform'),/rotate\(-180/);
 assert.equal(document.querySelectorAll('.dp-spot-chips .is-rentable').length,0);
 await click(button('Toggle spot A'));
 assert.match(document.querySelector('.dp-count').textContent,/1 of 4/);
 assert.equal(calls.length,1);
},{fetchImpl:async()=>({ok:true,json:async()=>({results:[{label:'100 Queen St W, Toronto',lat:43.6534,lng:-79.384}]})})}));
test('image failure shows a labelled illustration and retries without fabricating capacity',()=>withPlanner(async()=>{
 await change(field('Driveway address'),'100 Queen St W');await act(async()=>Simulate.submit(document.querySelector('form')));
 await click(document.querySelector('.dp-search-results button'));
 await act(async()=>Simulate.error(document.querySelector('svg image')));
 assert.match(document.querySelector('.dp-source').textContent,/Layout illustration/);
 assert.equal(document.querySelector('svg image').getAttribute('href'),'/driveway-template.png');
 assert.equal(document.querySelectorAll('.dp-spot-chips button').length,0);
 await click(button('Try aerial view'));
 assert.match(document.querySelector('svg image').getAttribute('href'),/^https:\/\/gis.toronto.ca/);
},{fetchImpl:async()=>({ok:true,json:async()=>({results:[{label:'100 Queen St W, Toronto',lat:43.6534,lng:-79.384}]})})}));
test('old address results cannot reappear after returning to the example',async()=>{
 let resolve;await withPlanner(async()=>{
  await change(field('Driveway address'),'100 Queen St W');await act(async()=>{Simulate.submit(document.querySelector('form'));});
  await click(button('Use example'));
  await act(async()=>resolve({ok:true,json:async()=>({results:[{label:'Old result',lat:43.6534,lng:-79.384}]})}));
  assert.equal(Boolean(document.querySelector('.dp-search-results')),false);
 },{fetchImpl:()=>new Promise(r=>{resolve=r;})});
});
test('bad or inaccessible saved data keeps the simple picker usable',()=>withPlanner(async({dom})=>{
 dom.window.localStorage.setItem('parkshare:driveway-picker-review:v1','{"version":999}');
 await click(button('Open saved layout'));assert.match(document.querySelector('.dp-notice').textContent,/could not be opened/);
 Object.defineProperty(dom.window,'localStorage',{get(){throw Error('blocked');},configurable:true});
 await act(async()=>Simulate.change(field('These spots fit vehicles and allow safe access.'),{target:{checked:true}}));
 await click(button('Save layout'));assert.match(document.querySelector('.dp-notice').textContent,/could not save/);
 assert.equal(document.querySelectorAll('.dp-spot-chips button').length,4);
}));
test('a cancelled phone gesture cannot swallow the next genuine spot tap',()=>withPlanner(async()=>{
 const svg=document.querySelector('svg');svg.getBoundingClientRect=()=>({left:0,top:0,width:560,height:320});
 await act(async()=>Simulate.pointerDown(svg,{button:0,pointerId:1,clientX:100,clientY:100}));
 await act(async()=>Simulate.pointerMove(svg,{pointerId:1,clientX:100,clientY:125}));
 await act(async()=>Simulate.pointerCancel(svg,{pointerId:1}));
 await click(document.querySelectorAll('.dp-spot')[0]);
 assert.equal(button('Toggle spot A').getAttribute('aria-pressed'),'true');
}));
test('empty-photo taps and cancelled gestures keep automatic framing responsive',()=>withPlanner(async({dom})=>{
 const svg=document.querySelector('svg');let width=280;
 svg.getBoundingClientRect=()=>({left:0,top:0,width,height:320});
 await act(async()=>dom.window.dispatchEvent(new dom.window.Event('resize')));
 await click(button('Fit driveway'));
 const initialSpan=Number(svg.getAttribute('data-view-span'));
 const choices=[...document.querySelectorAll('.dp-spot-chips button')].map(e=>e.getAttribute('aria-pressed'));
 await act(async()=>Simulate.pointerDown(svg,{button:0,pointerId:4,clientX:10,clientY:10}));
 await act(async()=>Simulate.pointerMove(svg,{pointerId:4,clientX:10.25,clientY:10.25}));
 await act(async()=>Simulate.pointerUp(svg,{pointerId:4}));
 assert.equal(svg.getAttribute('data-fitted'),'true','a tap with finger jitter must not turn off fitting');
 width=800;await act(async()=>dom.window.dispatchEvent(new dom.window.Event('resize')));
 assert.equal(svg.getAttribute('data-fitted'),'true');
 assert.ok(Number(svg.getAttribute('data-view-span'))>initialSpan*2,'wider viewport must recompute its fitted ground span');
 await act(async()=>Simulate.pointerDown(svg,{button:0,pointerId:5,clientX:10,clientY:10}));
 await act(async()=>Simulate.pointerMove(svg,{pointerId:5,clientX:30,clientY:20}));
 assert.equal(svg.getAttribute('data-fitted'),'false','a deliberate pan unlocks the fitted camera');
 await act(async()=>Simulate.pointerCancel(svg,{pointerId:5}));
 assert.equal(svg.getAttribute('data-fitted'),'true','a cancelled pan restores the starting fitted view');
 assert.deepEqual([...document.querySelectorAll('.dp-spot-chips button')].map(e=>e.getAttribute('aria-pressed')),choices);
}));
test('driveway corners cannot be drawn on an aerial image before it finishes loading',()=>withPlanner(async()=>{
 await change(field('Driveway address'),'100 Queen St W');await act(async()=>Simulate.submit(document.querySelector('form')));
 await click(document.querySelector('.dp-search-results button'));
 const svg=document.querySelector('svg');svg.getBoundingClientRect=()=>({left:0,top:0,width:560,height:320});
 await act(async()=>Simulate.click(svg,{clientX:180,clientY:40}));
 assert.equal(Boolean(document.querySelector('svg circle')),false);
 await act(async()=>Simulate.load(document.querySelector('svg image')));
 await act(async()=>Simulate.click(svg,{clientX:180,clientY:40}));
 assert.equal(Boolean(document.querySelector('svg circle')),true);
},{fetchImpl:async()=>({ok:true,json:async()=>({results:[{label:'100 Queen St W, Toronto',lat:43.6534,lng:-79.384}]})})}));
test('framing and rotation preserve physical geometry and rent choices, then reopen at the saved bearing',()=>withPlanner(async({dom})=>{
 const plan={...createExamplePlan(),source:'toronto',address:'100 Queen St W, Toronto',anchor:{lat:43.6534,lng:-79.384}};
 const oldKey='parkshare:driveway-picker-review:v1',newKey='parkshare:driveway-picker-review:v2';
 const original=JSON.stringify(plan);dom.window.localStorage.setItem(oldKey,original);
 await click(button('Open saved layout'));await click(button('Toggle spot A'));
 await act(async()=>Simulate.change(field('These spots fit vehicles and allow safe access.'),{target:{checked:true}}));
 await click(button('Save layout'));const before=JSON.parse(dom.window.localStorage.getItem(newKey));
 await click(button('Zoom in'));assert.equal(document.querySelector('svg').getAttribute('data-fitted'),'false');
 await click(button('Fit driveway'));assert.equal(document.querySelector('svg').getAttribute('data-fitted'),'true');
 await click(button('Adjust layout'));await change(field('Turn aerial view'),'35');await click(button('Flip view'));
 assert.equal(Number(document.querySelector('svg').getAttribute('data-bearing')),215);
 await click(button('Save layout'));const after=JSON.parse(dom.window.localStorage.getItem(newKey));
 assert.equal(after.plan,before.plan,'view changes cannot move physical spots, re-number them or change rent selections');
 assert.equal(after.bearing,215);assert.equal(dom.window.localStorage.getItem(oldKey),original);
 await click(button('Use example'));await click(button('Open saved layout'));
 assert.equal(Number(document.querySelector('svg').getAttribute('data-bearing')),215);
 assert.match(document.querySelector('.dp-count').textContent,/3 of 4/);assert.equal(button('Save layout').disabled,true);
}));
test('dragging the layout after a quarter-turn uses the rotated inverse',()=>withPlanner(async({dom})=>{
 const plan={...createExamplePlan(),source:'toronto',address:'100 Queen St W, Toronto',anchor:{lat:43.6534,lng:-79.384}};
 dom.window.localStorage.setItem('parkshare:driveway-picker-review:v1',JSON.stringify(plan));
 await click(button('Open saved layout'));await click(button('Adjust layout'));await change(field('Turn aerial view'),'90');
 const svg=document.querySelector('svg');svg.getBoundingClientRect=()=>({left:0,top:0,width:560,height:320});
 await act(async()=>Simulate.pointerDown(document.querySelector('.dp-spot'),{button:0,pointerId:3,clientX:280,clientY:160}));
 await act(async()=>Simulate.pointerMove(svg,{pointerId:3,clientX:296,clientY:160}));
 await act(async()=>Simulate.pointerUp(svg,{pointerId:3}));assert.equal(svg.getAttribute('data-fitted'),'true');
 await act(async()=>Simulate.change(field('These spots fit vehicles and allow safe access.'),{target:{checked:true}}));
 await click(button('Save layout'));
 const saved=JSON.parse(JSON.parse(dom.window.localStorage.getItem('parkshare:driveway-picker-review:v2')).plan);
 assert.ok(saved.spots[0].y<plan.spots[0].y,'screen-right at bearing90 points south in world coordinates');
 assert.ok(Math.abs(saved.spots[0].x-plan.spots[0].x)<1e-7);
 assert.deepEqual(saved.spots.map(s=>({id:s.id,forRent:s.forRent})),plan.spots.map(s=>({id:s.id,forRent:s.forRent})));
}));
test('direction buttons move in screen directions after rotation',()=>withPlanner(async({dom})=>{
 const plan={...createExamplePlan(),source:'toronto',address:'100 Queen St W, Toronto',anchor:{lat:43.6534,lng:-79.384}};
 dom.window.localStorage.setItem('parkshare:driveway-picker-review:v1',JSON.stringify(plan));
 await click(button('Open saved layout'));await click(button('Adjust layout'));await change(field('Turn aerial view'),'90');
 await click(button('Move layout right'));
 await act(async()=>Simulate.change(field('These spots fit vehicles and allow safe access.'),{target:{checked:true}}));
 await click(button('Save layout'));
 const after=JSON.parse(JSON.parse(dom.window.localStorage.getItem('parkshare:driveway-picker-review:v2')).plan);
 assert.ok(Math.abs(after.spots[0].y-plan.spots[0].y+.5)<1e-7);
 assert.ok(Math.abs(after.spots[0].x-plan.spots[0].x)<1e-7);
}));
test('repeated measurement updates do not drift toward the framing offset',()=>withPlanner(async({dom})=>{
 await click(button('Adjust layout'));
 const snapshots=[];
 for(let i=0;i<2;i++){
  await click(button('Update grid'));await click(button('Toggle spot A'));
  await act(async()=>Simulate.change(field('These spots fit vehicles and allow safe access.'),{target:{checked:true}}));
  await click(button('Save layout'));
  snapshots.push(JSON.parse(JSON.parse(dom.window.localStorage.getItem('parkshare:driveway-picker-review:v2')).plan).boundary);
 }
 assert.deepEqual(snapshots[0],snapshots[1]);
}));
test('clean view hides the photograph while retaining geometry, choices and saved view preference',()=>withPlanner(async({dom})=>{
 const plan={...createExamplePlan(),source:'toronto',address:'100 Queen St W, Toronto',anchor:{lat:43.6534,lng:-79.384}};
 dom.window.localStorage.setItem('parkshare:driveway-picker-review:v1',JSON.stringify(plan));
 await click(button('Open saved layout'));await act(async()=>Simulate.load(document.querySelector('.dp-aerial-image image')));
 const before=[...document.querySelectorAll('.dp-spot polygon')].map(e=>e.getAttribute('points'));
 await click(button('Clean layout'));
 assert.equal(Boolean(document.querySelector('.dp-aerial-image')),false);
 assert.equal(Boolean(document.querySelector('.dp-clean-pavement')),true);
 assert.match(document.querySelector('.dp-source').textContent,/drawing from your marked driveway/);
 assert.deepEqual([...document.querySelectorAll('.dp-spot polygon')].map(e=>e.getAttribute('points')),before);
 assert.match(document.querySelector('.dp-count').textContent,/2 of 4/);
 await act(async()=>Simulate.change(field('These spots fit vehicles and allow safe access.'),{target:{checked:true}}));
 await click(button('Save layout'));
 const saved=JSON.parse(dom.window.localStorage.getItem('parkshare:driveway-picker-review:v2'));
 assert.equal(saved.display,'clean');assert.deepEqual(JSON.parse(saved.plan).spots,plan.spots);
 await click(button('Aerial photo'));assert.equal(Boolean(document.querySelector('.dp-aerial-image')),true);
 await click(button('Open saved layout'));assert.equal(Boolean(document.querySelector('.dp-clean-pavement')),true);
 assert.equal(button('Clean layout').getAttribute('aria-pressed'),'true');
}));
test('removing and adding a spot keep surviving letters, identities and rental choices',()=>withPlanner(async({dom})=>{
 await click(button('Edit spots'));await click(button('Remove spot'));
 assert.equal(Boolean(button('Toggle spot A')),false);
 assert.ok(button('Toggle spot B'));assert.ok(button('Toggle spot D'));
 await click(button('+ Add spot'));
 assert.ok(button('Toggle spot E'));assert.equal(button('Toggle spot E').getAttribute('aria-pressed'),'false');
 assert.equal(document.querySelector('.dp-spot-editor select').value,'space-5');
 await click(button('Done editing'));
 await act(async()=>Simulate.change(field('These spots fit vehicles and allow safe access.'),{target:{checked:true}}));
 await click(button('Save layout'));
 const after=JSON.parse(JSON.parse(dom.window.localStorage.getItem('parkshare:driveway-picker-review:v2')).plan);
 assert.deepEqual(after.spots.slice(0,3),createExamplePlan().spots.slice(1));
 assert.equal(after.spots[3].id,'space-5');assert.equal(after.spots[3].forRent,false);
}));
test('individual arrows, rotation and drag change only the selected spot through the rotated camera',()=>withPlanner(async({dom})=>{
 const base=createExamplePlan(),first={...base.spots[0],x:0,y:0,forRent:true};
 const plan={...base,source:'toronto',address:'100 Queen St W, Toronto',anchor:{lat:43.6534,lng:-79.384},spots:[first]};
 dom.window.localStorage.setItem('parkshare:driveway-picker-review:v1',JSON.stringify(plan));
 await click(button('Open saved layout'));await click(button('Adjust layout'));await change(field('Turn aerial view'),'90');
 await click(button('Edit spots'));await click(button('Move selected spot right'));await click(button('Turn right'));
 const svg=document.querySelector('svg');svg.getBoundingClientRect=()=>({left:0,top:0,width:560,height:320});
 const span=Number(svg.getAttribute('data-view-span'));
 const beforeCancel=document.querySelector('.dp-spot polygon').getAttribute('points');
 await act(async()=>Simulate.pointerDown(document.querySelector('.dp-spot'),{button:0,pointerId:7,clientX:280,clientY:160}));
 await act(async()=>Simulate.pointerMove(svg,{pointerId:7,clientX:290,clientY:160}));
 await act(async()=>Simulate.pointerCancel(svg,{pointerId:7}));
 assert.equal(document.querySelector('.dp-spot polygon').getAttribute('points'),beforeCancel);
 await act(async()=>Simulate.pointerDown(document.querySelector('.dp-spot'),{button:0,pointerId:8,clientX:280,clientY:160}));
 await act(async()=>Simulate.pointerMove(svg,{pointerId:8,clientX:290,clientY:160}));
 await act(async()=>Simulate.pointerUp(svg,{pointerId:8}));
 assert.equal(Number(svg.getAttribute('data-view-span')),span,'spot editing cannot move the camera or marked area');
 await click(button('Done editing'));
 await act(async()=>Simulate.change(field('These spots fit vehicles and allow safe access.'),{target:{checked:true}}));
 await click(button('Save layout'));
 const after=JSON.parse(JSON.parse(dom.window.localStorage.getItem('parkshare:driveway-picker-review:v2')).plan);
 assert.deepEqual(after.boundary,plan.boundary);assert.equal(after.spots[0].id,first.id);assert.equal(after.spots[0].forRent,true);
 assert.equal(after.spots[0].angle,15);assert.ok(Math.abs(after.spots[0].x)<1e-7);
 assert.ok(Math.abs(after.spots[0].y-(-.25-10*span/560))<1e-7);
}));
test('adding to a full footprint never expands it and offers clear correction controls',()=>withPlanner(async()=>{
 const before=[...document.querySelectorAll('.dp-spot polygon')].map(e=>e.getAttribute('points'));
 await click(button('+ Add spot'));
 assert.equal(document.querySelectorAll('.dp-spot').length,4);
 assert.deepEqual([...document.querySelectorAll('.dp-spot polygon')].map(e=>e.getAttribute('points')),before);
 assert.match(document.querySelector('.dp-notice').textContent,/No additional full-size spot/);
 assert.ok(button('Done editing'));
}));
test('correcting driveway measurements retains existing physical spots and their rental choices',()=>withPlanner(async({dom})=>{
 const plan={...createExamplePlan(),source:'toronto',address:'100 Queen St W, Toronto',anchor:{lat:43.6534,lng:-79.384}};
 dom.window.localStorage.setItem('parkshare:driveway-picker-review:v1',JSON.stringify(plan));
 await click(button('Open saved layout'));await click(button('Adjust layout'));
 await change(field('Driveway width (m)'),'8');await change(field('Driveway length (m)'),'14');await click(button('Update grid'));
 await act(async()=>Simulate.change(field('These spots fit vehicles and allow safe access.'),{target:{checked:true}}));
 await click(button('Save layout'));
 const after=JSON.parse(JSON.parse(dom.window.localStorage.getItem('parkshare:driveway-picker-review:v2')).plan);
 assert.deepEqual(after.spots,plan.spots);assert.notDeepEqual(after.boundary,plan.boundary);
 assert.equal(document.querySelector('svg').getAttribute('data-fitted'),'true');
}));
