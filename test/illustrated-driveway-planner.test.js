import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {Simulate} from 'react-dom/test-utils';
import {JSDOM} from 'jsdom';
import {computeAccessibleName} from 'dom-accessibility-api';
import {build} from 'esbuild';
import {createExamplePlan} from '../src/lib/drivewayPlanner.js';

const built=await build({entryPoints:[new URL('../src/components/IllustratedDrivewayPlanner.jsx',import.meta.url).pathname],bundle:true,platform:'node',format:'cjs',packages:'external',write:false,metafile:true});
const module={exports:{}};new Function('require','module','exports',built.outputFiles[0].text)(createRequire(import.meta.url),module,module.exports);
const Planner=module.exports.default,KEY='parkshare:illustrated-driveway-review:v1';
const button=name=>[...document.querySelectorAll('button')].find(e=>computeAccessibleName(e)===name);
const field=name=>[...document.querySelectorAll('input')].find(e=>computeAccessibleName(e)===name);
const click=async e=>{assert.ok(e,'expected control');await act(async()=>Simulate.click(e));};
const change=async(e,value)=>{assert.ok(e,'expected input');await act(async()=>Simulate.change(e,{target:{value}}));};
async function withPlanner(run){
 const dom=new JSDOM('<!doctype html><body><div id="root"></div></body>',{url:'https://review.example.invalid/driveway-planner.html',pretendToBeVisual:true});
 const keys=['window','document','navigator','IS_REACT_ACT_ENVIRONMENT','fetch'],saved=new Map(keys.map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)])),calls=[];
 const values={window:dom.window,document:dom.window.document,navigator:dom.window.navigator,IS_REACT_ACT_ENVIRONMENT:true,fetch:(...args)=>{calls.push(args);throw Error('Illustrated layout must not call a network API');}};
 for(const [key,value]of Object.entries(values))Object.defineProperty(globalThis,key,{value,writable:true,configurable:true});
 dom.window.confirm=()=>true;const root=createRoot(document.getElementById('root'));
 try{await act(async()=>root.render(React.createElement(Planner)));await run({dom,calls});}
 finally{await act(async()=>root.unmount());dom.window.close();for(const [key,d]of saved){if(d)Object.defineProperty(globalThis,key,d);else delete globalThis[key];}}
}
async function confirmAndSave(dom){if(button('Done editing'))await click(button('Done editing'));await act(async()=>Simulate.change(field('These spots fit vehicles and allow safe access.'),{target:{checked:true}}));assert.equal(button('Save layout').disabled,false);await click(button('Save layout'));return JSON.parse(JSON.parse(dom.window.localStorage.getItem(KEY)).plan);}

test('illustrated review starts with original artwork, four Private spots and no aerial workflow',()=>withPlanner(async({calls})=>{
 assert.equal(document.querySelectorAll('.dp-spot').length,4);assert.match(document.querySelector('.dp-count').textContent,/0 of 4/);
 assert.equal(document.querySelector('svg image').getAttribute('href'),'/driveway-template.png');
 assert.equal(Boolean(field('Driveway address')),false);assert.equal(Boolean(button('Find address')),false);assert.equal(Boolean(button('Aerial photo')),false);
 assert.equal(Boolean(document.querySelector('.dp-spot-editor')),false);assert.equal(Boolean(document.querySelector('.dp-adjustments')),false);
 assert.deepEqual(calls,[]);assert.equal(button('Save layout').disabled,true);
 // Check selected (3px-stroke) borders against the actual pavement in the
 // 1065x1477 artwork, independently of the model's estimated outer boundary.
 const [a,b,c,d,e,f]=document.querySelector('.dp-driveway-illustration image').getAttribute('transform').slice(7,-1).split(' ').map(Number);
 assert.equal(b,0);assert.equal(c,0);
 const allPoints=[...document.querySelectorAll('.dp-spot polygon')].flatMap(el=>el.getAttribute('points').split(' ').map(pair=>{const [x,y]=pair.split(',').map(Number);return {x:(x-e)/a,y:(y-f)/d};}));
 for(const p of allPoints){assert.ok(p.x-1.5/a>250/1065&&p.x+1.5/a<814/1065,'box borders must stay inside the paved width');assert.ok(p.y-1.5/d>242/1477&&p.y+1.5/d<1164/1477,'box borders must clear the garage and sidewalk');}
 const centre={x:(Math.min(...allPoints.map(p=>p.x))+Math.max(...allPoints.map(p=>p.x)))/2,y:(Math.min(...allPoints.map(p=>p.y))+Math.max(...allPoints.map(p=>p.y)))/2};
 assert.ok(Math.abs(centre.x-532/1065)<.005&&Math.abs(centre.y-703/1477)<.005,'four spots must be centred in the visible driveway');
 const inputs=Object.keys(built.metafile.inputs).join('\n');assert.doesNotMatch(inputs,/drivewayAerial|DrivewayCleanView|src\/App\.jsx|supabase|stripe|google-maps|_host-listing|_guest-booking/i);
}));
test('direct taps, labelled controls and keyboard activation keep the simple rental choice',()=>withPlanner(async()=>{
 await click(document.querySelector('.dp-spot'));assert.equal(button('Toggle spot A').getAttribute('aria-pressed'),'true');
 await click(button('Toggle spot A'));assert.equal(button('Toggle spot A').getAttribute('aria-pressed'),'false');
 await act(async()=>Simulate.keyDown(document.querySelector('.dp-spot'),{key:'Enter'}));assert.match(document.querySelector('.dp-count').textContent,/1 of 4/);
}));
test('add and remove retain surviving letters and choices without overwriting earlier drafts',()=>withPlanner(async({dom})=>{
 dom.window.localStorage.setItem('parkshare:driveway-picker-review:v2','original aerial draft');
 await click(button('Toggle spot C'));await click(button('Edit spots'));await click(button('Remove spot'));
 assert.equal(Boolean(button('Toggle spot A')),false);assert.ok(button('Toggle spot B'));assert.ok(button('Toggle spot D'));
 await click(button('+ Add spot'));assert.equal(button('Toggle spot E').getAttribute('aria-pressed'),'false');
 const after=await confirmAndSave(dom);assert.deepEqual(after.spots.map(s=>s.id),['space-2','space-3','space-4','space-5']);
 assert.equal(after.spots.find(s=>s.id==='space-3').forRent,true);assert.equal(dom.window.localStorage.getItem('parkshare:driveway-picker-review:v2'),'original aerial draft');
}));
test('resizing refits the artwork while keeping physical spots and allowing additions',()=>withPlanner(async({dom})=>{
 await click(button('Toggle spot C'));const before=await confirmAndSave(dom);
 const transform=document.querySelector('.dp-driveway-illustration image')?.getAttribute('transform');
 await click(button('Adjust layout'));await change(field('Driveway width (m)'),'12');await change(field('Driveway length (m)'),'18');await click(button('Update driveway size'));
 const resized=await confirmAndSave(dom);assert.deepEqual(resized.spots,before.spots);assert.notDeepEqual(resized.boundary,before.boundary);
 assert.notEqual(document.querySelector('.dp-driveway-illustration image')?.getAttribute('transform'),transform);
 await click(button('+ Add spot'));assert.ok(button('Toggle spot E'));assert.equal(button('Toggle spot E').getAttribute('aria-pressed'),'false');
 const added=await confirmAndSave(dom);assert.deepEqual(added.spots.slice(0,4),before.spots);
}));
test('individual move, turn and cancelled drag preserve the illustration and identities',()=>withPlanner(async({dom})=>{
 const base=createExamplePlan(),spot={...base.spots[0],x:0,y:0,forRent:true},plan={...base,spots:[spot]};
 dom.window.localStorage.setItem(KEY,JSON.stringify({version:1,plan:JSON.stringify(plan)}));await click(button('Open saved layout'));await click(button('Edit spots'));
 await click(button('Move selected spot right'));await click(button('Turn right'));
 const svg=document.querySelector('svg');svg.getBoundingClientRect=()=>({left:0,top:0,width:560,height:320});
 const before=document.querySelector('.dp-spot polygon').getAttribute('points'),background=document.querySelector('.dp-driveway-illustration image')?.getAttribute('transform');
 await act(async()=>Simulate.pointerDown(document.querySelector('.dp-spot'),{button:0,pointerId:1,clientX:280,clientY:160}));
 await act(async()=>Simulate.pointerMove(svg,{pointerId:1,clientX:290,clientY:160}));await act(async()=>Simulate.pointerCancel(svg,{pointerId:1}));
 assert.equal(document.querySelector('.dp-spot polygon').getAttribute('points'),before);assert.equal(document.querySelector('.dp-driveway-illustration image')?.getAttribute('transform'),background);
 const after=await confirmAndSave(dom);assert.deepEqual(after.boundary,plan.boundary);assert.equal(after.spots[0].id,spot.id);assert.equal(after.spots[0].forRent,true);assert.equal(after.spots[0].angle,15);assert.equal(after.spots[0].x,.25);
}));
test('finishing a drag never swallows the next rental-choice tap',()=>withPlanner(async()=>{
 await click(button('Edit spots'));const svg=document.querySelector('svg');svg.getBoundingClientRect=()=>({left:0,top:0,width:560,height:320});
 await act(async()=>Simulate.pointerDown(document.querySelector('.dp-spot'),{button:0,pointerId:2,clientX:280,clientY:160}));
 await act(async()=>Simulate.pointerMove(svg,{pointerId:2,clientX:283,clientY:160}));await act(async()=>Simulate.pointerUp(svg,{pointerId:2}));
 await click(button('Done editing'));await click(document.querySelector('.dp-spot'));assert.equal(button('Toggle spot A').getAttribute('aria-pressed'),'true');
}));
test('full, too-small and invalid sizes never silently grow or shrink existing spots',()=>withPlanner(async()=>{
 const before=[...document.querySelectorAll('.dp-spot polygon')].map(e=>e.getAttribute('points'));
 await click(button('+ Add spot'));assert.equal(document.querySelectorAll('.dp-spot').length,4);assert.match(document.querySelector('.dp-notice').textContent,/No additional full-size spot/);
 await change(field('Driveway width (m)'),'1');await click(button('Update driveway size'));assert.match(document.querySelector('.dp-notice').textContent,/2.7–25 m/);
 assert.deepEqual([...document.querySelectorAll('.dp-spot polygon')].map(e=>e.getAttribute('points')),before);
 await change(field('Driveway width (m)'),'2.7');await click(button('Update driveway size'));assert.match(document.querySelector('[role="alert"]').textContent,/beyond/);assert.equal(button('Save layout').disabled,true);
}));
test('save and reopen restore choices and reject wrong or inaccessible drafts',()=>withPlanner(async({dom})=>{
 await click(button('Toggle spot B'));const saved=await confirmAndSave(dom);await click(button('Toggle spot C'));await click(button('Open saved layout'));
 assert.match(document.querySelector('.dp-count').textContent,/1 of 4/);assert.equal(field('These spots fit vehicles and allow safe access.').checked,false);
 assert.equal(button('Toggle spot B').getAttribute('aria-pressed'),'true');
 dom.window.localStorage.setItem(KEY,JSON.stringify({version:1,plan:JSON.stringify({...saved,source:'toronto'})}));await click(button('Open saved layout'));assert.match(document.querySelector('.dp-notice').textContent,/could not be opened/);
 Object.defineProperty(dom.window,'localStorage',{get(){throw Error('blocked');},configurable:true});await click(button('Open saved layout'));assert.match(document.querySelector('.dp-notice').textContent,/could not be opened/);
}));
test('automatic fitting follows viewport changes and Fit layout restores manual zoom',()=>withPlanner(async({dom})=>{
 const svg=document.querySelector('svg');let width=280;svg.getBoundingClientRect=()=>({left:0,top:0,width,height:320});await act(async()=>dom.window.dispatchEvent(new dom.window.Event('resize')));
 const before=Number(svg.getAttribute('data-view-span'));width=800;await act(async()=>dom.window.dispatchEvent(new dom.window.Event('resize')));
 assert.ok(Number(svg.getAttribute('data-view-span'))>before*2);assert.equal(svg.getAttribute('data-fitted'),'true');
 await click(button('Zoom in'));assert.equal(svg.getAttribute('data-fitted'),'false');await click(button('Fit layout'));assert.equal(svg.getAttribute('data-fitted'),'true');
}));
