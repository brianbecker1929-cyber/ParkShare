import React, {useEffect, useMemo, useRef, useState} from 'react';
import {createExamplePlan, spotCorners, validatePlan, generateSpaces, addSpace, updateSpace, removeSpace, serializePlan, parsePlan, MAX_PLANNER_SPOTS} from '../lib/drivewayPlanner.js';
import {getDrivewayAerial, searchDrivewayAddress} from '../lib/drivewayAerial.js';
const KEY='parkshare:driveway-planner-review:v1';
const START={x:0,y:0,span:25};
const round=n=>Math.round(n*100)/100;
const screen=(p,v)=>({x:300+(p.x-v.x)*600/v.span,y:300-(p.y-v.y)*600/v.span});
const path=(ps,v)=>ps.map(p=>{const s=screen(p,v);return `${s.x},${s.y}`;}).join(' ');
const blank=(source='manual',address='',anchor=null)=>({version:1,source,address,anchor,boundary:[],exclusions:[],spots:[],nextSpot:1,confirmed:false});
function Field({label,value,onChange,min,max,step=.1,suffix='m'}){
 const [text,setText]=useState(String(value));
 useEffect(()=>setText(String(value)),[value]);
 return <label className="dp-number"><span>{label}{suffix?` (${suffix})`:''}</span><input type="number" value={text} min={min} max={max} step={step} onChange={e=>{setText(e.target.value);if(e.target.value!==''&&Number.isFinite(Number(e.target.value)))onChange(Number(e.target.value));}} onBlur={()=>setText(String(value))}/></label>;
}
export default function DrivewayPlanner(){
 const [plan,setPlan]=useState(createExamplePlan),[view,setView]=useState(START),[selectedId,setSelectedId]=useState(null);
 const [query,setQuery]=useState(''),[results,setResults]=useState([]),[searching,setSearching]=useState(false),[searchError,setSearchError]=useState('');
 const [notice,setNotice]=useState('Explore the illustrated example, or find your own driveway below.'),[mode,setMode]=useState(null),[points,setPoints]=useState([]);
 const [grid,setGrid]=useState({width:2.7,length:5.5,angle:0,gap:.25}),[rectangle,setRectangle]=useState({width:8,length:12});
 const [manual,setManual]=useState(false),[imageAttempt,setImageAttempt]=useState(0),[imageState,setImageState]=useState('loading'),[summary,setSummary]=useState(false),[dirty,setDirty]=useState(false);
 const request=useRef({id:0,controller:null}),svg=useRef(null),drag=useRef(null),summaryRef=useRef(null),latest=useRef(plan);latest.current=plan;
 const selected=plan.spots.find(s=>s.id===selectedId),validation=useMemo(()=>validatePlan(plan),[plan]);
 const aerial=useMemo(()=>getDrivewayAerial(plan.anchor,view),[plan.anchor,view]);
 const showImage=plan.source==='toronto'&&aerial.available&&!manual&&imageState!=='error';
 const rentable=plan.spots.filter(s=>s.forRent).length,canReview=validation.valid&&rentable>0&&plan.confirmed&&!mode;
 useEffect(()=>()=>{request.current.id++;request.current.controller?.abort();},[]);
 useEffect(()=>{setImageState('loading');if(!aerial.url||manual||plan.source!=='toronto')return;const timer=setTimeout(()=>{setImageState(s=>s==='loading'?'error':s);},15000);return()=>clearTimeout(timer);},[aerial.url,manual,plan.source,imageAttempt]);
 useEffect(()=>{if(summary)summaryRef.current?.focus();},[summary]);
 useEffect(()=>{if(imageState==='error'){setPlan(p=>p.confirmed?{...p,confirmed:false}:p);setSummary(false);}},[imageState]);
 function change(updater,message){setPlan(p=>({...((typeof updater==='function')?updater(p):updater),confirmed:false}));setSummary(false);setDirty(true);if(message)setNotice(message);}
 function discard(){return !dirty||window.confirm('Replace the current unsaved layout? Save the draft first if you want to keep it.');}
 function stopDrawing(){setMode(null);setPoints([]);drag.current=null;}
 function cancelSearch(){request.current.id++;request.current.controller?.abort();setSearching(false);setResults([]);setSearchError('');}
 function imageUnavailable(){setImageState('error');setPlan(p=>({...p,confirmed:false}));setSummary(false);}
 function toggleImage(){setImageAttempt(n=>n+1);setManual(imageState==='error'?false:!manual);setImageState('loading');setPlan(p=>({...p,confirmed:false}));setSummary(false);setDirty(true);}
 function reset(example){if(!discard())return;cancelSearch();setPlan(example?createExamplePlan():blank('manual',query.trim()));setView(START);setSelectedId(null);setManual(false);setSummary(false);stopDrawing();setDirty(false);setQuery('');setResults([]);setNotice(example?'Illustrated example loaded. This is not a real property or listing.':'New measured layout started. Enter driveway dimensions or find an address.');}
 async function find(e){
  e.preventDefault();if(searching||query.trim().length<5)return;
  request.current.controller?.abort();const controller=new AbortController(),id=++request.current.id;
  request.current.controller=controller;setSearching(true);setSearchError('');setResults([]);
  try{const found=await searchDrivewayAddress(query.trim(),{signal:controller.signal});if(id!==request.current.id||controller.signal.aborted)return;setResults(found);if(!found.length)setSearchError('No matching Toronto address found. Try the street number and street name only, or start a measured layout.');}
  catch(error){if(id===request.current.id&&!controller.signal.aborted)setSearchError(error.message||'Address search is unavailable. You can still use a measured layout.');}
  finally{if(id===request.current.id)setSearching(false);}
 }
 function choose(result){
  if(!discard())return;const anchor={lat:result.lat,lng:result.lng},image=getDrivewayAerial(anchor,{x:0,y:0,span:45});
  setPlan(blank(image.available?'toronto':'manual',result.label,anchor));setView({x:0,y:0,span:45});setResults([]);setQuery(result.label.replace(/, Toronto$/,''));setSelectedId(null);setManual(false);setSummary(false);stopDrawing();setDirty(true);
  setNotice(image.available?'Confirm this is your property. Outline the usable driveway, then generate spaces.':'Toronto imagery is unavailable here. Enter measurements for a manual plan.');
 }
 function world(e){const r=svg.current.getBoundingClientRect();return{x:round(view.x+((e.clientX-r.left)/r.width-.5)*view.span),y:round(view.y+(.5-(e.clientY-r.top)/r.height)*view.span)};}
 function begin(kind){change(p=>p);setMode(kind);setPoints([]);setSummary(false);setNotice('Tap corners in order, then choose Finish outline. Leave sidewalks and vehicle access clear.');}
 function finish(){if(points.length<3)return;change(p=>mode==='boundary'?{...p,boundary:points}:{...p,exclusions:[...p.exclusions,points]},'Outline updated. Check measurements and access before reviewing.');stopDrawing();}
 function clickMap(e){if(!mode||drag.current)return;if(points.length>=24){setNotice('Use up to 24 corners per outline. Finish or undo a point.');return;}const point=world(e);setPoints(p=>[...p,point]);}
 function startDrag(e,target){if(mode||e.button!==0)return;e.preventDefault();e.stopPropagation();if(target.id)setSelectedId(target.id);drag.current={...target,pointer:e.pointerId,start:world(e),plan:latest.current};svg.current.setPointerCapture?.(e.pointerId);}
 function move(e){const d=drag.current;if(!d||d.pointer!==e.pointerId)return;const p=world(e);if(d.id){const old=d.plan.spots.find(s=>s.id===d.id);change(current=>updateSpace(current,d.id,{x:round(old.x+p.x-d.start.x),y:round(old.y+p.y-d.start.y)}));}else change(current=>({...current,boundary:current.boundary.map((v,i)=>i===d.index?p:v)}));}
 function endDrag(e){if(drag.current?.pointer!==e.pointerId)return;drag.current=null;svg.current.releasePointerCapture?.(e.pointerId);}
 function vertexKey(e,index){const d={ArrowLeft:[-.25,0],ArrowRight:[.25,0],ArrowUp:[0,.25],ArrowDown:[0,-.25]}[e.key];if(!d)return;e.preventDefault();change(p=>({...p,boundary:p.boundary.map((v,i)=>i===index?{x:round(v.x+d[0]),y:round(v.y+d[1])}:v)}));}
 function generate(){
  if(plan.spots.length&&!window.confirm('Replace these spaces with a newly generated grid? Their numbers will change.'))return;
  try{const next=generateSpaces(plan,grid);change(next,next.spots.length?`${next.spots.length} suggested spaces. Check vehicle fit and independent access before offering them for rent.`:'No spaces fit with these dimensions. Adjust the outline, keep-clear areas or grid dimensions.');setSelectedId(next.spots[0]?.id||null);}
  catch(error){setNotice(error.message||'Check the grid dimensions and outline.');}
 }
 function add(){if(plan.spots.length>=MAX_PLANNER_SPOTS)return;const next=addSpace(plan,{x:view.x,y:view.y,width:grid.width,length:grid.length,angle:grid.angle});change(next,'Space added at the centre of the view. Move it inside the driveway and clear of other spaces.');setSelectedId(next.spots.at(-1)?.id||null);}
 function update(patch){if(selected)change(p=>updateSpace(p,selected.id,patch));}
 function save(){try{window.localStorage.setItem(KEY,serializePlan(plan));setDirty(false);setNotice('Draft saved in this browser. It has not been published or attached to a listing.');}catch{setNotice('This browser could not save the draft. Keep this page open to continue editing.');}}
 function load(){
  if(!discard())return;
  try{const raw=window.localStorage.getItem(KEY);if(!raw){setNotice('No saved planner draft was found in this browser.');return;}const saved=parsePlan(raw);if(!saved){setNotice('This saved draft cannot be opened. It may be an older or damaged version.');return;}cancelSearch();setPlan({...saved,confirmed:false});setView({...START,span:saved.anchor?45:25});setSelectedId(null);setManual(false);setSummary(false);stopDrawing();setDirty(false);setQuery(saved.address);setNotice('Draft reopened. Please confirm the layout again before reviewing.');}
  catch{setNotice('This browser could not read the saved draft.');}
 }
 function clear(){try{window.localStorage.removeItem(KEY);setNotice('Saved draft removed. Your current on-screen layout is still open.');}catch{setNotice('This browser could not remove the saved draft.');}}
 function applyRectangle(){
  if(rectangle.width<2||rectangle.width>80||rectangle.length<2||rectangle.length>80){setNotice('Enter driveway dimensions between 2 and 80 metres.');return;}
  const l=view.x-rectangle.width/2,r=view.x+rectangle.width/2,b=view.y-rectangle.length/2,t=view.y+rectangle.length/2;
  change(p=>({...p,boundary:[{x:l,y:b},{x:r,y:b},{x:r,y:t},{x:l,y:t}]}),'Measured rectangle applied at the centre of the view. Drag its corners to match your usable driveway.');stopDrawing();
 }
 return <div className="driveway-planner">
  <header className="dp-header"><a href="/hosts" aria-label="MyParkShare Host page"><img className="dp-logo" src="/brand/myparkshare-logo-hd.webp" alt="MyParkShare"/></a><a className="dp-back" href="/hosts">Back to hosting</a></header>
  <main className="dp-main">
   <section className="dp-intro" aria-labelledby="dp-title"><div className="dp-eyebrow"><img src="/icons/icon-192x192.png" alt="" width="36" height="36"/><span>Host-assisted planner · review version</span></div><h1 id="dp-title">Plan your driveway parking.</h1><p>See your layout from above. Adjust the parking spaces, keep your own spaces private and choose what to offer Drivers.</p><div className="dp-review-note"><strong>A draft, not a live listing.</strong> This review workspace does not change your Host account, accept bookings or publish your address.</div></section>
   <section className="dp-location dp-card" aria-labelledby="dp-location-title"><div className="dp-section-title"><span className="dp-step">1</span><h2 id="dp-location-title">Find your driveway</h2></div>
    <form onSubmit={find}><label htmlFor="dp-address">Toronto street address</label><div className="dp-search-row"><input id="dp-address" type="text" autoComplete="street-address" maxLength="120" value={query} placeholder="e.g. 100 Queen St W" onChange={e=>{setQuery(e.target.value);request.current.id++;request.current.controller?.abort();setSearching(false);setResults([]);setSearchError('');}}/><button className="dp-primary" disabled={searching||query.trim().length<5}>{searching?'Finding address…':'Find address'}</button></div></form>
    <p className="dp-help">Use a Toronto street number and street name. For another location, enter its address and choose Start a new measured layout.</p><p className="dp-attribution">Address search: City of Toronto. Contains information licensed under the Open Government Licence – Toronto. <a href="https://open.toronto.ca/open-data-licence/" target="_blank" rel="noreferrer">Licence</a></p>
    {searchError?<p className="dp-error" role="alert">{searchError}</p>:null}
    {results.length?<ul className="dp-search-results" aria-label="Matching addresses">{results.map((r,i)=><li key={`${r.lat}:${r.lng}:${i}`}><button type="button" onClick={()=>choose(r)}>{r.label}<span>Use this address →</span></button></li>)}</ul>:null}
    <div className="dp-actions"><button type="button" className="dp-link" onClick={()=>reset(true)}>Try the illustrated example</button><button type="button" className="dp-link" onClick={()=>reset(false)}>Start a new measured layout</button></div>
   </section>
   <div className="dp-status" role="status" aria-live="polite">{notice}</div>
   <div className="dp-workspace">
    <section className="dp-canvas-card dp-card" aria-labelledby="dp-map-title"><div className="dp-section-title"><span className="dp-step">2</span><div><h2 id="dp-map-title">Shape your layout</h2><p>{plan.address||(plan.source==='illustration'?'Sample driveway':'Measured driveway layout')}</p></div></div>
     <div className="dp-source">{plan.source==='illustration'?'Illustrated example · not a real property':showImage?'Toronto aerial image · confirm on the ground':'Manual plan · measurements supplied by you'}</div>
     <div className="dp-map-tools"><button type="button" aria-pressed={mode==='boundary'} onClick={()=>begin('boundary')}>Outline driveway</button><button type="button" disabled={plan.exclusions.length>=8} aria-pressed={mode==='exclusion'} onClick={()=>begin('exclusion')}>Add keep-clear area</button>{plan.exclusions.length?<button type="button" onClick={()=>change(p=>({...p,exclusions:[]}),'Keep-clear areas removed. Check access before reviewing.')}>Clear keep-clear areas</button>:null}</div>
     {mode?<div className="dp-drawing"><strong>{mode==='boundary'?'Driveway outline':'Keep-clear outline'} · {points.length} corners</strong><span>Tap at least three corners in order.</span><div><button type="button" disabled={points.length<3} onClick={finish}>Finish outline</button><button type="button" disabled={!points.length} onClick={()=>setPoints(p=>p.slice(0,-1))}>Undo point</button><button type="button" onClick={stopDrawing}>Cancel</button></div></div>:null}
     <div className="dp-canvas-wrap" data-drawing={Boolean(mode)}><svg ref={svg} className="dp-canvas" viewBox="0 0 600 600" role="group" aria-label="Driveway layout editor. Select a space to edit it. Exact measurements can be entered in the fields below." onClick={clickMap} onPointerMove={move} onPointerUp={endDrag} onPointerCancel={endDrag}>
      <defs><pattern id="dp-grid" width={600/view.span} height={600/view.span} patternUnits="userSpaceOnUse"><path d={`M ${600/view.span} 0 L 0 0 0 ${600/view.span}`} fill="none" stroke="#b8c1c9" strokeWidth=".7"/></pattern><pattern id="dp-hatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="10" height="10" fill="#eee7da" fillOpacity=".85"/><line x1="0" y1="0" x2="0" y2="10" stroke="#766951" strokeWidth="3"/></pattern></defs>
      <rect width="600" height="600" fill="#f6f4ec"/>
      {showImage?<image key={`${aerial.url}:${imageAttempt}`} href={aerial.url} width="600" height="600" preserveAspectRatio="none" onLoad={()=>setImageState('loaded')} onError={imageUnavailable}/>:<rect width="600" height="600" fill="url(#dp-grid)"/>}
      {plan.source==='illustration'?<g aria-hidden="true" pointerEvents="none" transform={`translate(${screen({x:0,y:0},view).x} ${screen({x:0,y:0},view).y}) scale(${600/view.span})`}><rect x="-4" y="-9" width="8" height="2" rx=".2" fill="#d8dee2"/><text x="0" y="-7.8" textAnchor="middle" fill="#465360" fontSize=".55">GARAGE · PRIVATE ACCESS</text><rect x="-40" y="7" width="80" height="8" fill="#d8dee2"/><text x="0" y="10" textAnchor="middle" fill="#465360" fontSize=".6">STREET / DRIVEWAY ENTRANCE</text></g>:null}
      {plan.boundary.length>=3?<polygon points={path(plan.boundary,view)} className="dp-boundary"/>:null}
      {plan.exclusions.map((p,i)=><polygon key={i} points={path(p,view)} className="dp-exclusion" fill="url(#dp-hatch)"><title>Keep-clear area {i+1}</title></polygon>)}
      {plan.spots.map(s=>{const c=screen(s,view),issues=validation.spotIssues[s.id]||[];return <g key={s.id} className={`dp-space ${s.forRent?'is-rentable':'is-private'}${s.id===selectedId?' is-selected':''}${issues.length?' has-issue':''}`} pointerEvents={mode?'none':undefined} role="button" tabIndex={mode?-1:0} aria-label={`Space ${s.label}, ${s.forRent?'available for rent':'private'}${issues.length?', needs adjustment':''}`} aria-pressed={s.id===selectedId} onPointerDown={e=>startDrag(e,{id:s.id})} onClick={e=>{e.stopPropagation();setSelectedId(s.id);}} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setSelectedId(s.id);}}}><polygon points={path(spotCorners(s),view)}/><text x={c.x} y={c.y} textAnchor="middle" dominantBaseline="central">{s.label}</text><title>{`${s.width} × ${s.length} m`}</title></g>;})}
      {!mode?plan.boundary.map((p,i)=>{const c=screen(p,view);return <g key={i} role="button" tabIndex="0" aria-label={`Driveway corner ${i+1}. Arrow keys move a quarter metre.`} onPointerDown={e=>startDrag(e,{index:i})} onClick={e=>e.stopPropagation()} onKeyDown={e=>vertexKey(e,i)}><circle cx={c.x} cy={c.y} r="7" fill="transparent" stroke="transparent" strokeWidth="44" vectorEffect="non-scaling-stroke"/><circle className="dp-vertex" cx={c.x} cy={c.y} r="7" pointerEvents="none"/></g>;}):null}
      {points.length?<><polyline points={path(points,view)} className="dp-pending"/>{points.map((p,i)=>{const c=screen(p,view);return <circle key={i} cx={c.x} cy={c.y} r="5" fill="#ffca00" stroke="#102031" strokeWidth="2"/>;})}</>:null}
     </svg><div className="dp-north" aria-hidden="true">↑ N</div><div className="dp-scale" style={{width:`${5/view.span*100}%`}}><span>5 m</span></div></div>
     {showImage&&imageState==='loading'?<p className="dp-help" role="status">Loading the aerial image…</p>:null}
     {plan.source!=='illustration'&&!showImage?<p className="dp-image-note">{imageState==='error'?'The aerial image could not load. A measured manual plan is shown instead.':aerial.reason||'Manual layout mode is active.'} This grid is not a photograph of your driveway.</p>:null}
     <div className="dp-view-controls"><label>View width<select value={view.span} onChange={e=>setView(v=>({...v,span:Number(e.target.value)}))}><option value="25">25 m · closer</option><option value="45">45 m</option><option value="65">65 m · wider</option></select></label><div className="dp-pan" aria-label="Move map view">{[['←','west',-5,0],['↑','north',0,5],['↓','south',0,-5],['→','east',5,0]].map(([symbol,name,x,y])=><button type="button" key={name} aria-label={`Move view ${name} five metres`} onClick={()=>setView(v=>({...v,x:Math.max(-100,Math.min(100,v.x+x)),y:Math.max(-100,Math.min(100,v.y+y))}))}>{symbol}</button>)}<button type="button" onClick={()=>setView(v=>({...v,x:0,y:0}))}>Centre</button></div></div>
     {plan.source==='toronto'?<><button type="button" className="dp-link" onClick={toggleImage}>{manual||imageState==='error'?'Try aerial image again':'Image unclear? Use a measured layout'}</button><p className="dp-attribution">{aerial.attribution||'Contains information licensed under the Open Government Licence – Toronto.'} <a href="https://open.toronto.ca/open-data-licence/" target="_blank" rel="noreferrer">Licence</a> · {aerial.yearLabel||'City of Toronto aerial imagery (current service)'}</p></>:null}
     <div className="dp-legend"><span><i className="dp-legend-rent"/>For rent</span><span><i className="dp-legend-private"/>Private</span><span><i className="dp-legend-clear"/>Keep clear</span></div><p className="dp-help">Drag a space or a driveway corner to adjust it. Select a space to enter exact measurements. Map scale is an estimate; check vehicle clearance on the ground.</p>
     <details className="dp-manual"><summary>Enter measured driveway dimensions</summary><p className="dp-help">Create a rectangle from your own measurements, then adjust its corners. This replaces your current driveway outline.</p><div className="dp-number-row"><Field label="Driveway width" value={rectangle.width} min="2" max="80" onChange={width=>setRectangle(r=>({...r,width}))}/><Field label="Driveway length" value={rectangle.length} min="2" max="80" onChange={length=>setRectangle(r=>({...r,length}))}/></div><button type="button" onClick={applyRectangle}>Apply measured rectangle</button></details>
    </section>
    <aside className="dp-controls" aria-label="Parking space settings">
     <section className="dp-card"><div className="dp-section-title"><span className="dp-step">3</span><h2>Suggest parking spaces</h2></div><p className="dp-help">Fit up to eight spaces inside your outline and outside keep-clear areas.</p><div className="dp-number-row">
      <Field label="Space width" value={grid.width} min="1.8" max="4" onChange={width=>setGrid(g=>({...g,width}))}/><Field label="Space length" value={grid.length} min="3.5" max="8" onChange={length=>setGrid(g=>({...g,length}))}/><Field label="Rotation" suffix="°" value={grid.angle} min="-360" max="360" step="5" onChange={angle=>setGrid(g=>({...g,angle}))}/><Field label="Gap between spaces" value={grid.gap} min="0" max="2" step=".05" onChange={gap=>setGrid(g=>({...g,gap}))}/>
     </div><p className="dp-help">Starting sizes are adjustable examples, not a parking or legal standard. Rotation is clockwise from north.</p><div className="dp-actions"><button type="button" className="dp-primary" disabled={plan.boundary.length<3||Boolean(mode)} onClick={generate}>Generate grid</button><button type="button" disabled={plan.spots.length>=MAX_PLANNER_SPOTS||plan.boundary.length<3||Boolean(mode)} onClick={add}>Add one space</button></div></section>
     <section className="dp-card" aria-labelledby="dp-spaces-title"><div className="dp-section-title"><span className="dp-step">4</span><h2 id="dp-spaces-title">Choose what to rent</h2></div><p className="dp-count"><strong>{plan.spots.length}</strong> spaces in layout <span>·</span> <strong>{rentable}</strong> offered for rent</p>
      {plan.spots.length?<div className="dp-space-list">{plan.spots.map(s=><button type="button" key={s.id} className={`${s.forRent?'is-rentable':'is-private'} ${s.id===selectedId?'is-selected':''}`} aria-pressed={s.id===selectedId} onClick={()=>setSelectedId(s.id)}><span>Space {s.label}</span><small>{s.forRent?'For rent':'Private'}</small>{validation.spotIssues[s.id]?.length?<em>Adjust</em>:null}</button>)}</div>:<p className="dp-help">Outline the driveway and generate a grid, or add a space manually.</p>}
      {selected?<fieldset className="dp-selected"><legend>Space {selected.label}</legend><label className="dp-checkbox"><input type="checkbox" checked={selected.forRent} onChange={e=>update({forRent:e.target.checked})}/><span>Offer this space for rent</span></label><div className="dp-number-row">
       <Field label="Width" value={selected.width} min="1.8" max="4" onChange={width=>update({width})}/><Field label="Length" value={selected.length} min="3.5" max="8" onChange={length=>update({length})}/><Field label="East / west" value={selected.x} min="-80" max="80" onChange={x=>update({x})}/><Field label="North / south" value={selected.y} min="-80" max="80" onChange={y=>update({y})}/><Field label="Rotation" suffix="°" value={selected.angle} min="-360" max="360" step="5" onChange={angle=>update({angle})}/>
      </div>{validation.spotIssues[selected.id]?.length?<ul className="dp-errors">{validation.spotIssues[selected.id].map(issue=><li key={issue}>{issue}</li>)}</ul>:null}<button type="button" className="dp-remove" onClick={()=>change(p=>removeSpace(p,selected.id),`Space ${selected.label} removed. Other space numbers stay the same.`)}>Remove space {selected.label}</button></fieldset>:plan.spots.length?<p className="dp-help">Tap a numbered space or its row to edit size, position and availability.</p>:null}
     </section>
    </aside>
   </div>
   <section className="dp-card dp-finish" aria-labelledby="dp-review-title"><h2 id="dp-review-title">Review your driveway plan</h2><p>Capacity is a suggestion. Leave room for doors, manoeuvring and access. A rear space must not trap another vehicle.</p>
    {validation.issues.length?<ul className="dp-errors" aria-label="Layout adjustments needed">{validation.issues.map(issue=><li key={issue}>{issue}</li>)}</ul>:null}
    <label className="dp-checkbox dp-confirm"><input type="checkbox" disabled={Boolean(mode)} checked={plan.confirmed} onChange={e=>{setPlan(p=>({...p,confirmed:e.target.checked}));setSummary(false);setDirty(true);}}/><span>I have checked the dimensions, vehicle fit and independent access for every space offered for rent.</span></label>
    <div className="dp-save-actions"><button type="button" className="dp-primary" disabled={!canReview} onClick={()=>setSummary(true)}>Review layout</button><button type="button" onClick={save}>Save draft on this device</button><button type="button" onClick={load}>Open saved draft</button><button type="button" className="dp-link" onClick={clear}>Remove saved draft</button></div>
    <p className="dp-help">Saving stores this plan and its address only in this browser. It does not create or update a Host listing. Editing the layout clears your confirmation.</p>
    {summary?<div className="dp-summary" ref={summaryRef} tabIndex="-1"><h3>Your review layout</h3><p><strong>{plan.address||(plan.source==='illustration'?'Illustrated driveway example':'Measured driveway layout')}</strong></p><p>{plan.spots.length} spaces in the layout. {rentable} offered for rent. {plan.spots.length-rentable} kept private.</p><ul>{plan.spots.map(s=><li key={s.id}>Space {s.label}: {s.width} × {s.length} m · {s.forRent?'For rent':'Private'}</li>)}</ul><p>This is a planning preview. No spaces have been published or made bookable.</p></div>:null}
   </section>
  </main><footer className="dp-footer">MyParkShare · Your driveway. Your price. Your schedule.<a href="/hosts">Explore hosting</a></footer>
 </div>;
}
