import test from 'node:test';
import assert from 'node:assert/strict';
import {createExamplePlan, spotCorners, pointInPolygon, validatePlan, generateSpaces, addSpace, updateSpace, removeSpace, serializePlan, parsePlan, MAX_PLANNER_SPOTS} from '../src/lib/drivewayPlanner.js';
const rectangle = (left, bottom, right, top) => [{x:left,y:bottom},{x:right,y:bottom},{x:right,y:top},{x:left,y:top}];
const base = () => ({...createExamplePlan(),boundary:rectangle(-10,-10,10,10),spots:[],nextSpot:1});
const withSpot = (plan = base(), options = {}) => addSpace(plan, {x:0,y:0,...options});
const close = (a,b) => assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);

test('example has measured footprint and four spaces, two rentable and two private', () => {
  const plan = createExamplePlan();
  assert.equal(plan.source,'illustration');
  assert.equal(plan.anchor,null);
  assert.equal(plan.spots.length,4);
  assert.equal(plan.spots.filter(s=>s.forRent).length,2);
  assert.ok(plan.spots.filter(s=>s.forRent).every(s=>s.y<0), 'Rentable example spaces face the road, ahead of the private rear spaces.');
  assert.equal(validatePlan(plan).valid,true);
  assert.equal(plan.confirmed,false);
});
test('angle is clockwise from north and retains physical size', () => {
  const corners = spotCorners({x:10,y:20,width:2,length:6,angle:90});
  close(Math.max(...corners.map(p=>p.x))-Math.min(...corners.map(p=>p.x)),6);
  close(Math.max(...corners.map(p=>p.y))-Math.min(...corners.map(p=>p.y)),2);
  const diagonal = spotCorners({x:0,y:0,width:2,length:6,angle:45});
  close(Math.hypot(diagonal[1].x-diagonal[0].x,diagonal[1].y-diagonal[0].y),2);
  close(Math.hypot(diagonal[2].x-diagonal[1].x,diagonal[2].y-diagonal[1].y),6);
});
test('boundary edges are included and outside points are excluded', () => {
  const polygon=rectangle(-3,-3,3,3);
  assert.equal(pointInPolygon({x:3,y:0},polygon),true);
  assert.equal(pointInPolygon({x:3.01,y:0},polygon),false);
  assert.equal(pointInPolygon({x:0,y:0},[]),false);
});
test('space exactly fits boundary while a slightly oversized rectangle fails', () => {
  const exact=withSpot({...base(),boundary:rectangle(-1.35,-2.75,1.35,2.75)});
  assert.equal(validatePlan(exact).valid,true);
  assert.match(validatePlan(updateSpace(exact,'space-1',{x:0.01})).issues.join(' '),/beyond/);
});
test('concave indentation cannot be bridged by a space whose four corners are inside', () => {
  const boundary=[{x:-4,y:-4},{x:4,y:-4},{x:4,y:4},{x:0.3,y:4},{x:0.3,y:0},{x:-0.3,y:0},{x:-0.3,y:4},{x:-4,y:4}];
  const plan=withSpot({...base(),boundary},{width:2.7,length:5.5});
  assert.ok(spotCorners(plan.spots[0]).every(p=>pointInPolygon(p,boundary)));
  assert.match(validatePlan(plan).issues.join(' '),/beyond/);
});
test('boundary crossing through a concave vertex is detected', () => {
  const boundary=[{x:-4,y:-4},{x:4,y:-4},{x:4,y:4},{x:1,y:4},{x:0,y:0},{x:-1,y:4},{x:-4,y:4}];
  const plan=withSpot({...base(),boundary},{width:2.7,length:5.5});
  assert.equal(validatePlan(plan).valid,false);
});
test('crossed and degenerate boundaries do not produce an accepted layout', () => {
  for(const boundary of [[{x:-4,y:-4},{x:4,y:4},{x:-4,y:4},{x:4,y:-4}],rectangle(0,0,0,8)]){
    assert.equal(validatePlan(withSpot({...base(),boundary})).valid,false);
    assert.equal(generateSpaces({...base(),boundary}).spots.length,0);
  }
});
test('keep-clear collision is detected for contained, crossing and coincident areas', () => {
  for(const exclusion of [rectangle(-0.5,-0.5,0.5,0.5),rectangle(-4,-0.2,4,0.2),rectangle(-1.35,-2.75,1.35,2.75)]){
    const plan=withSpot({...base(),exclusions:[exclusion]});
    assert.match(validatePlan(plan).spotIssues['space-1'].join(' '),/keep-clear/);
  }
});
test('concave keep-clear zone can be respected without rejecting its empty notch', () => {
  const exclusion=[{x:-4,y:-4},{x:4,y:-4},{x:4,y:4},{x:2,y:4},{x:2,y:-3},{x:-2,y:-3},{x:-2,y:4},{x:-4,y:4}];
  const plan=withSpot({...base(),exclusions:[exclusion]});
  assert.equal(validatePlan(plan).valid,true);
});
test('private spaces are physical obstacles and overlap errors identify both spaces', () => {
  let plan=withSpot();
  plan=addSpace(plan,{x:1,y:0,forRent:false});
  const result=validatePlan(plan);
  assert.match(result.spotIssues['space-1'].join(' '),/space 2/);
  assert.match(result.spotIssues['space-2'].join(' '),/space 1/);
});
test('exact shared edges are allowed, including at an exclusion boundary', () => {
  let plan=withSpot({...base(),exclusions:[rectangle(-4,-8,4,-2.75)]});
  plan=addSpace(plan,{x:2.7,y:0});
  assert.equal(validatePlan(plan).valid,true);
});
test('rotated overlaps are detected even when all corners lie outside the other space', () => {
  let plan=withSpot(base(),{width:2,length:8});
  plan=addSpace(plan,{x:0,y:0,width:2,length:8,angle:90});
  assert.equal(validatePlan(plan).valid,false);
  assert.match(validatePlan(plan).issues.join(' '),/Overlaps space/);
});
test('suggestions fit a measured rectangle and avoid keep-clear zones', () => {
  const plan={...base(),boundary:rectangle(0,0,6,12),exclusions:[rectangle(0,0,2.7,6)]};
  const generated=generateSpaces(plan);
  assert.equal(generated.spots.length,3);
  assert.equal(validatePlan(generated).valid,true);
  assert.ok(generated.spots.every(s=>spotCorners(s).every(p=>pointInPolygon(p,plan.boundary))));
});
test('rotated driveway and grid preserve fit and report no overlap', () => {
  const a=30*Math.PI/180;
  const boundary=rectangle(-3,-6,3,6).map(p=>({x:p.x*Math.cos(a)+p.y*Math.sin(a),y:-p.x*Math.sin(a)+p.y*Math.cos(a)}));
  const generated=generateSpaces({...base(),boundary},{angle:30});
  assert.equal(generated.spots.length,4);
  assert.equal(validatePlan(generated).valid,true);
});
test('generator is bounded at eight and never invents a fit for small or invalid footprints', () => {
  assert.equal(generateSpaces({...base(),boundary:rectangle(-40,-40,40,40)}).spots.length,MAX_PLANNER_SPOTS);
  assert.equal(generateSpaces({...base(),boundary:rectangle(0,0,2,3)}).spots.length,0);
  assert.equal(generateSpaces(base(),{width:NaN}).spots.length,0);
  assert.equal(generateSpaces({...base(),boundary:rectangle(0,0,81,20)}).spots.length,0);
});
test('IDs survive editing and removal, and are not reused by addition or regeneration', () => {
  const original=createExamplePlan(), removed=removeSpace(original,'space-2');
  assert.deepEqual(removed.spots.map(s=>s.id),['space-1','space-3','space-4']);
  const added=addSpace(removed,{x:0,y:0});
  assert.equal(added.spots.at(-1).id,'space-5');
  const regenerated=generateSpaces(added);
  assert.equal(regenerated.spots[0].id,'space-6');
  const updated=updateSpace(added,'space-3',{id:'space-100',label:'100',forRent:true});
  assert.equal(updated.spots.find(s=>s.label==='3').id,'space-3');
});
test('model operations do not mutate input and all edits clear confirmation', () => {
  const input={...createExamplePlan(),confirmed:true}, before=structuredClone(input);
  for(const updated of [updateSpace(input,'space-1',{forRent:false}),removeSpace(input,'space-2'),addSpace(input),generateSpaces(input)]) assert.equal(updated.confirmed,false);
  assert.deepEqual(input,before);
});
test('invalid dimensions and all-private plans cannot be confirmed as a rentable layout', () => {
  assert.equal(validatePlan(withSpot(base(),{width:1.7})).valid,false);
  assert.equal(validatePlan(withSpot(base(),{length:8.1})).valid,false);
  assert.match(validatePlan(withSpot(base(),{forRent:false})).issues.join(' '),/offer for rent/);
  assert.equal(validatePlan({...withSpot(),confirmed:false}).valid,true);
});
test('draft round-trip is versioned, strips unrelated fields and preserves stable IDs', () => {
  const plan={...createExamplePlan(),source:'toronto',address:'123 Example Street',anchor:{lat:43.7,lng:-79.4},confirmed:true,credential:'never retain'};
  const roundTrip=parsePlan(serializePlan(plan));
  assert.equal(roundTrip.confirmed,true);
  assert.equal(roundTrip.credential,undefined);
  assert.deepEqual(roundTrip.spots,plan.spots);
  assert.deepEqual(roundTrip.anchor,{lat:43.7,lng:-79.4});
});
test('invalid geometry may be saved for editing, but stale confirmation is removed', () => {
  const plan={...withSpot(base(),{x:20}),confirmed:true};
  const restored=parsePlan(serializePlan(plan));
  assert.equal(restored.spots[0].x,20);
  assert.equal(restored.confirmed,false);
});
test('malformed, oversized, nonfinite or duplicate-identity drafts fail safely', () => {
  const valid=createExamplePlan();
  const cases=[{...valid,version:2},{...valid,anchor:{lat:100,lng:0}},{...valid,spots:[valid.spots[0],valid.spots[0]]},{...valid,nextSpot:1},{...valid,spots:[{...valid.spots[0],forRent:'yes'}]},{...valid,boundary:Array.from({length:25},()=>({x:0,y:0}))},{...valid,source:'google'},{...valid,address:'x'.repeat(501)}];
  for(const input of cases) {assert.equal(parsePlan(JSON.stringify(input)),null);assert.throws(()=>serializePlan(input));}
  assert.equal(parsePlan('x'.repeat(100001)),null);
  assert.equal(parsePlan('{'),null);
  assert.equal(parsePlan(null),null);
  assert.equal(validatePlan({...valid,spots:[{...valid.spots[0],x:Infinity}]}).valid,false);
});
test('unsafe numeric edits cannot poison subsequent draft editing', () => {
  const plan=updateSpace(withSpot(),'space-1',{x:Infinity,width:1e200,angle:NaN});
  assert.ok(parsePlan(serializePlan(plan)));
  assert.equal(addSpace(plan).spots.length,2);
  assert.equal(addSpace(withSpot(),{width:1e200}).spots[1].width,2.7);
});
