import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {transform} from 'esbuild';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {SUPPORT_EMAIL,SUPPORT_PHONE,SUPPORT_PHONE_URI,PLATFORM_GST_HST_NUMBER} from '../src/lib/supportContact.js';

const source=await readFile(new URL('../src/App.jsx',import.meta.url),'utf8');
const paletteStart=source.indexOf('const C = {');
const C=new Function(source.slice(paletteStart,source.indexOf('};',paletteStart)+2)+';return C;')();
const state=initial=>[typeof initial==='function'?initial():initial,()=>{}];
const pieces={
  footer:['function HomeFooter(','// Render outside the scrolling nav row'],
  trust:['const TRUST_SECTIONS =','// ─── About page'],
  help:['const HELP_DATA =','function ContactPage('],
  contact:['function ContactPage(','// ─── Extend Session'],
};
const compiled=Object.fromEntries(await Promise.all(Object.entries(pieces).map(async([name,[start,end]])=>{
  const from=source.indexOf(start);
  return [name,(await transform(source.slice(from,source.indexOf(end,from)),{loader:'jsx'})).code];
})));
function component(kind,preview,{finalRelease=false,published=false,supplierAddress=''}={}){
  const values={React,C,LEGAL_POLICY_PREVIEW:preview,LEGAL_POLICY_FINAL_RELEASE:finalRelease,LEGAL_POLICY_PUBLISHED:published,LEGAL_POLICY_EFFECTIVE_DATE:'January 11, 2027',LEGAL_POLICY_CUSTOMER_SERVICE_EMAIL:finalRelease?'customerservice@myparkshare.ca':SUPPORT_EMAIL,LEGAL_SUPPLIER_ADDRESS:supplierAddress,SUPPORT_EMAIL,SUPPORT_PHONE,SUPPORT_PHONE_URI,PLATFORM_GST_HST_NUMBER,
    useState:state,useRef:value=>({current:value}),useEffect:()=>{},Header:()=>null,HomeFooter:()=>null,
    ContactField:()=>null,ResponsiveMascot:()=>null};
  const name={footer:'HomeFooter',trust:'TrustPage',help:'HelpPage',contact:'ContactPage'}[kind];
  return new Function(...Object.keys(values),compiled[kind]+`;return {Component:${name}${kind==='help'?',data:HELP_DATA':''}};`)(...Object.values(values));
}
function walk(node,out=[]){
  if(!React.isValidElement(node))return out;
  out.push(node);for(const child of React.Children.toArray(node.props.children))walk(child,out);return out;
}
const text=node=>typeof node==='string'?node:React.isValidElement(node)?React.Children.toArray(node.props.children).map(text).join(''):'';
const policyKinds=['terms','payments','cancellations','liability','privacy'];

test('the shared branded footer exposes five policy destinations only in the new policy preview',()=>{
  const images=[];
  for(const preview of [false,true]){
    const {Component}=component('footer',preview),destinations=[];
    const tree=Component({onLegalClick:kind=>destinations.push(kind)});
    const legal=walk(tree).find(node=>node.props.className==='ps-footer-v2-column'&&React.Children.toArray(node.props.children).some(child=>child.type==='strong'&&text(child)==='Legal'));
    const controls=walk(legal).filter(node=>node.type==='button');
    assert.deepEqual(controls.map(text),preview?[
      'Terms of Service','Payments & Host Payouts','Cancellations & Refunds','Safety & Liability','Privacy Policy',
    ]:['Terms & Conditions','Privacy Policy']);
    controls.forEach(control=>control.props.onClick());
    assert.deepEqual(destinations,preview?policyKinds:['terms','privacy']);
    assert.equal(tree.props.className,'ps-footer ps-footer-v2');
    images.push(walk(tree).filter(node=>node.type==='img').map(node=>node.props.src));
  }
  assert.deepEqual(images[0],images[1],'The existing logo and ESKA brand artwork remain unchanged.');
});

test('Trust keeps the existing page design and routes its QA policy links to the matching documents',()=>{
  for(const preview of [false,true]){
    const {Component}=component('trust',preview),destinations=[];
    const tree=Component({onLegalClick:kind=>destinations.push(kind)});
    const closing=walk(tree).find(node=>node.props.className==='ps-trust-v2-closing');
    const controls=walk(closing).filter(node=>node.props.className==='ps-trust-v2-legal-link');
    controls.forEach(control=>control.props.onClick());
    assert.deepEqual(destinations,preview?['terms','cancellations','liability']:['terms']);
    const markup=renderToStaticMarkup(tree);
    assert.match(markup,/ps-trust-v2-hero/);
    if(preview){assert.match(markup,/does not provide insurance or a damage guarantee/);assert.match(markup,/Review proposed MyParkShare policies/);}
    else{assert.doesNotMatch(markup,/does not provide insurance or a damage guarantee/);assert.match(markup,/Review MyParkShare Legal &amp; T\/C/);}
  }
});

test('Help offers all five QA policy links while keeping existing Production answers unchanged',()=>{
  const baseline=component('help',false),qa=component('help',true),destinations=[];
  const answer=(data,question)=>data.flatMap(category=>category.groups.flatMap(group=>group.items)).find(item=>item.q===question)?.a;
  const old=baseline.Component({}),updated=qa.Component({onLegalClick:kind=>destinations.push(kind)});
  assert.equal(walk(old).some(node=>node.props['aria-label']==='Proposed booking policies'),false);
  const guide=walk(updated).find(node=>node.props['aria-label']==='Proposed booking policies');
  assert.ok(guide);assert.match(text(guide),/not yet effective/);
  walk(guide).filter(node=>node.type==='button').forEach(button=>button.props.onClick());
  assert.deepEqual(destinations,policyKinds);
  assert.equal(answer(baseline.data,'Do I need a MyParkShare account?'),'Certain MyParkShare features, including making reservations and managing listings, may require an account.');
  assert.match(answer(qa.data,'Do I need a MyParkShare account?'),/without creating an account or password/);
  assert.match(answer(qa.data,'Where can I find my reservation?'),/private booking-management link/);
  assert.match(answer(qa.data,'How do I contact a Host?'),/Guest checkout does not include account messaging/);
  assert.match(answer(qa.data,'Can I extend my parking time?'),/even when a price cap makes the extension free/);
  assert.match(answer(qa.data,'What if the parking space isn\'t available when I arrive?'),/appropriate partial refund/);
  assert.match(answer(qa.data,'Does MyParkShare charge Hosts a fee?'),/15%.*added to the Driver/);
  assert.match(answer(qa.data,'Does MyParkShare provide insurance or a damage guarantee?'),/^No\./);
  assert.equal(answer(baseline.data,'Does MyParkShare provide insurance or a damage guarantee?'),undefined);
});

test('the Contact card adds the owner-approved phone only in policy preview without inventing an address',()=>{
  for(const preview of [false,true]){
    const {Component}=component('contact',preview);
    const card=walk(Component({})).find(node=>node.props.className==='ps-contact-details');
    const links=walk(card).filter(node=>node.type==='a');
    assert.deepEqual(links.map(node=>node.props.href),preview?[`mailto:${SUPPORT_EMAIL}`,SUPPORT_PHONE_URI]:[`mailto:${SUPPORT_EMAIL}`]);
    if(preview)assert.equal(text(links[1]),'416-670-0559');
    assert.doesNotMatch(text(card),/GST\/HST registration|799251640RT0001/);
    assert.equal(walk(card).some(node=>node.type==='address'),false);
  }
});

test('final-mode Contact uses customer service and the approved phone while omitting an unavailable business address',()=>{
  const supplied='100 Test Avenue\nExample City, ON A1A 1A1';
  for(const supplierAddress of ['', '   ', null, {}, supplied]){
    const {Component}=component('contact',true,{finalRelease:true,supplierAddress});
    const card=walk(Component({})).find(node=>node.props.className==='ps-contact-details');
    const links=walk(card).filter(node=>node.type==='a');
    assert.deepEqual(links.map(node=>node.props.href),['mailto:customerservice@myparkshare.ca',SUPPORT_PHONE_URI]);
    assert.equal(text(links[0]),'customerservice@myparkshare.ca');
    assert.equal(text(links[1]),'416-670-0559');
    assert.match(text(card),/ESKA Technologies Inc\. \(MyParkShare platform\) GST\/HST registration: 799251640RT0001/);
    const address=walk(card).find(node=>node.type==='address');
    if(supplierAddress===supplied){
      assert.ok(address);assert.equal(text(address),supplied);
      assert.equal(address.props.className,'ps-contact-business-address');
      assert.equal(address.props['aria-label'],'Business contact address');
    }else{
      assert.equal(address,undefined);
      assert.doesNotMatch(text(card),/address (?:missing|pending|unavailable)|Test Avenue/i);
    }
  }
  const {Component}=component('contact',false,{supplierAddress:supplied});
  assert.equal(walk(Component({})).some(node=>node.type==='address'),false,'Legacy mode does not expose new-mode contact details.');
});

test('policy page colours use the same official palette as the shared site shell',async()=>{
  const css=await readFile(new URL('../src/legal/LegalPolicyPage.css',import.meta.url),'utf8');
  assert.match(css,/^@import url\('https:\/\/fonts\.googleapis\.com\/css2\?family=Poppins/);
  for(const [variable,brand] of [['navy','navy'],['paper','warmWhite'],['amber','amber'],['moss','moss'],['muted','muted']]){
    assert.equal(css.match(new RegExp(`--legal-${variable}:\\s*(#[0-9a-f]+)`,'i'))?.[1].toLowerCase(),C[brand].toLowerCase());
  }
});

test('the final release uses current policy wording while QA still identifies publication as pending',()=>{
  for(const published of [false,true]){
    const mode={finalRelease:true,published};
    const trust=component('trust',true,mode).Component({});
    const trustMarkup=renderToStaticMarkup(trust);
    assert.match(trustMarkup,/Review MyParkShare policies/);
    assert.doesNotMatch(trustMarkup,/proposed/i);
    const help=component('help',true,mode);
    const tree=help.Component({});
    const guide=walk(tree).find(node=>node.props['aria-label']==='Booking policies');
    assert.ok(guide);
    assert.doesNotMatch(text(guide),/proposed/i);
    assert.match(text(guide),/January 11, 2027/);
    if(published){
      assert.match(text(guide),/Effective January 11, 2027/);
      assert.doesNotMatch(text(guide),/not yet published|planned|subject to publication/i);
    }else{
      assert.match(text(guide),/Final release preview — not yet published/);
      assert.match(text(guide),/Planned effective date: January 11, 2027, subject to publication/);
    }
    const answers=help.data.flatMap(category=>category.groups.flatMap(group=>group.items));
    assert.doesNotMatch(answers.find(item=>item.q==="What if the parking space isn't available when I arrive?").a,/proposed/i);
    assert.match(answers.find(item=>item.q==='Do I need a MyParkShare account?').a,/your full name, email and vehicle details/);
  }
});
