import test from 'node:test';
import assert from 'node:assert/strict';
import {getDrivewayAerial, validPlannerAnchor, withinTorontoAerialExtent, searchDrivewayAddress, TORONTO_AERIAL_SERVICE} from '../src/lib/drivewayAerial.js';

test('aerial export uses Toronto imagery and true ground metres at Toronto latitude', () => {
  const anchor = {lat: 43.725, lng: -79.402};
  const result = getDrivewayAerial(anchor, {span: 40});
  assert.equal(result.available, true);
  assert.equal(result.url.startsWith(`${TORONTO_AERIAL_SERVICE}/export?`), true);
  const width = result.bbox[2] - result.bbox[0];
  assert.ok(Math.abs(width * Math.cos(anchor.lat * Math.PI / 180) - 40) < 0.000001);
  assert.ok(width > 55 && width < 56);
  assert.equal(new URL(result.url).searchParams.get('size'), '800,800');
  assert.match(result.attribution, /Open Government Licence/);
});
test('panning changes the view without moving its geometry reference', () => {
  const anchor = {lat: 43.725, lng: -79.402};
  const a = getDrivewayAerial(anchor, {span: 40});
  const b = getDrivewayAerial(anchor, {span: 40, x: 5, y: -5});
  const c = Math.cos(anchor.lat * Math.PI / 180);
  assert.ok(Math.abs((b.bbox[0] - a.bbox[0]) * c - 5) < 0.000001);
  assert.ok(Math.abs((b.bbox[1] - a.bbox[1]) * c + 5) < 0.000001);
  assert.deepEqual(anchor, {lat: 43.725, lng: -79.402});
});
test('invalid locations and scales use explicit manual fallback', () => {
  for (const anchor of [null, {lat: NaN, lng: -79.4}, {lat: '43.7', lng: -79.4}, {lat: 90, lng: 0}, {lat: 45.4215, lng: -75.6972}]) {
    assert.equal(withinTorontoAerialExtent(anchor), false);
    assert.equal(getDrivewayAerial(anchor).url, null);
    assert.equal(getDrivewayAerial(anchor).available, false);
  }
  const anchor = {lat: 43.725, lng: -79.402};
  for (const view of [{span: 0}, {span: Infinity}, {span: '40'}, {x: 201}, {y: NaN}]) assert.equal(getDrivewayAerial(anchor, view).available, false);
  assert.equal(validPlannerAnchor({lat: 43, lng: 181}), false);
});
test('address lookup is encoded and propagates cancellation without external client calls', async t => {
  const controller = new AbortController();
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls++;
    assert.equal(url, '/api/driveway-planner-address?q=100%20Queen%20St%20W');
    assert.equal(options.signal, controller.signal);
    return {ok: true, json: async () => ({results: [{label:'100 Queen St W',lat:43.6534,lng:-79.384}, {label:'Invalid',lat:NaN,lng:0}]})};
  });
  assert.equal((await searchDrivewayAddress('100 Queen St W', {signal:controller.signal})).length, 1);
  await assert.rejects(searchDrivewayAddress('x'), /Toronto street/);
  assert.equal(calls, 1);
});
test('address failure is shown instead of silently choosing an address', async t => {
  t.mock.method(globalThis, 'fetch', async () => ({ok:false,json:async()=>({error:'Address service is temporarily unavailable.'})}));
  await assert.rejects(searchDrivewayAddress('100 Queen St W'), /temporarily unavailable/);
});
test('wide 320px aerial panel keeps the same ground scale on both axes',()=>{
 const result=getDrivewayAerial({lat:43.725,lng:-79.402},{span:35,aspect:560/320});
 const [west,south,east,north]=result.bbox;
 assert.ok(Math.abs((east-west)/(north-south)-560/320)<1e-8);
 assert.ok(Math.abs((east-west)/560-(north-south)/320)<1e-8);
 assert.equal(new URL(result.url).searchParams.get('size'),'800,457');
 assert.equal(getDrivewayAerial({lat:43.725,lng:-79.402},{aspect:0}).available,false);
});
test('tight automatic fits and padded rotated exports remain bounded and supported',()=>{
 const anchor={lat:43.725,lng:-79.402};
 assert.equal(getDrivewayAerial(anchor,{span:8}).available,true);
 assert.equal(getDrivewayAerial(anchor,{span:180}).available,true);
 assert.equal(getDrivewayAerial(anchor,{span:3}).available,false);
 assert.equal(getDrivewayAerial(anchor,{span:251}).available,false);
});
