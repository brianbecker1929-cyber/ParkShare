import test from 'node:test';
import assert from 'node:assert/strict';
import {drivewayFromAnchors, fitDrivewayCamera, worldToScreen, screenToWorld, boundsForCameraImage, DRIVEWAY_TEMPLATE_ASPECT} from '../src/lib/drivewayCamera.js';

const close = (actual, expected, tolerance = 1e-7) => assert.ok(Math.abs(actual - expected) < tolerance, `${actual} should match ${expected}`);
const rotate = (point, bearing, offset = {x:0,y:0}) => {
  const a=bearing*Math.PI/180;
  return {x:offset.x+point.x*Math.cos(a)+point.y*Math.sin(a),y:offset.y-point.x*Math.sin(a)+point.y*Math.cos(a)};
};
const makeDriveway = (bearing=0, offset={x:0,y:0}) => drivewayFromAnchors(
  rotate({x:-3.25,y:-6},bearing,offset),rotate({x:3.25,y:-6},bearing,offset),rotate({x:0,y:6},bearing,offset));

test('three taps establish perpendicular driveway dimensions rather than a diagonal distance',()=>{
 const left={x:-3.25,y:-6},right={x:3.25,y:-6},garage={x:2,y:6};
 const frozen=[left,right,garage].map(Object.freeze),before=JSON.stringify(frozen);
 const result=drivewayFromAnchors(...frozen);
 close(result.width,6.5);close(result.length,12);close(result.angle,0);
 assert.deepEqual(result.centre,{x:0,y:0});
 assert.deepEqual(result.boundary,[{x:-3.25,y:-6},{x:3.25,y:-6},{x:3.25,y:6},{x:-3.25,y:6}]);
 assert.equal(JSON.stringify(frozen),before);
});
test('reversing entrance corners retains the same garage direction and corner ordering',()=>{
 const a=drivewayFromAnchors({x:-3.25,y:-6},{x:3.25,y:-6},{x:0,y:6});
 const b=drivewayFromAnchors({x:3.25,y:-6},{x:-3.25,y:-6},{x:0,y:6});
 close(b.angle,a.angle);close(b.width,a.width);close(b.length,a.length);
 b.boundary.forEach((p,i)=>{close(p.x,a.boundary[i].x);close(p.y,a.boundary[i].y);});
});
test('all compass directions and diagonal driveways retain measured dimensions',()=>{
 for(const angle of [0,37,90,180,270,359]){
  const result=makeDriveway(angle,{x:21,y:-13});
  close(result.angle,angle);close(result.width,6.5);close(result.length,12);
  close(result.centre.x,21);close(result.centre.y,-13);
  close(Math.hypot(result.boundary[1].x-result.boundary[0].x,result.boundary[1].y-result.boundary[0].y),6.5);
  close(Math.hypot(result.boundary[2].x-result.boundary[1].x,result.boundary[2].y-result.boundary[1].y),12);
 }
});
test('invalid, too-small, over-large and misplaced driveway taps do not invent a layout',()=>{
 for(const points of [
  [null,{x:3,y:0},{x:0,y:10}],
  [{x:0,y:0},{x:0,y:0},{x:0,y:10}],
  [{x:0,y:0},{x:'6',y:0},{x:0,y:10}],
  [{x:0,y:0},{x:NaN,y:0},{x:0,y:10}],
  [{x:0,y:0},{x:2.69,y:0},{x:1,y:10}],
  [{x:0,y:0},{x:25.01,y:0},{x:12,y:10}],
  [{x:0,y:0},{x:6,y:0},{x:3,y:5.49}],
  [{x:0,y:0},{x:6,y:0},{x:3,y:40.01}],
  [{x:0,y:0},{x:6,y:0},{x:100,y:10}],
  [{x:999,y:0},{x:1005,y:0},{x:1002,y:10}],
 ])assert.equal(drivewayFromAnchors(...points),null);
});
test('front and garage endpoints map to road-bottom and garage-top after automatic fitting',()=>{
 for(const bearing of [0,37,90,180,270]){
  const driveway=makeDriveway(bearing,{x:-20,y:17}),viewport={width:560,height:320};
  const camera=fitDrivewayCamera(driveway.boundary,{...viewport,angle:driveway.angle});
  const front={x:(driveway.boundary[0].x+driveway.boundary[1].x)/2,y:(driveway.boundary[0].y+driveway.boundary[1].y)/2};
  const back={x:(driveway.boundary[2].x+driveway.boundary[3].x)/2,y:(driveway.boundary[2].y+driveway.boundary[3].y)/2};
  const road=worldToScreen(front,camera,viewport),garage=worldToScreen(back,camera,viewport);
  close(road.x,garage.x);assert.ok(garage.y<road.y);
 }
});
test('automatic fit fills the template pavement at phone and desktop widths without clipping',()=>{
 for(const width of [280,390,560])for(const bearing of [0,37,90,180,270,359]){
  const height=320,driveway=makeDriveway(bearing),camera=fitDrivewayCamera(driveway.boundary,{width,height,angle:bearing});
  const artHeight=Math.min(height,width/DRIVEWAY_TEMPLATE_ASPECT),artWidth=artHeight*DRIVEWAY_TEMPLATE_ASPECT;
  const target={x:width/2-artWidth*.005,y:height/2-artHeight*.01,w:artWidth*.53*.95,h:artHeight*.66*.95};
  const corners=driveway.boundary.map(p=>worldToScreen(p,camera,{width,height}));
  for(const p of corners){assert.ok(p.x>=target.x-target.w/2-1e-6&&p.x<=target.x+target.w/2+1e-6);assert.ok(p.y>=target.y-target.h/2-1e-6&&p.y<=target.y+target.h/2+1e-6);}
  const minX=Math.min(...corners.map(p=>p.x)),maxX=Math.max(...corners.map(p=>p.x)),minY=Math.min(...corners.map(p=>p.y)),maxY=Math.max(...corners.map(p=>p.y));
  close((minX+maxX)/2,target.x);close((minY+maxY)/2,target.y);
  assert.ok(Math.abs(maxX-minX-target.w)<1e-6||Math.abs(maxY-minY-target.h)<1e-6,'fit must use the available pavement size');
 }
});
test('wide and short driveways keep their real shape while fitting the portrait template',()=>{
 const driveway=drivewayFromAnchors({x:-10,y:0},{x:10,y:0},{x:0,y:8});
 const camera=fitDrivewayCamera(driveway.boundary,{width:560,height:320,angle:0});
 const p=driveway.boundary.map(point=>worldToScreen(point,camera,{width:560,height:320}));
 close((p[1].x-p[0].x)/(p[0].y-p[3].y),20/8);
});
test('driveway framing centres and fills the larger phone and desktop area without stretching',()=>{
 for(const width of [280,390,560])for(const bearing of [0,37,90,180,270,359])for(const dimensions of [[6.5,12],[20,8]]){
  const [drivewayWidth,drivewayLength]=dimensions,offset={x:21,y:-13};
  const driveway=drivewayFromAnchors(
   rotate({x:-drivewayWidth/2,y:-drivewayLength/2},bearing,offset),
   rotate({x:drivewayWidth/2,y:-drivewayLength/2},bearing,offset),
   rotate({x:0,y:drivewayLength/2},bearing,offset));
  const viewport={width,height:320},camera=fitDrivewayCamera(driveway.boundary,{...viewport,angle:bearing,framing:'driveway'});
  close(camera.x,offset.x);close(camera.y,offset.y);
  const corners=driveway.boundary.map(p=>worldToScreen(p,camera,viewport));
  const minX=Math.min(...corners.map(p=>p.x)),maxX=Math.max(...corners.map(p=>p.x));
  const minY=Math.min(...corners.map(p=>p.y)),maxY=Math.max(...corners.map(p=>p.y));
  close((minX+maxX)/2,width/2);close((minY+maxY)/2,160);
  assert.ok(minX>=width*.06-1e-6&&maxX<=width*.94+1e-6);
  assert.ok(minY>=320*.09-1e-6&&maxY<=320*.91+1e-6);
  assert.ok(Math.abs(maxX-minX-width*.88)<1e-6||Math.abs(maxY-minY-320*.82)<1e-6);
  close((maxX-minX)/(maxY-minY),drivewayWidth/drivewayLength);
 }
});
test('larger driveway framing leaves the default and explicit template camera unchanged',()=>{
 const boundary=makeDriveway(37,{x:12,y:-6}).boundary,viewport={width:390,height:320,angle:37};
 const original=JSON.stringify(boundary);
 const defaultCamera=fitDrivewayCamera(boundary,viewport);
 assert.deepEqual(fitDrivewayCamera(boundary,{...viewport,framing:'template'}),defaultCamera);
 assert.ok(fitDrivewayCamera(boundary,{...viewport,framing:'driveway'}).span<defaultCamera.span);
 assert.equal(JSON.stringify(boundary),original);
 assert.equal(fitDrivewayCamera(boundary,{...viewport,framing:'unknown'}),null);
});
test('projection uses equal scale and perpendicular axes at every bearing',()=>{
 for(const bearing of [0,37,90,180,270]){
  const camera={x:12,y:-4,span:30,bearing},viewport={width:390,height:320};
  const centre=worldToScreen({x:12,y:-4},camera,viewport),east=worldToScreen({x:14,y:-4},camera,viewport),north=worldToScreen({x:12,y:-2},camera,viewport);
  const a={x:east.x-centre.x,y:east.y-centre.y},b={x:north.x-centre.x,y:north.y-centre.y};
  close(Math.hypot(a.x,a.y),26);close(Math.hypot(b.x,b.y),26);close(a.x*b.x+a.y*b.y,0);
 }
});
test('screen/world round trips preserve points before and after rotation and zoom',()=>{
 for(const bearing of [0,37,90,180,270,359])for(const span of [8,25,80]){
  const camera={x:12,y:-4,span,bearing},viewport={width:390,height:320};
  for(const point of [{x:12,y:-4},{x:18,y:6},{x:-9,y:-20}]){
   const result=screenToWorld(worldToScreen(point,camera,viewport),camera,viewport);
   close(result.x,point.x);close(result.y,point.y);
  }
 }
});
test('north-up image bounds cover all rotated screen corners with padding',()=>{
 for(const width of [280,560])for(const bearing of [0,37,45,90,180,270]){
  const viewport={width,height:320},camera=fitDrivewayCamera(makeDriveway(bearing).boundary,{...viewport,angle:bearing});
  const image=boundsForCameraImage(camera,viewport);
  assert.equal(image.aspect,1);close(image.x,camera.x);close(image.y,camera.y);
  close(image.bounds.east-image.bounds.west,image.bounds.north-image.bounds.south);
  for(const screen of [{x:0,y:0},{x:width,y:0},{x:width,y:320},{x:0,y:320}]){
   const p=screenToWorld(screen,camera,viewport);
   assert.ok(p.x>image.bounds.west&&p.x<image.bounds.east&&p.y>image.bounds.south&&p.y<image.bounds.north);
  }
 }
 const camera={x:0,y:0,span:35,bearing:45};
 assert.ok(boundsForCameraImage(camera,{width:560,height:320}).span>camera.span,'rotated wide viewport needs more than the unrotated source width');
});
test('camera helpers reject malformed or physically unusable inputs instead of returning NaN',()=>{
 const boundary=makeDriveway().boundary,camera={x:0,y:0,span:30,bearing:0},viewport={width:560,height:320};
 for(const options of [{width:0},{width:NaN},{width:560,height:0},{width:560,angle:Infinity}])assert.equal(fitDrivewayCamera(boundary,options),null);
 for(const polygon of [[],[{x:0,y:0}], [{x:0,y:0},{x:2,y:0},{x:2,y:2},{x:0,y:2}], [{x:0,y:0},{x:90,y:0},{x:90,y:10},{x:0,y:10}], [{x:0,y:0},{x:NaN,y:0},{x:5,y:10}]])assert.equal(fitDrivewayCamera(polygon,{width:560}),null);
 for(const invalid of [null,{...camera,span:0},{...camera,bearing:NaN},{...camera,x:Infinity}]){
  assert.equal(worldToScreen({x:0,y:0},invalid,viewport),null);
  assert.equal(screenToWorld({x:10,y:10},invalid,viewport),null);
  assert.equal(boundsForCameraImage(invalid,viewport),null);
 }
});
