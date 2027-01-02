// Build the authored public website as a read-only staged policy review.
// The deployed files have no application bootstrap, APIs, provider keys or jobs.
import {readFile,writeFile,mkdir,mkdtemp,rm,readdir,realpath} from 'node:fs/promises';
import {join,dirname,resolve,extname,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {JSDOM,VirtualConsole} from 'jsdom';
import {PARKSHARE_ROUTES,SITE_ORIGIN} from '../src/lib/routes.js';
import {LEGAL_FINAL_VERSION,legalBuildDefines} from '../shared/legalPolicyPreview.js';
import {createPublicRenderer,readOnlyMarkup,escapeHtml} from './public-content.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const REVIEW_ORIGIN='https://staged-review.invalid';
const legalIds=['terms','payments','cancellations','liability','privacy'];
const CSP="default-src 'none'; script-src 'none'; connect-src 'none'; form-action 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; frame-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";
export const BRANDED_REVIEW_CSP=CSP;
export const reviewRouteFile=path=>path==='/'?'index.html':path.slice(1)+'.html';
const binaryExtensions=new Set(['.png','.jpg','.jpeg','.webp','.avif','.gif','.ico','.woff','.woff2','.ttf','.mp4','.pdf']);
const assetExtensions=new Set([...binaryExtensions,'.svg','.css','.html','.json','.webmanifest']);
// DOM parsing never loads resources or executes scripts. CSS is kept verbatim;
// jsdom's partial CSS grammar is not the browser layout validation gate.
const pageDom=html=>new JSDOM(html,{url:REVIEW_ORIGIN,virtualConsole:new VirtualConsole()});
const cssReferences=css=>[...css.matchAll(/url\(\s*['"]?([^'"\s)]+)['"]?\s*\)/gi)].map(match=>match[1]);

const previewCss=`
.ps-skip-link:not(:focus){clip-path:inset(50%);width:1px;height:1px;overflow:hidden;white-space:nowrap}
.ps-staged-review{font-family:'Poppins',sans-serif;background:#fff8e1;color:#0e1b2e;border-bottom:2px solid #ffc107;padding:12px max(16px,calc((100% - 1120px)/2));font-size:12px;line-height:1.65}
.ps-staged-review p{margin:3px 0 8px}.ps-staged-review a{color:#0e1b2e;font-weight:700;text-decoration:underline}.ps-staged-review strong{font-size:13px}
.ps-staged-menu{position:relative;max-width:1120px;margin:auto}.ps-staged-menu summary{display:inline-block;min-height:36px;padding:6px 13px;border:1.5px solid #0e1b2e;border-radius:999px;background:#ffc107;cursor:pointer;font-weight:700;list-style:none}
.ps-staged-menu nav{display:flex;flex-wrap:wrap;gap:5px 16px;padding:12px 0 2px}.ps-staged-menu nav a{min-height:36px;padding:6px 0}.ps-staged-menu a:focus-visible,.ps-staged-menu summary:focus-visible{outline:3px solid #356a9b;outline-offset:3px}
.ps-staged-placement{max-width:1120px;margin:auto;padding:28px 20px 60px;font-family:'Poppins',sans-serif;color:#0e1b2e}.ps-staged-placement h1{font-size:clamp(23px,3vw,30px);line-height:1.3}.ps-staged-placement h2{font-size:18px}.ps-staged-placement section{padding:20px;margin:20px 0;background:white;border:1px solid #e3ddc9;border-radius:12px}.ps-staged-placement p{font-size:13px;line-height:1.7}.ps-staged-placement a{color:#3f7a5e}
.ps-staged-preview-unavailable{padding:20px;border:1px solid #e3ddc9;border-radius:12px;background:#faf7f0;color:#71695a;font-family:'Poppins',sans-serif;font-size:13px;line-height:1.6}
a[data-public-action]{text-decoration:none;display:inline-flex;align-items:center;justify-content:center}.ps-footer-v2-column a[data-public-action]{justify-content:flex-start}
#ps-staged-document>main{padding:24px;font-family:'Poppins',sans-serif;background:#faf7f0;color:#0e1b2e}
#ps-staged-document [data-public-faq]{max-width:1000px;margin:0 auto;padding:24px;color:#0e1b2e;background:#faf7f0;font:14px/1.65 'Poppins',sans-serif}
#ps-staged-document [data-public-faq] details{padding:12px 0;border-bottom:1px solid #e3ddc9}#ps-staged-document [data-public-faq] summary{cursor:pointer;font-weight:700}
body{font-family:'Poppins',sans-serif}button[disabled],input[disabled],select[disabled],textarea[disabled]{cursor:default}
`;

function footerAnchorStyles(css) {
  // Converted links must keep the locked website button typography and mobile
  // spacing. Read the current source declarations instead of restyling them.
  const rules=[...css.matchAll(/\.ps-footer-v2-column button\s*\{([^}]+)\}/g)].map(match=>match[1]);
  const hover=css.match(/\.ps-footer-v2-column button:hover\s*\{([^}]+)\}/)?.[1];
  const focus=css.match(/\.ps-footer-v2 button:focus-visible\s*\{([^}]+)\}/)?.[1];
  if(rules.length!==2||!hover||!focus)throw Error('The locked footer link styles could not be identified.');
  return `.ps-footer-v2-column a[data-public-action]{${rules[0]}display:inline-block;min-height:0;border-radius:0;text-decoration:none}.ps-footer-v2-column a[data-public-action]:hover{${hover}}@media(max-width:768px){.ps-footer-v2-column a[data-public-action]{${rules[1]}}.ps-footer-v2 a:focus-visible{${focus}}}`;
}

function reviewNotice(routes) {
  const menu=[['/','Home'],['/hosts','For Hosts'],['/drivers','For Drivers'],['/host-calculator','Earnings calculator'],['/help','Help'],['/trust-and-safety','Trust and Safety'],
    ['/terms','Terms'],['/payments','Payments'],['/cancellations','Cancellations and Refunds'],['/liability','Safety and Liability'],['/privacy','Privacy'],['/policy-placement','Where policies appear']];
  const allowed=new Set(routes.map(route=>route.path).concat('/policy-placement'));
  return `<aside class="ps-staged-review" role="note" aria-label="Staged website review"><strong>MyParkShare website policy review — not yet live</strong><p>Explore the proposed policies in the current website design. Sign-in, bookings, payments, contact forms and acceptance recording are unavailable. Existing Reservations keep their accepted terms.</p><details class="ps-staged-menu"><summary>☰ Browse this preview</summary><nav aria-label="Staged website navigation">${menu.filter(([path])=>allowed.has(path)).map(([path,label])=>`<a href="${path}">${label}</a>`).join('')}</nav></details></aside>`;
}

async function compiledAgreementExamples() {
  const directory=await mkdtemp(join(root,'node_modules/.cache/branded-agreement-'));
  try {
    const output=await build({entryPoints:[join(root,'src/components/LegalAgreement.jsx')],bundle:true,format:'esm',platform:'node',packages:'external',write:false,
      define:legalBuildDefines({LEGAL_POLICY_LOCAL_PREVIEW:'true',VITE_LEGAL_POLICY_PREVIEW:'true',VITE_LEGAL_ACCEPTANCE_QA_ENABLED:'true',VITE_LEGAL_POLICY_VERSION:LEGAL_FINAL_VERSION})});
    const entry=join(directory,'agreement.mjs');await writeFile(entry,output.outputFiles[0].text);
    const {default:Agreement,LegalAgreementText}=await import(pathToFileURL(entry).href);
    const account=role=>React.createElement('label',{style:{display:'flex',gap:10,alignItems:'flex-start',fontSize:13,lineHeight:1.65}},
      React.createElement('input',{type:'checkbox',disabled:true,checked:false,readOnly:true}),React.createElement('span',null,React.createElement(LegalAgreementText,{role,context:'account'})));
    const section=(id,title,description,example)=>React.createElement('section',{id},React.createElement('h2',null,title),React.createElement('p',null,description),example);
    const examples=React.createElement('div',{className:'ps-staged-placement'},
      React.createElement('h1',null,'Where the updated policies appear'),
      React.createElement('p',null,'These read-only examples use the actual agreement wording prepared for the website. The boxes cannot submit information or accept a contract. Links open the staged policy pages.'),
      section('driver-signup','Driver account sign-up','Shown after the Driver selects their account role and before account creation.',account('driver')),
      section('host-signup','Host account sign-up','Shown after the Host selects their account role and before account creation.',account('host')),
      section('driver-booking','Guest and registered Driver booking review','Shown with the selected space, arrival and departure, total price and cancellation deadline before payment.',React.createElement(Agreement,{checked:false,onChange(){},role:'driver',disabled:true,id:'staged-driver-booking'})),
      section('host-application','Host application review','Shown on the final listing review before a new Host application is submitted.',React.createElement(Agreement,{checked:false,onChange(){},role:'host',disabled:true,id:'staged-host-application'})),
      React.createElement('p',null,'Guest contact details are collected earlier in the booking flow. The final booking review is where the proposed booking policies are accepted after the reservation details are visible.'));
    return readOnlyMarkup(renderToStaticMarkup(examples));
  }finally{await rm(directory,{recursive:true,force:true});}
}

function sourceReferences(document) {
  const paths=[];
  for(const element of document.querySelectorAll('[src],[poster],[srcset],link[href],a[href]')) {
    for(const attribute of ['src','poster'])if(element.hasAttribute(attribute))paths.push(element.getAttribute(attribute));
    if(element.hasAttribute('srcset'))for(const candidate of element.getAttribute('srcset').split(','))paths.push(candidate.trim().split(/\s+/)[0]);
    if(element.matches('link[href],a[href]'))paths.push(element.getAttribute('href'));
  }
  for(const element of document.querySelectorAll('[style]'))paths.push(...cssReferences(element.getAttribute('style')));
  for(const element of document.querySelectorAll('style'))paths.push(...cssReferences(element.textContent));
  return paths;
}

function removeUnavailableContent(document,publicPaths) {
  for(const element of document.querySelectorAll('script,base,iframe,object,embed,video,audio')) {
    if(element.matches('iframe,video,audio')) {
      const note=document.createElement('p');note.className='ps-staged-preview-unavailable';note.textContent='Video and live features are unavailable in this staged review.';element.replaceWith(note);
    }else element.remove();
  }
  for(const element of document.querySelectorAll('*'))for(const attribute of [...element.attributes])if(/^on/i.test(attribute.name))element.removeAttribute(attribute.name);
  for(const anchor of document.querySelectorAll('a[href]')) {
    const raw=anchor.getAttribute('href');let target;
    try{target=new URL(raw,REVIEW_ORIGIN);}catch{anchor.removeAttribute('href');continue;}
    if(target.origin===SITE_ORIGIN)anchor.setAttribute('href',target.pathname+target.search+target.hash);
    if([REVIEW_ORIGIN,SITE_ORIGIN].includes(target.origin)) {
      const path=target.pathname.replace(/\/$/,'')||'/';
      if(path.startsWith('/api/')||(!publicPaths.has(path)&&!path.startsWith('/legal/versions/')&&!assetExtensions.has(extname(path)))) {
        anchor.removeAttribute('href');anchor.setAttribute('aria-disabled','true');
      }
    }
    if(/^(javascript|data):/i.test(raw)){anchor.removeAttribute('href');anchor.setAttribute('aria-disabled','true');}
  }
  for(const element of document.querySelectorAll('form')){const replacement=document.createElement('div');replacement.setAttribute('data-public-form','');replacement.innerHTML=element.innerHTML;element.replaceWith(replacement);}
  for(const element of document.querySelectorAll('button,input,select,textarea'))element.setAttribute('disabled','');
}

export async function buildBrandedLegalReview() {
  const previous=new Map();
  const flags={VITE_LEGAL_POLICY_PREVIEW:'true',LEGAL_POLICY_LOCAL_PREVIEW:'true',VERCEL_ENV:undefined,
    VITE_LEGAL_ACCEPTANCE_QA_ENABLED:'false',LEGAL_POLICY_QA_ENABLED:'false',VITE_LEGAL_POLICY_VERSION:LEGAL_FINAL_VERSION,
    LEGAL_SUPPLIER_ADDRESS:undefined,VITE_LEGAL_SUPPLIER_ADDRESS:undefined};
  for(const [name,value]of Object.entries(flags)){previous.set(name,process.env[name]);if(value===undefined)delete process.env[name];else process.env[name]=value;}
  let renderer;
  try {
    renderer=await createPublicRenderer();
    const routes=PARKSHARE_ROUTES.filter(route=>!route.private),publicPaths=new Set(routes.map(route=>route.path).concat('/policy-placement'));
    const cssImports=[...new Set([...globalStyleImports(await readFile(join(root,'src/main.jsx'),'utf8')),'src/legal/LegalPolicyPage.css'])];
    const styleSources=await Promise.all(cssImports.map(file=>readFile(join(root,file),'utf8')));
    const css=styleSources.join('\n')+'\n'+previewCss+'\n'+footerAnchorStyles(styleSources[cssImports.indexOf('src/index.css')]);
    const cssPath=`assets/branded-review-${createHash('sha256').update(css).digest('hex').slice(0,16)}.css`;
    const files=new Map([[cssPath,{file:cssPath,data:css}]]),references=new Set(cssReferences(css));
    // Preserve each authored page's own Header/Footer variant. The legal shell
    // supplies the ordinary public header only for app-only static routes.
    const home=renderer.render(routes.find(route=>route.path==='/'),{readOnlyNavigation:true}).html;
    const legalShell=renderer.render(routes.find(route=>route.path==='/terms'),{readOnlyNavigation:true}).html;
    const shell=pageDom(legalShell),header=shell.window.document.querySelector('.ps-header'),footer=shell.window.document.querySelector('.ps-footer');
    if(!header||!footer)throw Error('The current branded site Header and Footer could not be rendered.');
    const shellHeader=header.outerHTML,shellFooter=footer.outerHTML;shell.window.close();
    const notice=reviewNotice(routes);
    const placement=await compiledAgreementExamples();
    const entries=[...routes.map(route=>({route,html:route.path==='/'?home:renderer.render(route,{readOnlyNavigation:true}).html})),
      {route:{path:'/policy-placement',title:'Where Policies Appear | MyParkShare staged review',description:'Review where the proposed agreements appear during account, booking and Host application flows.'},html:legalShell,placement}];
    for(const entry of entries) {
      const dom=pageDom(entry.html),document=dom.window.document;
      // Exclude transient SEO/no-JS fallback styling from the staged website.
      const wrapper=document.getElementById('public-document');if(wrapper)wrapper.id='ps-staged-document';
      for(const overview of document.querySelectorAll('[data-public-overview]'))overview.remove();
      const currentHeader=document.querySelector('.ps-header,[data-public-header]');
      if(currentHeader?.hasAttribute('data-public-header'))currentHeader.outerHTML=shellHeader;
      else if(!currentHeader)document.body.insertAdjacentHTML('afterbegin',shellHeader);
      const currentFooter=document.querySelector('.ps-footer');
      if(!currentFooter)document.body.insertAdjacentHTML('beforeend',shellFooter);
      for(const logo of document.querySelectorAll('button.ps-footer-v2-logo')) {
        const link=document.createElement('a');for(const attribute of [...logo.attributes])if(!['type','disabled','aria-disabled'].includes(attribute.name))link.setAttribute(attribute.name,attribute.value);
        link.setAttribute('href','/');link.innerHTML=logo.innerHTML;logo.replaceWith(link);
      }
      if(entry.placement){const main=document.querySelector('main');if(!main)throw Error('The branded legal shell has no main content');main.innerHTML=entry.placement;}
      // The placement examples retain real component wording while opening the
      // proposed pages inside this staged website. Original archives stay exact.
      if(entry.placement)for(const anchor of document.querySelectorAll('main a[href]'))for(const id of legalIds)if(anchor.getAttribute('href')===`/legal/versions/${LEGAL_FINAL_VERSION}/${id}.html`)anchor.setAttribute('href','/'+id);
      removeUnavailableContent(document,publicPaths);
      document.body.insertAdjacentHTML('afterbegin',notice);
      const body=document.body.innerHTML;
      for(const path of sourceReferences(document))references.add(path);
      const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="description" content="${escapeHtml(entry.route.description||'Staged MyParkShare policy review')}"><title>${escapeHtml(entry.route.title)} — Staged review</title><link rel="icon" href="/icons/favicon.ico"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700;800&display=swap"><link rel="stylesheet" href="/${cssPath}"></head><body>${body}</body></html>\n`;
      files.set(reviewRouteFile(entry.route.path),{file:reviewRouteFile(entry.route.path),data:html});dom.window.close();
    }
    references.add('/icons/favicon.ico');
    // Include the retainable archives without rewriting their immutable bytes.
    for(const version of ['2027-01-01-draft','legacy-2027-01-01','2027-01-02',LEGAL_FINAL_VERSION])for(const name of await readdir(join(root,'public/legal/versions',version)))if(/\.html$|^manifest\.json$/.test(name))references.add(`/legal/versions/${version}/${name}`);
    const publicRoot=await realpath(join(root,'public'));
    for(const reference of references) {
      let target;try{target=new URL(reference,REVIEW_ORIGIN);}catch{continue;}
      if(target.origin!==REVIEW_ORIGIN||!assetExtensions.has(extname(target.pathname)))continue;
      const file=decodeURIComponent(target.pathname).replace(/^\/+/,''),candidate=resolve(publicRoot,file);
      if(!candidate.startsWith(publicRoot+sep)||file.startsWith('api/'))throw Error('A staged review asset is outside the public asset directory.');
      if(files.has(file))continue;
      const actual=await realpath(candidate);if(!actual.startsWith(publicRoot+sep))throw Error('A staged review asset leaves the public asset directory.');
      const bytes=await readFile(actual),binary=binaryExtensions.has(extname(file));
      files.set(file,{file,data:binary?bytes.toString('base64'):bytes.toString('utf8'),...(binary?{encoding:'base64'}:{})});
    }
    files.set('robots.txt',{file:'robots.txt',data:'User-agent: *\nDisallow: /\n'});
    const config={version:2,framework:null,buildCommand:'',installCommand:'',outputDirectory:'.',cleanUrls:true,headers:[{source:'/(.*)',headers:[
      {key:'X-Robots-Tag',value:'noindex, nofollow'},{key:'Content-Security-Policy',value:CSP},
      {key:'Referrer-Policy',value:'no-referrer'},{key:'X-Content-Type-Options',value:'nosniff'},
    ]}]};
    files.set('vercel.json',{file:'vercel.json',data:JSON.stringify(config,null,2)+'\n'});
    return [...files.values()].sort((a,b)=>a.file.localeCompare(b.file));
  }finally{
    await renderer?.close();
    for(const [name,value]of previous)if(value===undefined)delete process.env[name];else process.env[name]=value;
  }
}

function globalStyleImports(source) {
  return [...source.matchAll(/import\s+['"](.+?\.css)['"];?/g)].map(match=>'src/'+match[1].replace(/^\.\//,''));
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  const files=await buildBrandedLegalReview();
  if(process.argv.includes('--json'))process.stdout.write(JSON.stringify(files));
  else {
    const output=resolve(root,'../branded-legal-review');await rm(output,{recursive:true,force:true});await mkdir(output,{recursive:true});
    for(const file of files){const target=join(output,file.file);await mkdir(dirname(target),{recursive:true});await writeFile(target,file.encoding==='base64'?Buffer.from(file.data,'base64'):file.data);}
    console.log(`Prepared ${files.length} branded staged website files at ${output}`);
  }
}
