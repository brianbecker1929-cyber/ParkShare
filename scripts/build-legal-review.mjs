// A static review can be shared without inheriting a project's live runtime
// credentials or moving any accepted QA aliases. It has no APIs or payment flow.
import {readFile,mkdir,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {LEGAL_DRAFT_RELEASE} from '../shared/legalRelease.js';
import {SUPPORT_EMAIL,SUPPORT_PHONE,SUPPORT_PHONE_URI} from '../src/lib/supportContact.js';

const root=fileURLToPath(new URL('../',import.meta.url));
const logoPath='brand/myparkshare-logo-hd.webp';
const navigation=LEGAL_DRAFT_RELEASE.documents.map(x=>`<a href="/${x.id}">${({terms:'Terms',payments:'Payments',cancellations:'Cancellations and Refunds',liability:'Safety and Liability',privacy:'Privacy'})[x.id]}</a>`).join(' ')+' <a href="/acceptance">Acceptance wording</a>';
const heading=`<header style="margin-bottom:18px"><a href="/terms"><img src="/${logoPath}" alt="MyParkShare" width="230" style="max-width:85%;height:auto"></a><p><strong>Policy review preview</strong> — Booking, sign-in and payment actions are disabled. Reviewing or checking an example box here does not submit or record an agreement.</p><p>ESKA Technologies Inc. — <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> — <a href="${SUPPORT_PHONE_URI}">${SUPPORT_PHONE}</a></p><nav aria-label="Policy review">${navigation}</nav></header>`;
const files=[];
for(const document of LEGAL_DRAFT_RELEASE.documents) {
  const original=await readFile(join(root,'public',document.url),'utf8');
  const page=original.replace('<main>','<main>'+heading).replace(/href="(terms|payments|cancellations|liability|privacy)\.html"/g,(_,id)=>`href="/${id}"`);
  files.push({file:document.id+'.html',data:page});
  files.push({file:document.url.slice(1),data:original});
  if(document.id==='terms')files.push({file:'index.html',data:page});
}

// Render the real proposed acceptance component, without shipping its JS.
const directory=await mkdtemp(join(root,'node_modules/.cache/legal-review-'));
try {
  const output=await build({entryPoints:[join(root,'src/components/LegalAgreement.jsx')],bundle:true,format:'esm',platform:'node',packages:'external',write:false,
    define:{__PARKSHARE_LEGAL_QA__:'true',__PARKSHARE_LEGAL_ACCEPTANCE_QA__:'true'}});
  const entry=join(directory,'agreement.mjs');await writeFile(entry,output.outputFiles[0].text);
  const {default:Agreement}=await import(pathToFileURL(entry).href);
  const driver=renderToStaticMarkup(React.createElement(Agreement,{checked:false,onChange(){},role:'driver',id:'driver-example'}));
  const host=renderToStaticMarkup(React.createElement(Agreement,{checked:false,onChange(){},role:'host',id:'host-example'}));
  const css='body{font:16px/1.7 Arial,sans-serif;background:#FAF7F0;color:#0E1B2E;margin:0}main{max-width:900px;padding:28px 22px;margin:auto}section,aside{background:white;padding:20px;border-radius:12px;margin:20px 0}aside{background:#FFF8E1}a{color:#27583d;overflow-wrap:anywhere}nav{display:flex;gap:14px;flex-wrap:wrap}h1{line-height:1.25}@media(max-width:600px){main{padding:16px}}';
  const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Acceptance wording — MyParkShare QA review</title><style>'+css+'</style></head><body><main>'+heading+'<aside role="note"><strong>QA draft — not yet effective</strong><p>These examples show the wording prepared for the final booking review and Host application. They do not submit information or accept any contract.</p></aside><h1>Proposed acceptance wording</h1><section><h2>Driver review before payment</h2>'+driver+'</section><section><h2>Host application review</h2>'+host+'</section><section><h2>Guest information notice</h2><p>Your email receives the private booking link. Your Host receives the vehicle details needed to identify your reservation. <a href="/privacy">Privacy Policy</a>. You will review and accept the booking policies before payment.</p></section></main></body></html>\n';
  files.push({file:'acceptance.html',data:html});
}finally{await rm(directory,{recursive:true,force:true});}
files.push({file:logoPath,data:(await readFile(join(root,'public',logoPath))).toString('base64'),encoding:'base64'});
files.push({file:'vercel.json',data:JSON.stringify({version:2,framework:null,buildCommand:'',installCommand:'',outputDirectory:'.',cleanUrls:true,headers:[{source:'/(.*)',headers:[
  {key:'X-Robots-Tag',value:'noindex, nofollow'},
  {key:'Content-Security-Policy',value:"default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'"},
]}]},null,2)});
if(process.argv.includes('--json'))process.stdout.write(JSON.stringify(files));
else {
  const output=join(root,'../static-legal-review');await mkdir(output,{recursive:true});
  for(const file of files){const target=join(output,file.file);await mkdir(join(target,'..'),{recursive:true});await writeFile(target,file.encoding==='base64'?Buffer.from(file.data,'base64'):file.data);}
  console.log(`Prepared ${files.length} static review files at ${output}`);
}
