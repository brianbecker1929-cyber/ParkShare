import React, {useEffect, useMemo, useRef, useState} from 'react';
import {createExamplePlan, spotCorners, validatePlan, generateSpaces, updateSpace, serializePlan, parsePlan} from '../lib/drivewayPlanner.js';
import {getDrivewayAerial, searchDrivewayAddress} from '../lib/drivewayAerial.js';

const DRAFT_KEY = 'parkshare:driveway-picker-review:v1';
const HEIGHT = 320;
const round = value => Math.round(value * 100) / 100;
const labelFor = index => String.fromCharCode(65 + index);
const emptyPlan = (address, anchor, source) => ({version:1, source, address, anchor, boundary:[], exclusions:[], spots:[], nextSpot:1, confirmed:false});
const centreOf = points => points.length ? {x:points.reduce((n,p)=>n+p.x,0)/points.length,y:points.reduce((n,p)=>n+p.y,0)/points.length} : {x:0,y:0};
function movePlan(plan, dx, dy, degrees = 0) {
  const centre = centreOf(plan.boundary), a = degrees * Math.PI / 180;
  const move = p => ({x:centre.x+(p.x-centre.x)*Math.cos(a)+(p.y-centre.y)*Math.sin(a)+dx, y:centre.y-(p.x-centre.x)*Math.sin(a)+(p.y-centre.y)*Math.cos(a)+dy});
  return {...plan, confirmed:false, boundary:plan.boundary.map(move), exclusions:plan.exclusions.map(poly=>poly.map(move)), spots:plan.spots.map(s=>({...s,...move(s),angle:(s.angle+degrees+360)%360}))};
}
function rectanglePlan(plan, a, b) {
  const left=Math.min(a.x,b.x),right=Math.max(a.x,b.x),bottom=Math.min(a.y,b.y),top=Math.max(a.y,b.y);
  return generateSpaces({...plan,confirmed:false,boundary:[{x:left,y:bottom},{x:right,y:bottom},{x:right,y:top},{x:left,y:top}],exclusions:[],spots:[]});
}

export default function DrivewayPlanner() {
  const [plan,setPlan]=useState(createExamplePlan);
  const [query,setQuery]=useState(''),[results,setResults]=useState([]),[searching,setSearching]=useState(false),[error,setError]=useState('');
  const [notice,setNotice]=useState('Tap a spot to switch between For rent and Private.');
  const [adjusting,setAdjusting]=useState(false),[drawing,setDrawing]=useState(false),[first,setFirst]=useState(null),[hover,setHover]=useState(null);
  const [view,setView]=useState({x:0,y:0,span:null}),[canvasWidth,setCanvasWidth]=useState(560);
  const [size,setSize]=useState({width:'6.5',length:'12'});
  const [imageState,setImageState]=useState('loading'),[imageAttempt,setImageAttempt]=useState(0),[manual,setManual]=useState(false),[dirty,setDirty]=useState(false);
  const frame=useRef(null),svg=useRef(null),request=useRef({id:0,controller:null}),drag=useRef(null),skipClick=useRef(false);
  const span=view.span ?? (plan.source==='toronto'?35:canvasWidth/16);
  const scale=canvasWidth/span;
  const camera={x:view.x,y:view.y,span,aspect:canvasWidth/HEIGHT};
  const aerial=useMemo(()=>getDrivewayAerial(plan.anchor,camera),[plan.anchor,view.x,view.y,span,canvasWidth]);
  const showImage=plan.source==='toronto'&&aerial.available&&!manual&&imageState!=='error';
  const validation=useMemo(()=>validatePlan(plan),[plan]);
  const rented=plan.spots.filter(s=>s.forRent).length;
  const geometryIssues=validation.issues.filter(issue=>!issue.startsWith('Select at least one space'));
  const canSave=validation.valid&&plan.confirmed&&!drawing;
  const screen=p=>({x:canvasWidth/2+(p.x-view.x)*scale,y:HEIGHT/2-(p.y-view.y)*scale});
  const path=points=>points.map(p=>{const s=screen(p);return `${s.x},${s.y}`;}).join(' ');
  const angle=plan.spots[0]?.angle||0;

  useEffect(()=>{
    const measure=()=>{const width=svg.current?.getBoundingClientRect().width;if(width>0)setCanvasWidth(width);};
    measure();const observer=typeof ResizeObserver==='function'?new ResizeObserver(measure):null;observer?.observe(frame.current);
    window.addEventListener('resize',measure);return()=>{observer?.disconnect();window.removeEventListener('resize',measure);};
  },[]);
  useEffect(()=>()=>{request.current.id++;request.current.controller?.abort();},[]);
  useEffect(()=>{setImageState('loading');if(!aerial.url||manual||plan.source!=='toronto')return;
    const timer=setTimeout(()=>setImageState(s=>s==='loading'?'error':s),15000);return()=>clearTimeout(timer);
  },[aerial.url,manual,plan.source,imageAttempt]);
  useEffect(()=>{if(imageState==='error'){setPlan(p=>({...p,confirmed:false}));setDrawing(false);setFirst(null);setNotice('Use your driveway measurements under Adjust layout.');}},[imageState]);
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
    setPlan(emptyPlan(result.label,anchor,'toronto'));setQuery(result.label.replace(/, Toronto$/,''));setView({x:0,y:0,span:35});setManual(false);setAdjusting(false);setDrawing(true);setFirst(null);setHover(null);setDirty(true);
    setNotice('Tap two opposite corners of your driveway to place the parking grid.');
  }
  function example(){if(!canReplace())return;cancelSearch();setPlan(createExamplePlan());setQuery('');setView({x:0,y:0,span:null});setManual(false);setDrawing(false);setFirst(null);setAdjusting(false);setDirty(false);setNotice('Tap a spot to switch between For rent and Private.');}
  function world(event){const bounds=svg.current.getBoundingClientRect();return {x:round(view.x+(event.clientX-bounds.left-bounds.width/2)*span/bounds.width),y:round(view.y+(bounds.height/2-(event.clientY-bounds.top))*span/bounds.width)};}
  function finishRectangle(a,b){setSize({width:String(round(Math.abs(a.x-b.x))),length:String(round(Math.abs(a.y-b.y)))});const next=rectanglePlan(plan,a,b);change({...next,spots:next.spots.map(s=>({...s,forRent:false}))},next.spots.length?'Grid placed. Tap the spots you want to offer for rent.':'That area is too small for a suggested space. Mark a larger area or check its size.');setDrawing(false);setFirst(null);setHover(null);}
  function mapClick(event){if(skipClick.current){skipClick.current=false;return;}if(!drawing||!showImage||imageState!=='loaded')return;const point=world(event);if(first)finishRectangle(first,point);else{setFirst(point);setNotice('Tap the opposite corner to finish.');}}
  function beginDrawing(){change(p=>p);setDrawing(true);setFirst(null);setHover(null);setNotice('Tap two opposite corners of the driveway.');}
  function toggle(id){if(drawing||skipClick.current){skipClick.current=false;return;}change(p=>updateSpace(p,id,{forRent:!p.spots.find(s=>s.id===id).forRent}));}
  function pointerDown(event,onLayout=false){if(drawing||event.button!==0)return;if(onLayout&&!adjusting)return;
    event.stopPropagation();drag.current={pointer:event.pointerId,start:world(event),last:world(event),view:{...view,span},layout:onLayout,moved:false};skipClick.current=false;svg.current.setPointerCapture?.(event.pointerId);
  }
  function pointerMove(event){if(drawing){if(first)setHover(world(event));return;}const current=drag.current;if(!current||current.pointer!==event.pointerId)return;
    const bounds=svg.current.getBoundingClientRect(),dx=(event.clientX-bounds.left-bounds.width/2)*span/bounds.width,dy=(bounds.height/2-(event.clientY-bounds.top))*span/bounds.width;
    const point={x:current.view.x+dx,y:current.view.y+dy};if(Math.hypot(point.x-current.start.x,point.y-current.start.y)>.1)current.moved=true;
    if(current.layout){change(p=>movePlan(p,point.x-current.last.x,point.y-current.last.y));current.last=point;}
    else setView({...current.view,x:Math.max(-100,Math.min(100,current.view.x-(point.x-current.start.x))),y:Math.max(-100,Math.min(100,current.view.y-(point.y-current.start.y)))});
  }
  function pointerUp(event){if(drag.current?.pointer!==event.pointerId)return;skipClick.current=drag.current.moved;drag.current=null;svg.current.releasePointerCapture?.(event.pointerId);}
  function pointerCancel(event){drag.current=null;skipClick.current=false;if(svg.current?.hasPointerCapture?.(event.pointerId))svg.current.releasePointerCapture(event.pointerId);}
  function measuredSize(){const width=Number(size.width),length=Number(size.length);if(!size.width||!size.length||!Number.isFinite(width)||!Number.isFinite(length)||width<2.7||width>25||length<5.5||length>40){setNotice('Enter a width of 2.7–25 m and a length of 5.5–40 m.');return;}
    finishRectangle({x:view.x-width/2,y:view.y-length/2},{x:view.x+width/2,y:view.y+length/2});
  }
  function save(){try{window.localStorage.setItem(DRAFT_KEY,serializePlan(plan));setDirty(false);setNotice('Layout saved on this device for review. No listing has been published.');}catch{setNotice('This browser could not save your layout. Keep this page open to continue.');}}
  function load(){if(!canReplace())return;try{const raw=window.localStorage.getItem(DRAFT_KEY);if(!raw){setNotice('No saved layout on this device.');return;}const saved=parsePlan(raw);if(!saved){setNotice('This saved layout could not be opened.');return;}
    cancelSearch();setPlan({...saved,confirmed:false});if(saved.boundary.length===4){const [a,b,c]=saved.boundary;setSize({width:String(round(Math.hypot(a.x-b.x,a.y-b.y))),length:String(round(Math.hypot(b.x-c.x,b.y-c.y)))});}const centre=centreOf(saved.boundary);setView({...centre,span:saved.source==='toronto'?35:null});setQuery(saved.address);setDrawing(false);setFirst(null);setAdjusting(false);setManual(false);setDirty(false);setNotice('Layout reopened. Check your spots before saving.');
  }catch{setNotice('This browser could not open the saved layout.');}}
  const draftCorners=first&&hover?[first,{x:hover.x,y:first.y},hover,{x:first.x,y:hover.y}]:[];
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
        <p className="dp-source">{plan.source==='illustration'?'Sample layout · not a real property':showImage?'Aerial view':'Layout illustration · aerial image unavailable'}</p>
        <div className="dp-map-frame" ref={frame}>
          <svg ref={svg} className="dp-canvas" style={{touchAction:drawing||adjusting?'none':'pan-y'}} viewBox={`0 0 ${canvasWidth} ${HEIGHT}`} role="group" aria-label="Driveway parking spots. Tap a spot to switch between for rent and private." onClick={mapClick} onPointerDown={event=>pointerDown(event)} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerCancel}>
            <rect width={canvasWidth} height={HEIGHT} fill="#eee9df"/>
            {showImage?<image key={`${aerial.url}:${imageAttempt}`} href={aerial.url} width={canvasWidth} height={HEIGHT} preserveAspectRatio="none" onLoad={()=>setImageState('loaded')} onError={()=>setImageState('error')}/>:<image href="/driveway-template.png" x={screen({x:0,y:0}).x-7.21*scale} y={screen({x:0,y:0}).y-10*scale} width={14.42*scale} height={20*scale}/>}
            {adjusting&&plan.boundary.length>=3?<polygon className="dp-boundary" points={path(plan.boundary)} onPointerDown={event=>pointerDown(event,true)}/>:null}
            {plan.exclusions.map((poly,index)=><polygon key={index} points={path(poly)} className="dp-keep-clear"/>)}
            {plan.spots.map((spot,index)=>{const c=screen(spot),height=spot.length*scale,tall=height>=46;return <g key={spot.id} className={`dp-spot ${spot.forRent?'is-rentable':'is-private'}`} role="button" tabIndex={drawing?-1:0} aria-label={`Spot ${labelFor(index)}, ${spot.forRent?'for rent':'private'}`} aria-pressed={spot.forRent} onPointerDown={event=>{event.stopPropagation();pointerDown(event,true);}} onClick={event=>{event.stopPropagation();toggle(spot.id);}} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();toggle(spot.id);}}}>
              <polygon points={path(spotCorners(spot))}/>
              <g pointerEvents="none"><text x={c.x} y={c.y+(tall?-height/2+13:4)} className="dp-spot-label">{tall?'Spot ':''}{labelFor(index)}</text>
                {tall&&spot.forRent?<image href="/car-icon.png" x={c.x-11} y={c.y-11} width="22" height="22"/>:tall?<text className="dp-lock" x={c.x} y={c.y+5}>×</text>:null}
                {tall?<text className="dp-spot-status" x={c.x} y={c.y+height/2-7}>{spot.forRent?'FOR RENT':'PRIVATE'}</text>:null}
              </g>
            </g>;})}
            {draftCorners.length?<polygon className="dp-draw-preview" points={path(draftCorners)}/>:null}
            {first?<circle cx={screen(first).x} cy={screen(first).y} r="6" fill="#ffca05" stroke="#0e1b2e" strokeWidth="2"/>:null}
          </svg>
          <div className="dp-zoom"><button type="button" aria-label="Zoom in" onClick={()=>setView(v=>({...v,span:Math.max(15,span*.8)}))}>+</button><button type="button" aria-label="Zoom out" onClick={()=>setView(v=>({...v,span:Math.min(100,span/0.8)}))}>−</button></div>
          {drawing?<div className="dp-map-instruction">{imageState!=='loaded'?'Loading your aerial photo…':first?'Tap the opposite corner':'Tap the first corner of your driveway'}</div>:null}
        </div>
        {showImage&&imageState==='loading'?<p className="dp-help" role="status">Loading aerial photo…</p>:null}
        {plan.source==='toronto'&&!showImage?<p className="dp-help">Aerial imagery is unavailable or unclear. Use your driveway measurements under Adjust layout. <button type="button" className="dp-text-button" onClick={()=>{setManual(false);setImageAttempt(n=>n+1);setImageState('loading');}}>Try aerial view</button></p>:null}
        <p className="dp-instruction">Tap a spot to switch between <strong>For rent</strong> and <strong>Private</strong>.</p>
        <div className="dp-spot-chips" aria-label="Parking spots">{plan.spots.map((spot,index)=><button key={spot.id} type="button" aria-label={`Toggle spot ${labelFor(index)}`} aria-pressed={spot.forRent} className={spot.forRent?'is-rentable':'is-private'} disabled={drawing} onClick={()=>toggle(spot.id)}><strong>Spot {labelFor(index)}</strong><span>{spot.forRent?'For rent':'Private'}</span></button>)}</div>
        <div className="dp-count-row"><strong className="dp-count">{rented} of {plan.spots.length} spots marked for rent</strong><button type="button" className="dp-text-button" aria-expanded={adjusting} onClick={()=>setAdjusting(v=>!v)}>Adjust layout</button></div>
        {drawing?<div className="dp-drawing-actions"><span>{first?'One more tap to place your grid.':'Mark the usable driveway with two taps.'}</span><button type="button" onClick={()=>{setDrawing(false);setFirst(null);setHover(null);}}>Cancel</button></div>:!plan.spots.length&&showImage?<button type="button" onClick={beginDrawing}>Mark driveway</button>:null}
        {adjusting?<section className="dp-adjustments" aria-label="Adjust driveway layout">
          <p>Drag the grid to position it. Use these controls only if it needs adjusting.</p>
          {showImage?<button type="button" onClick={beginDrawing}>Redraw driveway area</button>:null}
          <label className="dp-rotate">Turn the layout<input type="range" min="0" max="355" step="5" value={angle} disabled={!plan.spots.length} onChange={event=>change(p=>movePlan(p,0,0,Number(event.target.value)-angle))}/></label>
          <div className="dp-move-controls"><span>Move grid</span>{[['←','left',-.5,0],['↑','up',0,.5],['↓','down',0,-.5],['→','right',.5,0]].map(([text,name,x,y])=><button key={name} type="button" aria-label={`Move layout ${name}`} disabled={!plan.spots.length} onClick={()=>change(p=>movePlan(p,x,y))}>{text}</button>)}</div>
          <details><summary>Enter driveway measurements</summary><div className="dp-size-fields"><label>Driveway width (m)<input type="number" min="2.7" max="25" step=".1" value={size.width} onChange={event=>setSize(s=>({...s,width:event.target.value}))}/></label><label>Driveway length (m)<input type="number" min="5.5" max="40" step=".1" value={size.length} onChange={event=>setSize(s=>({...s,length:event.target.value}))}/></label></div><button type="button" onClick={measuredSize}>Update grid</button></details>
          {showImage?<button type="button" className="dp-text-button" onClick={()=>{setManual(true);change(p=>p);setDrawing(false);}}>Use layout illustration instead</button>:null}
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
