import React, {useEffect, useMemo, useRef, useState} from 'react';
import {createExamplePlan, spotCorners, validatePlan, generateSpaces, updateSpace, removeSpace, addSuggestedSpace, tryUpdateSpace, serializePlan, parsePlan} from '../lib/drivewayPlanner.js';
import {getDrivewayAerial, searchDrivewayAddress} from '../lib/drivewayAerial.js';
import {drivewayFromAnchors, fitDrivewayCamera, worldToScreen, screenToWorld, boundsForCameraImage} from '../lib/drivewayCamera.js';
import DrivewayCleanView from './DrivewayCleanView.jsx';

const DRAFT_KEY = 'parkshare:driveway-picker-review:v2';
const LEGACY_DRAFT_KEY = 'parkshare:driveway-picker-review:v1';
const HEIGHT = 320;
const round = value => Math.round(value * 100) / 100;
const labelFor = index => {let value=index+1,label='';while(value>0){value--;label=String.fromCharCode(65+value%26)+label;value=Math.floor(value/26);}return label;};
const spotLabel = spot => labelFor(Number(spot.label)-1);
const emptyPlan = (address, anchor, source) => ({version:1, source, address, anchor, boundary:[], exclusions:[], spots:[], nextSpot:1, confirmed:false});
const centreOf = points => points.length ? {x:points.reduce((n,p)=>n+p.x,0)/points.length,y:points.reduce((n,p)=>n+p.y,0)/points.length} : {x:0,y:0};
function movePlan(plan, dx, dy, degrees = 0) {
  const centre = centreOf(plan.boundary), a = degrees * Math.PI / 180;
  const move = p => ({x:centre.x+(p.x-centre.x)*Math.cos(a)+(p.y-centre.y)*Math.sin(a)+dx, y:centre.y-(p.x-centre.x)*Math.sin(a)+(p.y-centre.y)*Math.cos(a)+dy});
  return {...plan, confirmed:false, boundary:plan.boundary.map(move), exclusions:plan.exclusions.map(poly=>poly.map(move)), spots:plan.spots.map(s=>({...s,...move(s),angle:(s.angle+degrees+360)%360}))};
}

export default function DrivewayPlanner() {
  const [plan,setPlan]=useState(createExamplePlan);
  const [query,setQuery]=useState(''),[results,setResults]=useState([]),[searching,setSearching]=useState(false),[error,setError]=useState('');
  const [notice,setNotice]=useState('Tap a spot to switch between For rent and Private.');
  const [adjusting,setAdjusting]=useState(false),[drawing,setDrawing]=useState(false),[marks,setMarks]=useState([]),[hover,setHover]=useState(null);
  const [editingSpots,setEditingSpots]=useState(false),[selectedId,setSelectedId]=useState(null),[cleanView,setCleanView]=useState(false);
  const [view,setView]=useState({x:0,y:0,span:null,bearing:0,fit:false}),[canvasWidth,setCanvasWidth]=useState(560);
  const [size,setSize]=useState({width:'6.5',length:'12'});
  const [imageState,setImageState]=useState('loading'),[imageAttempt,setImageAttempt]=useState(0),[manual,setManual]=useState(false),[dirty,setDirty]=useState(false);
  const frame=useRef(null),svg=useRef(null),request=useRef({id:0,controller:null}),drag=useRef(null),skipClick=useRef(false);
  const viewport={width:canvasWidth,height:HEIGHT};
  const bearing=view.bearing??plan.spots[0]?.angle??0;
  const fitted=useMemo(()=>view.fit?fitDrivewayCamera(plan.boundary,{...viewport,angle:bearing,framing:plan.source==='toronto'?'driveway':'template'}):null,[view.fit,plan.boundary,bearing,canvasWidth,plan.source]);
  const camera=fitted||{x:view.x??0,y:view.y??0,span:view.span??(plan.source==='toronto'?60:canvasWidth/16),bearing};
  const span=camera.span,scale=canvasWidth/span;
  const imageBounds=boundsForCameraImage(camera,viewport);
  const aerial=useMemo(()=>getDrivewayAerial(plan.anchor,imageBounds||{span:0}),[plan.anchor,imageBounds?.x,imageBounds?.y,imageBounds?.span]);
  const imageSide=(imageBounds?.span||span)*scale;
  const showImage=plan.source==='toronto'&&aerial.available&&!manual&&!cleanView&&imageState!=='error';
  const showDrawing=plan.source==='toronto'&&plan.boundary.length>=3&&!showImage;
  const selectedSpot=plan.spots.find(s=>s.id===selectedId)||null;
  const drivewayBearing=plan.boundary.length===4?((Math.atan2(plan.boundary[2].x+plan.boundary[3].x-plan.boundary[0].x-plan.boundary[1].x,plan.boundary[2].y+plan.boundary[3].y-plan.boundary[0].y-plan.boundary[1].y)*180/Math.PI)+360)%360:bearing;
  const validation=useMemo(()=>validatePlan(plan),[plan]);
  const rented=plan.spots.filter(s=>s.forRent).length;
  const geometryIssues=validation.issues.filter(issue=>!issue.startsWith('Select at least one space'));
  const canSave=validation.valid&&plan.confirmed&&!drawing&&!editingSpots;
  const screen=p=>worldToScreen(p,camera,viewport)||{x:-1000,y:-1000};
  const path=points=>points.map(p=>{const s=screen(p);return `${s.x},${s.y}`;}).join(' ');
  const first=marks[0]||null;
  useEffect(()=>{
    const measure=()=>{const width=svg.current?.getBoundingClientRect().width;if(width>0)setCanvasWidth(width);};
    measure();const observer=typeof ResizeObserver==='function'?new ResizeObserver(measure):null;observer?.observe(frame.current);
    window.addEventListener('resize',measure);return()=>{observer?.disconnect();window.removeEventListener('resize',measure);};
  },[]);
  useEffect(()=>()=>{request.current.id++;request.current.controller?.abort();},[]);
  useEffect(()=>{if(cleanView)return;setImageState('loading');if(!aerial.url||manual||plan.source!=='toronto')return;
    const timer=setTimeout(()=>setImageState(s=>s==='loading'?'error':s),15000);return()=>clearTimeout(timer);
  },[aerial.url,manual,plan.source,imageAttempt,cleanView]);
  useEffect(()=>{if(imageState==='error'){setPlan(p=>({...p,confirmed:false}));setDrawing(false);setMarks([]);setNotice('Aerial photo unavailable. Your layout is kept; try the aerial view again.');}},[imageState]);
  function cancelSearch(){request.current.id++;request.current.controller?.abort();setSearching(false);setResults([]);setError('');}
  function change(next,message){setPlan(p=>({...((typeof next==='function')?next(p):next),confirmed:false}));setDirty(true);if(message)setNotice(message);}
  function canReplace(){return !dirty||window.confirm('Replace this unsaved layout?');}
  async function find(event){event.preventDefault();if(searching||query.trim().length<4)return;
    request.current.controller?.abort();const controller=new AbortController(),id=++request.current.id;request.current.controller=controller;
    setSearching(true);setError('');setResults([]);
    try{const matches=await searchDrivewayAddress(query.trim(),{signal:controller.signal});if(controller.signal.aborted||id!==request.current.id)return;setResults(matches);if(!matches.length)setError('No matching Toronto address. Try the street number and street name only.');}
    catch(e){if(!controller.signal.aborted&&id===request.current.id)setError(e.message||'Address search is unavailable.');}
    finally{if(id===request.current.id)setSearching(false);}
  }
  function choose(result){if(!canReplace())return;cancelSearch();const anchor={lat:result.lat,lng:result.lng};
    setPlan(emptyPlan(result.label,anchor,'toronto'));setQuery(result.label.replace(/, Toronto$/,''));setView({x:0,y:0,span:60,bearing:0,fit:false});setManual(false);setAdjusting(false);setDrawing(true);setMarks([]);setHover(null);setDirty(true);
    setEditingSpots(false);setSelectedId(null);setCleanView(false);
    setNotice('Mark the whole driveway: its two corners at the road, then the garage end. Zoom and alignment are automatic.');
  }
  function example(){if(!canReplace())return;cancelSearch();setPlan(createExamplePlan());setQuery('');setView({x:0,y:0,span:null,bearing:0,fit:false});setManual(false);setDrawing(false);setMarks([]);setAdjusting(false);setEditingSpots(false);setSelectedId(null);setCleanView(false);setDirty(false);setNotice('Tap a spot to switch between For rent and Private.');}
  function world(event,fromCamera=camera){const bounds=svg.current.getBoundingClientRect();return screenToWorld({x:(event.clientX-bounds.left)*canvasWidth/bounds.width,y:(event.clientY-bounds.top)*HEIGHT/bounds.height},fromCamera,viewport);}
  function fitView(){if(plan.boundary.length>=3){setView({fit:true,bearing:camera.bearing});setNotice('Driveway centred and fitted to the template.');}}
  function placeDriveway(shape){
    setSize({width:String(round(shape.width)),length:String(round(shape.length))});
    if(plan.spots.length)change({...plan,boundary:shape.boundary},'Driveway area updated. Existing spots are kept; add or move spots to fit.');
    else{const next=generateSpaces({...plan,confirmed:false,boundary:shape.boundary,exclusions:[],spots:[]},{angle:shape.angle});
      change({...next,spots:next.spots.map(s=>({...s,forRent:false}))},next.spots.length?'Driveway aligned: garage at the top, road at the bottom. Tap the spots you want to rent.':'Check the driveway size before adding spaces.');}
    setView({fit:true,bearing:shape.angle});setDrawing(false);setMarks([]);setHover(null);
  }
  function mapClick(event){if(skipClick.current){skipClick.current=false;return;}if(!drawing||!showImage||imageState!=='loaded')return;
    const point=world(event);if(!point)return;const next=[...marks,point];
    if(next.length<3){setMarks(next);setNotice(next.length===1?'Tap the other driveway corner at the road.':'Now tap the driveway edge at the garage end.');return;}
    const shape=drivewayFromAnchors(...next);if(!shape){setMarks([]);setHover(null);setNotice('Please mark both corners at the road, then the garage end. Check that the usable driveway is at least 2.7 m wide and 5.5 m long.');return;}
    placeDriveway(shape);
  }
  function beginDrawing(){change(p=>p);setView({...camera,span:Math.max(camera.span*1.35,30),fit:false});setCleanView(false);setManual(false);setEditingSpots(false);setAdjusting(false);setDrawing(true);setMarks([]);setHover(null);setNotice('Mark the full driveway width at the road, then its garage end. Your existing spots will be kept.');}
  function toggle(id){if(drawing||skipClick.current){skipClick.current=false;return;}change(p=>updateSpace(p,id,{forRent:!p.spots.find(s=>s.id===id).forRent}));}
  function openSpotEditor(){if(editingSpots){setEditingSpots(false);setView({fit:true,bearing:camera.bearing});setNotice('Layout updated. Tap spots to choose For rent or Private.');return;}setEditingSpots(true);setAdjusting(false);setSelectedId(plan.spots.some(s=>s.id===selectedId)?selectedId:plan.spots[0]?.id||null);setNotice('Tap a spot to select it. Drag it or use the arrows below.');}
  function activateSpot(id){if(drawing||skipClick.current){skipClick.current=false;return;}if(editingSpots)setSelectedId(id);else toggle(id);}
  function editSpot(id,patch,quiet=false){const result=tryUpdateSpace(plan,id,patch);if(result.changed)change(result.plan,quiet?undefined:'Spot updated. Check vehicle fit and access before saving.');else if(result.reason)setNotice(result.reason);return result.changed;}
  function addSpot(){const result=addSuggestedSpace(plan,{angle:drivewayBearing});setEditingSpots(true);setAdjusting(false);if(!result.changed){setSelectedId(plan.spots[0]?.id||null);setNotice(result.reason);return;}change(result.plan,`Spot ${spotLabel(result.spot)} added as Private. Move it if needed, then choose whether to rent it.`);setSelectedId(result.spot.id);setView({fit:true,bearing:camera.bearing});}
  function deleteSpot(){if(!selectedSpot)return;const next=removeSpace(plan,selectedSpot.id);change(next,`Spot ${spotLabel(selectedSpot)} removed. Your other spots are unchanged.`);setSelectedId(next.spots[0]?.id||null);}
  function nudgeSpot(x,y){if(!selectedSpot)return;const a=camera.bearing*Math.PI/180;editSpot(selectedSpot.id,{x:selectedSpot.x+x*Math.cos(a)+y*Math.sin(a),y:selectedSpot.y-x*Math.sin(a)+y*Math.cos(a)});}
  function pointerDown(event,onLayout=false,spotId=null){if(drawing||event.button!==0||onLayout&&!adjusting&&!editingSpots)return;
    const point=world(event);if(!point)return;event.stopPropagation();if(editingSpots&&spotId)setSelectedId(spotId);drag.current={pointer:event.pointerId,start:point,last:point,camera:{...camera},view:{...view},layout:onLayout,spotId:editingSpots?spotId:null,spotStart:spotId?plan.spots.find(s=>s.id===spotId):null,moved:false};skipClick.current=false;svg.current.setPointerCapture?.(event.pointerId);
  }
  function pointerMove(event){if(drawing){if(first&&imageState==='loaded')setHover(world(event));return;}const current=drag.current;if(!current||current.pointer!==event.pointerId)return;
    const point=world(event,current.camera);if(!point)return;if(Math.hypot(point.x-current.start.x,point.y-current.start.y)>.1)current.moved=true;if(!current.moved)return;
    if(current.spotId){setView({...current.camera,fit:false});editSpot(current.spotId,{x:current.spotStart.x+point.x-current.start.x,y:current.spotStart.y+point.y-current.start.y},true);}
    else if(current.layout){setView({...current.camera,fit:false});const dx=point.x-current.last.x,dy=point.y-current.last.y;change(p=>movePlan(p,dx,dy));current.last=point;}
    else setView({...current.camera,fit:false,x:Math.max(-100,Math.min(100,current.camera.x-(point.x-current.start.x))),y:Math.max(-100,Math.min(100,current.camera.y-(point.y-current.start.y)))});
  }
  function pointerUp(event){if(drag.current?.pointer!==event.pointerId)return;const current=drag.current;skipClick.current=current.moved;drag.current=null;if(current.spotId)setView(current.view);else if(current.layout&&current.moved)setView({fit:true,bearing:camera.bearing});if(svg.current?.hasPointerCapture?.(event.pointerId))svg.current.releasePointerCapture(event.pointerId);}
  function pointerCancel(event){const current=drag.current;if(current?.pointer!==event.pointerId)return;if(current.spotId&&current.moved){const {x,y,width,length,angle}=current.spotStart;change(p=>({...p,spots:p.spots.map(s=>s.id===current.spotId?{...s,x,y,width,length,angle}:s)}),'Move cancelled. The spot is back in its original position.');}setView(current.view);drag.current=null;skipClick.current=false;if(svg.current?.hasPointerCapture?.(event.pointerId))svg.current.releasePointerCapture(event.pointerId);}
  function nudgeLayout(x,y){const a=camera.bearing*Math.PI/180;change(p=>movePlan(p,x*Math.cos(a)+y*Math.sin(a),-x*Math.sin(a)+y*Math.cos(a)));}
  function measuredSize(){const width=Number(size.width),length=Number(size.length);if(!size.width||!size.length||!Number.isFinite(width)||!Number.isFinite(length)||width<2.7||width>25||length<5.5||length>40){setNotice('Enter a width of 2.7–25 m and a length of 5.5–40 m.');return;}
    const centre=plan.boundary.length?centreOf(plan.boundary):camera;
    const a=drivewayBearing*Math.PI/180,up={x:Math.sin(a),y:Math.cos(a)},right={x:Math.cos(a),y:-Math.sin(a)};
    const front={x:centre.x-up.x*length/2,y:centre.y-up.y*length/2};
    const shape=drivewayFromAnchors({x:front.x-right.x*width/2,y:front.y-right.y*width/2},{x:front.x+right.x*width/2,y:front.y+right.y*width/2},{x:centre.x+up.x*length/2,y:centre.y+up.y*length/2});
    if(shape)placeDriveway(shape);
  }
  function save(){try{window.localStorage.setItem(DRAFT_KEY,JSON.stringify({version:2,plan:serializePlan(plan),bearing:camera.bearing,display:cleanView?'clean':'aerial'}));setDirty(false);setNotice('Layout saved on this device for review. No listing has been published.');}catch{setNotice('This browser could not save your layout. Keep this page open to continue.');}}
  function load(){if(!canReplace())return;try{
    const raw=window.localStorage.getItem(DRAFT_KEY);let saved,storedBearing;
    let display='aerial';if(raw){if(raw.length>110000)throw Error('Oversized draft');const draft=JSON.parse(raw);if(draft.version!==2||typeof draft.plan!=='string'||typeof draft.bearing!=='number'||!Number.isFinite(draft.bearing)||Math.abs(draft.bearing)>360||draft.display!==undefined&&!['clean','aerial'].includes(draft.display))throw Error('Invalid view');saved=parsePlan(draft.plan);storedBearing=draft.bearing;display=draft.display||'aerial';}
    else{const older=window.localStorage.getItem(LEGACY_DRAFT_KEY);if(!older){setNotice('No saved layout on this device.');return;}saved=parsePlan(older);storedBearing=saved?.spots[0]?.angle||0;}
    if(!saved){setNotice('This saved layout could not be opened.');return;}
    cancelSearch();setPlan({...saved,confirmed:false});if(saved.boundary.length===4){const [a,b,c]=saved.boundary;setSize({width:String(round(Math.hypot(a.x-b.x,a.y-b.y))),length:String(round(Math.hypot(b.x-c.x,b.y-c.y)))});}
    setView({fit:true,bearing:storedBearing});setQuery(saved.address);setDrawing(false);setMarks([]);setAdjusting(false);setEditingSpots(false);setSelectedId(null);setCleanView(display==='clean');setManual(false);setDirty(false);setNotice('Layout reopened and fitted to your driveway. Check your spots before saving.');
  }catch{setNotice('This saved layout could not be opened.');}}
  const preview=marks.length===2&&hover?drivewayFromAnchors(marks[0],marks[1],hover):null;
  const draftCorners=preview?.boundary||[];
  return <div className="driveway-planner">
    <header className="dp-header"><a href="/hosts"><img src="/brand/myparkshare-logo-hd.webp" alt="MyParkShare"/></a><a href="/hosts">Back to hosting</a></header>
    <main className="dp-main">
      <p className="dp-review-note"><img src="/icons/icon-192x192.png" alt=""/>Design preview · saved on this device only</p>
      <section className="dp-card">
        <h1>Choose your parking spots</h1>
        <p className="dp-intro">Your driveway. Choose the spots you want to rent.</p>
        <form className="dp-address-form" onSubmit={find}>
          <label htmlFor="dp-address">Driveway address</label>
          <div className="dp-search-row"><input id="dp-address" autoComplete="street-address" maxLength="120" value={query} placeholder="Enter a Toronto street address" onChange={event=>{setQuery(event.target.value);cancelSearch();}}/><button disabled={searching||query.trim().length<4}>{searching?'Finding…':'Find address'}</button></div>
        </form>
        {error?<p className="dp-error" role="alert">{error}</p>:null}
        {results.length?<ul className="dp-search-results">{results.map(result=><li key={`${result.lat}:${result.lng}`}><button type="button" onClick={()=>choose(result)}>{result.label}</button></li>)}</ul>:null}
        <div className="dp-map-heading"><strong>{plan.address||'Example driveway'}</strong><button type="button" className="dp-text-button" onClick={example}>Use example</button></div>
        {plan.source==='toronto'&&plan.boundary.length>=3&&!drawing?<div className="dp-view-switch" role="group" aria-label="Driveway view"><button type="button" aria-pressed={!cleanView} onClick={()=>{setCleanView(false);setManual(false);setImageAttempt(n=>n+1);}}>Aerial photo</button><button type="button" aria-pressed={cleanView} onClick={()=>setCleanView(true)}>Clean layout</button></div>:null}
        <p className="dp-source">{plan.source==='illustration'?'Sample layout · not a real property':cleanView?'Clean layout · drawing from your marked driveway':showImage?(fitted?'Aerial view · fitted to your driveway':'Aerial view'):'Layout illustration · aerial image unavailable'}</p>
        <div className="dp-map-frame" ref={frame}>
          <svg ref={svg} className="dp-canvas" data-bearing={camera.bearing} data-fitted={Boolean(fitted)} data-view-span={camera.span} style={{touchAction:drawing||adjusting||editingSpots?'none':'pan-y'}} viewBox={`0 0 ${canvasWidth} ${HEIGHT}`} role="group" aria-label={editingSpots?'Edit driveway parking spots. Select a spot, then drag it or use the controls.':'Driveway parking spots. Tap a spot to switch between for rent and private.'} onClick={mapClick} onPointerDown={event=>pointerDown(event)} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerCancel}>
            <rect width={canvasWidth} height={HEIGHT} fill="#eee9df"/>
            {showImage?<g className="dp-aerial-image" transform={`rotate(${-camera.bearing} ${canvasWidth/2} ${HEIGHT/2})`}><image key={`${aerial.url}:${imageAttempt}`} href={aerial.url} x={(canvasWidth-imageSide)/2} y={(HEIGHT-imageSide)/2} width={imageSide} height={imageSide} preserveAspectRatio="none" onLoad={()=>setImageState('loaded')} onError={()=>setImageState('error')}/></g>:showDrawing?<DrivewayCleanView boundary={plan.boundary} camera={camera} viewport={viewport}/>:<image href="/driveway-template.png" x={canvasWidth/2-115.36} y="0" width="230.72" height="320"/>}
            {(adjusting||editingSpots)&&plan.boundary.length>=3?<polygon className="dp-boundary" points={path(plan.boundary)} onPointerDown={adjusting?event=>pointerDown(event,true):undefined}/>:null}
            {plan.exclusions.map((poly,index)=><polygon key={index} points={path(poly)} className="dp-keep-clear"/>)}
            {plan.spots.map(spot=>{const c=screen(spot),height=spot.length*scale,tall=height>=46;return <g key={spot.id} data-spot-id={spot.id} className={`dp-spot ${spot.forRent?'is-rentable':'is-private'} ${editingSpots&&selectedId===spot.id?'is-selected':''}`} role="button" tabIndex={drawing?-1:0} aria-label={`Spot ${spotLabel(spot)}, ${spot.forRent?'for rent':'private'}`} aria-pressed={editingSpots?selectedId===spot.id:spot.forRent} onPointerDown={event=>{event.stopPropagation();pointerDown(event,true,spot.id);}} onClick={event=>{event.stopPropagation();activateSpot(spot.id);}} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();activateSpot(spot.id);}}}>
              <polygon points={path(spotCorners(spot))}/>
              <g pointerEvents="none"><text x={c.x} y={c.y+(tall?-height/2+13:4)} className="dp-spot-label">{tall?'Spot ':''}{spotLabel(spot)}</text>
                {tall&&spot.forRent?<image href="/car-icon.png" x={c.x-11} y={c.y-11} width="22" height="22"/>:tall?<text className="dp-lock" x={c.x} y={c.y+5}>×</text>:null}
                {tall?<text className="dp-spot-status" x={c.x} y={c.y+height/2-7}>{spot.forRent?'FOR RENT':'PRIVATE'}</text>:null}
              </g>
            </g>;})}
            {draftCorners.length?<polygon className="dp-draw-preview" points={path(draftCorners)}/>:null}
            {drawing&&marks.length&&!draftCorners.length?<polyline points={path([...marks,...(hover?[hover]:[])])} fill="none" stroke="#0e1b2e" strokeWidth="2" strokeDasharray="4 3"/>:null}{drawing?marks.map((point,index)=><circle key={index} cx={screen(point).x} cy={screen(point).y} r="6" fill="#ffca05" stroke="#0e1b2e" strokeWidth="2"/>):null}
          </svg>
          <div className="dp-zoom"><button type="button" aria-label="Zoom in" onClick={()=>setView({...camera,fit:false,span:Math.max(4,span*.8)})}>+</button><button type="button" aria-label="Zoom out" onClick={()=>setView({...camera,fit:false,span:Math.min(150,span/0.8)})}>−</button></div>
          {drawing?<div className="dp-map-instruction">{imageState!=='loaded'?'Loading your aerial photo…':marks.length===0?'1 of 3 · Tap one driveway corner at the road':marks.length===1?'2 of 3 · Tap the other corner at the road':'3 of 3 · Tap the driveway edge at the garage'}</div>:null}
        </div>
        {showImage&&imageState==='loading'?<p className="dp-help" role="status">{fitted?'Aligning aerial photo…':'Loading aerial photo…'}</p>:null}
        {plan.source==='toronto'&&!showImage&&!cleanView?<p className="dp-help">Aerial imagery is unavailable or unclear. Your marked layout is kept. <button type="button" className="dp-text-button" onClick={()=>{setManual(false);setImageAttempt(n=>n+1);setImageState('loading');}}>Try aerial view</button></p>:null}
        <p className="dp-instruction">{editingSpots?'Tap a spot to select it. Drag it, or use the controls below.':<>Tap a spot to switch between <strong>For rent</strong> and <strong>Private</strong>.</>}</p>
        <div className="dp-spot-chips" aria-label="Parking spots">{plan.spots.map(spot=><button key={spot.id} type="button" aria-label={`Toggle spot ${spotLabel(spot)}`} aria-pressed={spot.forRent} className={spot.forRent?'is-rentable':'is-private'} disabled={drawing} onClick={()=>toggle(spot.id)}><strong>Spot {spotLabel(spot)}</strong><span>{spot.forRent?'For rent':'Private'}</span></button>)}</div>
        <div className="dp-count-row"><strong className="dp-count">{rented} of {plan.spots.length} spots marked for rent</strong><div className="dp-layout-tools">{plan.boundary.length>=3?<button type="button" className="dp-text-button" disabled={drawing} onClick={fitView}>Fit driveway</button>:null}<button type="button" className="dp-text-button" aria-expanded={adjusting} onClick={()=>{setAdjusting(v=>!v);setEditingSpots(false);}}>Adjust layout</button></div></div>
        {plan.boundary.length>=3&&!drawing?<div className="dp-edit-actions"><button type="button" onClick={addSpot}>+ Add spot</button><button type="button" aria-expanded={editingSpots} onClick={openSpotEditor}>{editingSpots?'Done editing':'Edit spots'}</button></div>:null}
        {editingSpots?<section className="dp-spot-editor" aria-label="Edit individual parking spots">
          <label>Selected spot<select value={selectedSpot?.id||''} disabled={!plan.spots.length} onChange={event=>setSelectedId(event.target.value)}>{!plan.spots.length?<option value="">No spots yet</option>:null}{plan.spots.map(spot=><option key={spot.id} value={spot.id}>Spot {spotLabel(spot)}</option>)}</select></label>
          <div className="dp-move-controls"><span>Move spot</span>{[['←','left',-.25,0],['↑','up',0,.25],['↓','down',0,-.25],['→','right',.25,0]].map(([text,name,x,y])=><button key={name} type="button" aria-label={`Move selected spot ${name}`} disabled={!selectedSpot} onClick={()=>nudgeSpot(x,y)}>{text}</button>)}</div>
          <div className="dp-spot-edit-buttons"><button type="button" disabled={!selectedSpot} onClick={()=>editSpot(selectedSpot.id,{angle:selectedSpot.angle-15})}>Turn left</button><button type="button" disabled={!selectedSpot} onClick={()=>editSpot(selectedSpot.id,{angle:selectedSpot.angle+15})}>Turn right</button><button type="button" disabled={!selectedSpot} onClick={deleteSpot}>Remove spot</button></div>
          <p>New spots start Private. Spots must stay inside your marked driveway without overlapping.</p>
          {plan.source==='toronto'?<button type="button" className="dp-text-button" onClick={beginDrawing}>Correct driveway area</button>:null}
        </section>:null}
        {drawing?<div className="dp-drawing-actions"><span>{marks.length===2?'One more tap, then we align the view.':'Mark the road edge, then the garage end.'}</span><button type="button" onClick={()=>{setDrawing(false);setMarks([]);setHover(null);}}>Cancel</button></div>:!plan.spots.length&&showImage?<button type="button" onClick={beginDrawing}>Mark driveway</button>:null}
        {adjusting?<section className="dp-adjustments" aria-label="Adjust driveway layout">
          <p>The photo and grid fit automatically. Fine-tune only if needed.</p>
          {showImage?<button type="button" onClick={beginDrawing}>Redraw driveway area</button>:null}
          <label className="dp-rotate">Turn aerial view<input type="range" min="0" max="355" step="5" value={camera.bearing} disabled={!plan.spots.length} onChange={event=>setView({fit:true,bearing:Number(event.target.value)})}/></label><button type="button" disabled={!plan.spots.length} onClick={()=>setView({fit:true,bearing:(camera.bearing+180)%360})}>Flip view</button>
          <div className="dp-move-controls"><span>Move grid</span>{[['←','left',-.5,0],['↑','up',0,.5],['↓','down',0,-.5],['→','right',.5,0]].map(([text,name,x,y])=><button key={name} type="button" aria-label={`Move layout ${name}`} disabled={!plan.spots.length} onClick={()=>nudgeLayout(x,y)}>{text}</button>)}</div>
          <details><summary>Enter driveway measurements</summary><div className="dp-size-fields"><label>Driveway width (m)<input type="number" min="2.7" max="25" step=".1" value={size.width} onChange={event=>setSize(s=>({...s,width:event.target.value}))}/></label><label>Driveway length (m)<input type="number" min="5.5" max="40" step=".1" value={size.length} onChange={event=>setSize(s=>({...s,length:event.target.value}))}/></label></div><button type="button" onClick={measuredSize}>Update grid</button></details>
          {showImage?<button type="button" className="dp-text-button" onClick={()=>setCleanView(true)}>Use clean layout instead</button>:null}
        </section>:null}
        <p className="dp-notice" role="status">{notice}</p>
        {geometryIssues.length&&plan.boundary.length>=3?<p className="dp-error" role="alert">{geometryIssues[0]} Check the driveway area before saving.</p>:null}
        <label className="dp-confirm"><input type="checkbox" checked={plan.confirmed} disabled={drawing||!validation.valid} onChange={event=>{setPlan(p=>({...p,confirmed:event.target.checked}));setDirty(true);}}/>These spots fit vehicles and allow safe access.</label>
        <div className="dp-footer-actions"><button type="button" className="dp-primary" disabled={!canSave} onClick={save}>Save layout</button><button type="button" className="dp-text-button" onClick={load}>Open saved layout</button></div>
        <p className="dp-help">Suggested spaces need your confirmation. This preview does not publish a listing.</p>
        <p className="dp-attribution">Address and aerial data: City of Toronto. Contains information licensed under the Open Government Licence – Toronto. <a href="https://open.toronto.ca/open-data-licence/" target="_blank" rel="noreferrer">Licence</a></p>
      </section>
    </main>
  </div>;
}
