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
 await change(field('Turn the layout'),'30');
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
test('real address starts with no invented spaces; two taps generate an unselected grid',()=>withPlanner(async({calls})=>{
 await change(field('Driveway address'),'100 Queen St W');
 await act(async()=>Simulate.submit(document.querySelector('form')));
 await click(document.querySelector('.dp-search-results button'));
 assert.equal(document.querySelectorAll('.dp-spot-chips button').length,0);
 await act(async()=>Simulate.load(document.querySelector('svg image')));
 const svg=document.querySelector('svg');svg.getBoundingClientRect=()=>({left:0,top:0,width:560,height:320});
 await act(async()=>Simulate.click(svg,{clientX:180,clientY:40}));
 assert.equal(document.querySelectorAll('.dp-spot-chips button').length,0);
 await act(async()=>Simulate.click(svg,{clientX:380,clientY:280}));
 assert.equal(document.querySelectorAll('.dp-spot-chips button').length,8);
 assert.equal(document.querySelectorAll('.dp-spot-chips .is-rentable').length,0);
 await click(button('Toggle spot A'));
 assert.match(document.querySelector('.dp-count').textContent,/1 of 8/);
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
