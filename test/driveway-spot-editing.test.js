import test from 'node:test';
import assert from 'node:assert/strict';
import {createExamplePlan, addSpace, removeSpace, addSuggestedSpace, tryUpdateSpace, validatePlan, spotCorners, pointInPolygon, MAX_PLANNER_SPOTS} from '../src/lib/drivewayPlanner.js';

const rectangle = (left, bottom, right, top) => [{x:left,y:bottom},{x:right,y:bottom},{x:right,y:top},{x:left,y:top}];
const draft = boundary => ({...createExamplePlan(), boundary:boundary || rectangle(-10,-10,10,10), spots:[], nextSpot:1});

test('adding a suggested spot uses only marked ground and starts Private', () => {
  const input = draft(rectangle(-1.35,-2.75,1.35,2.75)), before = structuredClone(input);
  const result = addSuggestedSpace(input);
  assert.equal(result.changed,true);
  assert.equal(result.spot.id,'space-1');
  assert.equal(result.spot.forRent,false);
  assert.equal(result.plan.confirmed,false);
  assert.ok(spotCorners(result.spot).every(p=>pointInPolygon(p,input.boundary)));
  assert.deepEqual(input,before);
  assert.deepEqual(validatePlan(result.plan).issues,['Select at least one space to offer for rent.']);
});
test('a full marked driveway cannot gain a spot through shrinking or outline expansion', () => {
  const input = createExamplePlan(), before = structuredClone(input);
  const result = addSuggestedSpace(input);
  assert.equal(result.changed,false);
  assert.match(result.reason,/No additional full-size spot/);
  assert.deepEqual(result.plan,before);
  assert.deepEqual(input,before);
});
test('adding fills a removed bay without moving or renumbering existing choices', () => {
  const input = removeSpace(createExamplePlan(),'space-2'), before = structuredClone(input);
  const result = addSuggestedSpace(input);
  assert.equal(result.changed,true);
  assert.equal(result.spot.id,'space-5');
  assert.equal(result.spot.forRent,false);
  assert.deepEqual(result.plan.spots.slice(0,-1),before.spots);
  assert.deepEqual(result.plan.boundary,before.boundary);
  assert.deepEqual(validatePlan(result.plan).spotIssues,{});
});
test('private spots and keep-clear areas both occupy ground for new suggestions', () => {
  const boundary = rectangle(0,0,6,12);
  let input = draft(boundary);
  input = addSpace(input,{x:1.35,y:9.25,forRent:false});
  input.exclusions = [rectangle(3,6,6,12)];
  const result = addSuggestedSpace(input);
  assert.equal(result.changed,true);
  assert.ok(result.spot.y < 6);
  assert.deepEqual(validatePlan(result.plan).spotIssues,{});
  assert.equal(result.plan.spots[0].forRent,false);
});
test('rotated suggested spaces retain real dimensions and fit the rotated boundary', () => {
  const angle = 35, a = angle*Math.PI/180;
  const boundary = rectangle(-3.25,-6,3.25,6).map(p=>({x:p.x*Math.cos(a)+p.y*Math.sin(a),y:-p.x*Math.sin(a)+p.y*Math.cos(a)}));
  const input = draft(boundary);
  const result = addSuggestedSpace(input,{angle});
  assert.equal(result.changed,true);
  assert.equal(result.spot.angle,angle);
  assert.equal(result.spot.width,2.7);
  assert.equal(result.spot.length,5.5);
  assert.deepEqual(validatePlan(result.plan).spotIssues,{});
});
test('adding does not invent capacity on missing, too-small or crossed ground', () => {
  for (const boundary of [[],rectangle(0,0,2,4),[{x:-4,y:-4},{x:4,y:4},{x:-4,y:4},{x:4,y:-4}]]) {
    const input = draft(boundary), result = addSuggestedSpace(input);
    assert.equal(result.changed,false);
    assert.equal(result.plan.spots.length,0);
    assert.equal(result.plan.nextSpot,input.nextSpot);
  }
});
test('invalid new dimensions and the eight-spot limit fail without consuming an ID', () => {
  for (const options of [{width:1.7},{length:8.1},{angle:NaN},{width:Infinity},null]) {
    const input = draft(), result = addSuggestedSpace(input,options);
    assert.equal(result.changed,false);
    assert.equal(result.plan.nextSpot,1);
  }
  let input = draft(rectangle(-20,-20,20,20));
  for (let i=0;i<MAX_PLANNER_SPOTS;i++) input=addSuggestedSpace(input).plan;
  assert.equal(input.spots.length,MAX_PLANNER_SPOTS);
  const result = addSuggestedSpace(input);
  assert.equal(result.changed,false);
  assert.match(result.reason,/up to 8/);
  assert.equal(result.plan.nextSpot,input.nextSpot);
});
test('moving and rotating one spot preserve identities and all rental choices', () => {
  const input = {...addSpace(draft(),{x:0,y:0,forRent:false}),confirmed:true}, before=structuredClone(input);
  const result = tryUpdateSpace(input,'space-1',{x:2,y:1,angle:90,id:'space-9',label:'9'});
  assert.equal(result.changed,true);
  assert.equal(result.spot.id,'space-1');
  assert.equal(result.spot.label,'1');
  assert.equal(result.spot.forRent,false);
  assert.equal(result.plan.confirmed,false);
  assert.deepEqual(input,before);
  assert.deepEqual(validatePlan(result.plan).spotIssues,{});
});
test('geometry edits reject outside, overlapping and keep-clear placements', () => {
  const input = createExamplePlan();
  for (const patch of [{x:-10},{x:input.spots[1].x,y:input.spots[1].y},{width:1.7},{x:Infinity},{angle:NaN}]) {
    const result = tryUpdateSpace(input,'space-1',patch);
    assert.equal(result.changed,false);
    assert.ok(result.reason);
    assert.deepEqual(result.plan.spots,input.spots);
  }
  const kept = addSpace({...draft(),exclusions:[rectangle(4,-4,8,4)]},{x:0,y:0});
  const result = tryUpdateSpace(kept,'space-1',{x:5});
  assert.equal(result.changed,false);
  assert.match(result.reason,/keep-clear/);
});
test('all-Private layouts remain editable and unrelated bad spots can be corrected individually', () => {
  let input = addSpace(draft(),{x:0,y:0,forRent:false});
  input = addSpace(input,{x:30,y:0,forRent:false});
  const first = tryUpdateSpace(input,'space-1',{x:-4});
  assert.equal(first.changed,true,'an unrelated invalid spot must not block correction');
  const second = tryUpdateSpace(first.plan,'space-2',{x:4});
  assert.equal(second.changed,true);
  assert.deepEqual(validatePlan(second.plan).issues,['Select at least one space to offer for rent.']);
});
test('a no-op or missing spot is unchanged and does not clear confirmation', () => {
  const input = {...createExamplePlan(),confirmed:true};
  const same = tryUpdateSpace(input,'space-1',{x:input.spots[0].x});
  assert.equal(same.changed,false);
  assert.equal(same.plan.confirmed,true);
  const missing = tryUpdateSpace(input,'space-88',{x:0});
  assert.equal(missing.changed,false);
  assert.equal(missing.plan.confirmed,true);
});
