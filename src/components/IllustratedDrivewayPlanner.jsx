import React, {useEffect, useMemo, useRef, useState} from 'react';
import {createExamplePlan, spotCorners, validatePlan, updateSpace, removeSpace, addSuggestedSpace, tryUpdateSpace, serializePlan, parsePlan} from '../lib/drivewayPlanner.js';
import {fitDrivewayCamera, worldToScreen, screenToWorld} from '../lib/drivewayCamera.js';
import DrivewayIllustration from './DrivewayIllustration.jsx';

const HEIGHT=320, DRAFT_KEY='parkshare:illustrated-driveway-review:v1';
const initialPlan=()=>{const plan=createExamplePlan();return {...plan,spots:plan.spots.map((s,index)=>({...s,x:index%2===0?-1.45:1.55,y:index<2?3:-2.5,length:5.2,forRent:false}))};};
const labelFor=spot=>{let value=Number(spot.label),label='';while(value>0){value--;label=String.fromCharCode(65+value%26)+label;value=Math.floor(value/26);}return label;};
const centreOf=points=>({x:points.reduce((n,p)=>n+p.x,0)/points.length,y:points.reduce((n,p)=>n+p.y,0)/points.length});
const dimensions=plan=>plan.boundary.length===4?{width:String(Math.round(Math.hypot(plan.boundary[1].x-plan.boundary[0].x,plan.boundary[1].y-plan.boundary[0].y)*100)/100),length:String(Math.round(Math.hypot(plan.boundary[2].x-plan.boundary[1].x,plan.boundary[2].y-plan.boundary[1].y)*100)/100)}:{width:'6.5',length:'12'};

export default function IllustratedDrivewayPlanner(){
  const [plan,setPlan]=useState(initialPlan),[width,setWidth]=useState(560),[view,setView]=useState(null);
  const [editing,setEditing]=useState(false),[sizing,setSizing]=useState(false),[selectedId,setSelectedId]=useState(null);
  const [size,setSize]=useState({width:'6.5',length:'12'}),[dirty,setDirty]=useState(false);
  const [notice,setNotice]=useState('Tap a spot to choose For rent or Private.');
  const frame=useRef(null),svg=useRef(null),drag=useRef(null);
  const viewport={width,height:HEIGHT};
  const fitted=useMemo(()=>fitDrivewayCamera(plan.boundary,{width,height:HEIGHT,angle:0}),[plan.boundary,width]);
  const camera=view||fitted||{x:0,y:0,span:35,bearing:0};
  const scale=width/camera.span,selected=plan.spots.find(s=>s.id===selectedId)||null;
  const validation=useMemo(()=>validatePlan(plan),[plan]);
  const geometryIssues=validation.issues.filter(issue=>!issue.startsWith('Select at least one space'));
  const rented=plan.spots.filter(s=>s.forRent).length;
  const screen=point=>worldToScreen(point,camera,viewport)||{x:-1000,y:-1000};
  const path=points=>points.map(point=>{const p=screen(point);return `${p.x},${p.y}`;}).join(' ');
  useEffect(()=>{
    const measure=()=>{const next=svg.current?.getBoundingClientRect().width;if(next>0)setWidth(next);};
    measure();const observer=typeof ResizeObserver==='function'?new ResizeObserver(measure):null;observer?.observe(frame.current);
    window.addEventListener('resize',measure);return()=>{observer?.disconnect();window.removeEventListener('resize',measure);};
  },[]);
  function change(next,message){setPlan({...next,confirmed:false});setDirty(true);if(message)setNotice(message);}
  function toggle(id){change(updateSpace(plan,id,{forRent:!plan.spots.find(s=>s.id===id).forRent}));}
  function activate(id){if(editing)setSelectedId(id);else toggle(id);}
  function openEditor(){setSizing(false);if(editing){drag.current=null;setEditing(false);setView(null);setNotice('Tap spots to choose For rent or Private.');return;}setEditing(true);setSelectedId(plan.spots.some(s=>s.id===selectedId)?selectedId:plan.spots[0]?.id||null);setNotice('Select a spot, then drag it or use the controls below.');}
  function add(){const result=addSuggestedSpace(plan,{angle:0});setEditing(true);setSelectedId(result.spot?.id||plan.spots[0]?.id||null);if(!result.changed){setSizing(true);setNotice(`${result.reason} Adjust the driveway size if more space is available.`);return;}change(result.plan,`Spot ${labelFor(result.spot)} added as Private.`);setView(null);}
  function remove(){if(!selected)return;const next=removeSpace(plan,selected.id);change(next,`Spot ${labelFor(selected)} removed. Other spots are kept.`);setSelectedId(next.spots[0]?.id||null);}
  function edit(id,patch,quiet=false){const result=tryUpdateSpace(plan,id,patch);if(result.changed)change(result.plan,quiet?undefined:'Spot updated. Check vehicle fit and access before saving.');else if(result.reason)setNotice(result.reason);}
  function nudge(x,y){if(selected)edit(selected.id,{x:selected.x+x,y:selected.y+y});}
  function updateSize(){
    const w=Number(size.width),length=Number(size.length);
    if(!size.width||!size.length||!Number.isFinite(w)||!Number.isFinite(length)||w<2.7||w>25||length<5.5||length>40){setNotice('Enter a width of 2.7–25 m and a length of 5.5–40 m.');return;}
    const c=plan.boundary.length?centreOf(plan.boundary):{x:0,y:0};
    const boundary=[{x:c.x-w/2,y:c.y-length/2},{x:c.x+w/2,y:c.y-length/2},{x:c.x+w/2,y:c.y+length/2},{x:c.x-w/2,y:c.y+length/2}];
    change({...plan,boundary},'Driveway size updated. Your spots and rental choices are kept.');setView(null);
  }
  function world(event,current){const bounds=svg.current.getBoundingClientRect(),vp=current?.viewport||viewport;return screenToWorld({x:(event.clientX-bounds.left)*vp.width/bounds.width,y:(event.clientY-bounds.top)*vp.height/bounds.height},current?.camera||camera,vp);}
  function pointerDown(event,spot){if(!editing||event.button!==0)return;const start=world(event);if(!start)return;event.stopPropagation();setSelectedId(spot.id);drag.current={pointer:event.pointerId,start,spot,camera:{...camera},viewport:{...viewport},moved:false};svg.current.setPointerCapture?.(event.pointerId);}
  function pointerMove(event){const current=drag.current;if(!current||current.pointer!==event.pointerId)return;const point=world(event,current);if(!point)return;if(Math.hypot(point.x-current.start.x,point.y-current.start.y)>.1)current.moved=true;if(current.moved)edit(current.spot.id,{x:current.spot.x+point.x-current.start.x,y:current.spot.y+point.y-current.start.y},true);}
  function pointerUp(event){const current=drag.current;if(!current||current.pointer!==event.pointerId)return;drag.current=null;if(svg.current?.hasPointerCapture?.(event.pointerId))svg.current.releasePointerCapture(event.pointerId);}
  function pointerCancel(event){const current=drag.current;if(!current||current.pointer!==event.pointerId)return;if(current.moved)change(updateSpace(plan,current.spot.id,{x:current.spot.x,y:current.spot.y}),'Move cancelled. The spot is back in its original position.');drag.current=null;if(svg.current?.hasPointerCapture?.(event.pointerId))svg.current.releasePointerCapture(event.pointerId);}
  function save(){try{window.localStorage.setItem(DRAFT_KEY,JSON.stringify({version:1,plan:serializePlan(plan)}));setDirty(false);setNotice('Layout saved on this device for review. No listing has been published.');}catch{setNotice('This browser could not save your layout. Keep this page open to continue.');}}
  function load(){
    if(dirty&&!window.confirm('Replace this unsaved layout with your saved illustrated layout?'))return;
    try{const raw=window.localStorage.getItem(DRAFT_KEY);if(!raw){setNotice('No illustrated layout saved on this device yet.');return;}
      if(raw.length>110000)throw Error('Oversized draft');const draft=JSON.parse(raw),saved=draft.version===1&&typeof draft.plan==='string'?parsePlan(draft.plan):null;
      if(!saved||saved.source!=='illustration'||saved.anchor!==null||saved.address!=='')throw Error('Invalid illustrated draft');
      drag.current=null;setPlan({...saved,confirmed:false});setSize(dimensions(saved));setView(null);setEditing(false);setSizing(false);setSelectedId(null);setDirty(false);setNotice('Illustrated layout reopened. Check your spots before saving.');
    }catch{setNotice('This saved illustrated layout could not be opened.');}
  }
  return <div className="driveway-planner">
    <header className="dp-header"><a href="/hosts"><img src="/brand/myparkshare-logo-hd.webp" alt="MyParkShare"/></a><a href="/hosts">Back to hosting</a></header>
    <main className="dp-main"><p className="dp-review-note"><img src="/icons/icon-192x192.png" alt=""/>Design preview · saved on this device only</p>
      <section className="dp-card"><h1>Choose your parking spots</h1><p className="dp-intro">Your driveway. Choose the spots you want to rent.</p>
        <p className="dp-source">Illustrated driveway layout · adjust it to match your driveway</p>
        <div className="dp-map-frame" ref={frame}><svg ref={svg} className="dp-canvas" data-fitted={!view} data-view-span={camera.span} viewBox={`0 0 ${width} ${HEIGHT}`} style={{touchAction:editing?'none':'pan-y'}} role="group" aria-label="Illustrated driveway parking layout" onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerCancel}>
          <rect width={width} height={HEIGHT} fill="#eee9df"/><DrivewayIllustration boundary={plan.boundary} camera={camera} viewport={viewport}/>
          {plan.spots.map(spot=>{const c=screen(spot),height=spot.length*scale,tall=height>=46;return <g key={spot.id} data-spot-id={spot.id} className={`dp-spot ${spot.forRent?'is-rentable':'is-private'} ${editing&&spot.id===selectedId?'is-selected':''}`} role="button" tabIndex="0" aria-label={`Spot ${labelFor(spot)}, ${spot.forRent?'for rent':'private'}`} aria-pressed={editing?selectedId===spot.id:spot.forRent} onPointerDown={event=>pointerDown(event,spot)} onClick={()=>activate(spot.id)} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();activate(spot.id);}}}>
            <polygon points={path(spotCorners(spot))}/><g pointerEvents="none"><text x={c.x} y={c.y+(tall?-height/2+13:4)} className="dp-spot-label">{tall?'Spot ':''}{labelFor(spot)}</text>
              {tall&&spot.forRent?<image href="/car-icon.png" x={c.x-11} y={c.y-11} width="22" height="22"/>:tall?<text className="dp-lock" x={c.x} y={c.y+5}>×</text>:null}
              {tall?<text x={c.x} y={c.y+height/2-7} className="dp-spot-status">{spot.forRent?'FOR RENT':'PRIVATE'}</text>:null}</g>
          </g>;})}
        </svg><div className="dp-zoom"><button type="button" aria-label="Zoom in" onClick={()=>setView({...camera,span:Math.max(4,camera.span*.8)})}>+</button><button type="button" aria-label="Zoom out" onClick={()=>setView({...camera,span:Math.min(150,camera.span/.8)})}>−</button></div></div>
        <p className="dp-instruction">{editing?'Select a spot, then drag it or use the controls below.':<>Tap a spot to switch between <strong>For rent</strong> and <strong>Private</strong>.</>}</p>
        <div className="dp-spot-chips" aria-label="Parking spots">{plan.spots.map(spot=><button key={spot.id} type="button" aria-label={`Toggle spot ${labelFor(spot)}`} aria-pressed={spot.forRent} className={spot.forRent?'is-rentable':'is-private'} onClick={()=>toggle(spot.id)}><strong>Spot {labelFor(spot)}</strong><span>{spot.forRent?'For rent':'Private'}</span></button>)}</div>
        <div className="dp-count-row"><strong className="dp-count">{rented} of {plan.spots.length} spots marked for rent</strong><div className="dp-layout-tools"><button type="button" className="dp-text-button" onClick={()=>setView(null)}>Fit layout</button><button type="button" className="dp-text-button" aria-expanded={sizing} onClick={()=>setSizing(v=>!v)}>Adjust layout</button></div></div>
        <div className="dp-edit-actions"><button type="button" onClick={add}>+ Add spot</button><button type="button" aria-expanded={editing} onClick={openEditor}>{editing?'Done editing':'Edit spots'}</button></div>
        {editing?<section className="dp-spot-editor" aria-label="Edit individual parking spots"><label>Selected spot<select value={selected?.id||''} disabled={!plan.spots.length} onChange={event=>setSelectedId(event.target.value)}>{!plan.spots.length?<option value="">No spots yet</option>:null}{plan.spots.map(spot=><option key={spot.id} value={spot.id}>Spot {labelFor(spot)}</option>)}</select></label>
          <div className="dp-move-controls"><span>Move spot</span>{[['←','left',-.25,0],['↑','up',0,.25],['↓','down',0,-.25],['→','right',.25,0]].map(([text,name,x,y])=><button key={name} type="button" aria-label={`Move selected spot ${name}`} disabled={!selected} onClick={()=>nudge(x,y)}>{text}</button>)}</div>
          <div className="dp-spot-edit-buttons"><button type="button" disabled={!selected} onClick={()=>edit(selected.id,{angle:selected.angle-15})}>Turn left</button><button type="button" disabled={!selected} onClick={()=>edit(selected.id,{angle:selected.angle+15})}>Turn right</button><button type="button" disabled={!selected} onClick={remove}>Remove spot</button></div>
          <p>New spots start Private. Keep each spot inside the driveway without overlapping another spot.</p></section>:null}
        {sizing?<section className="dp-adjustments" aria-label="Driveway size"><p>Adjust the usable driveway size. Your existing spots stay in place.</p><div className="dp-size-fields"><label>Driveway width (m)<input type="number" min="2.7" max="25" step=".1" value={size.width} onChange={event=>setSize(s=>({...s,width:event.target.value}))}/></label><label>Driveway length (m)<input type="number" min="5.5" max="40" step=".1" value={size.length} onChange={event=>setSize(s=>({...s,length:event.target.value}))}/></label></div><button type="button" onClick={updateSize}>Update driveway size</button></section>:null}
        <p className="dp-notice" role="status">{notice}</p>{geometryIssues.length?<p className="dp-error" role="alert">{geometryIssues[0]} Check your layout before saving.</p>:null}
        <label className="dp-confirm"><input type="checkbox" checked={plan.confirmed} disabled={!validation.valid||editing} onChange={event=>{setPlan(p=>({...p,confirmed:event.target.checked}));setDirty(true);}}/>These spots fit vehicles and allow safe access.</label>
        <div className="dp-footer-actions"><button type="button" className="dp-primary" disabled={!validation.valid||!plan.confirmed||editing} onClick={save}>Save layout</button><button type="button" className="dp-text-button" onClick={load}>Open saved layout</button></div>
        <p className="dp-help">This is a layout illustration. Check it against your actual driveway. This preview does not publish a listing.</p>
      </section>
    </main>
  </div>;
}
