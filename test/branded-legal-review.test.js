import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM,VirtualConsole} from 'jsdom';
import {buildBrandedLegalReview,reviewRouteFile,BRANDED_REVIEW_CSP} from '../scripts/build-branded-legal-review.mjs';
import {PARKSHARE_ROUTES} from '../src/lib/routes.js';
import {readOnlyMarkup,createPublicRenderer} from '../scripts/public-content.mjs';

let files,byName,originalFetch,networkCalls=0;
const flags=['VERCEL_ENV','VITE_LEGAL_POLICY_PREVIEW','LEGAL_POLICY_LOCAL_PREVIEW','VITE_LEGAL_ACCEPTANCE_QA_ENABLED','LEGAL_POLICY_QA_ENABLED','VITE_SUPABASE_URL','VITE_SUPABASE_ANON_KEY','STRIPE_SECRET_KEY','VITE_LEGAL_POLICY_VERSION','LEGAL_SUPPLIER_ADDRESS','VITE_LEGAL_SUPPLIER_ADDRESS'];
const previous=new Map(flags.map(name=>[name,process.env[name]]));
const domFor=path=>new JSDOM(byName.get(reviewRouteFile(path)).data,{url:'https://staged-review.invalid'+path,virtualConsole:new VirtualConsole()});
before(async()=>{
 originalFetch=globalThis.fetch;globalThis.fetch=()=>{networkCalls++;throw Error('No network is allowed while staging the website');};
 Object.assign(process.env,{VERCEL_ENV:'production',VITE_LEGAL_POLICY_PREVIEW:'false',LEGAL_POLICY_LOCAL_PREVIEW:'false',VITE_LEGAL_ACCEPTANCE_QA_ENABLED:'true',LEGAL_POLICY_QA_ENABLED:'true',
  VITE_SUPABASE_URL:'https://fake-live-project.invalid',VITE_SUPABASE_ANON_KEY:'synthetic-never-ship-this-key',STRIPE_SECRET_KEY:'sk_live_synthetic_never_ship',LEGAL_SUPPLIER_ADDRESS:'DO NOT DISPLAY INHERITED ADDRESS',VITE_LEGAL_SUPPLIER_ADDRESS:'DO NOT DISPLAY INHERITED ADDRESS'});
 files=await buildBrandedLegalReview();byName=new Map(files.map(file=>[file.file,file]));
});
after(()=>{globalThis.fetch=originalFetch;for(const [name,value]of previous)if(value===undefined)delete process.env[name];else process.env[name]=value;});

test('every public route has the authored branded shell, staged notice and all five working policy links',()=>{
 for(const route of PARKSHARE_ROUTES.filter(route=>!route.private)){
  assert.ok(byName.has(reviewRouteFile(route.path)),route.path);
  const dom=domFor(route.path),document=dom.window.document;
  assert.equal(document.querySelectorAll('.ps-header').length,1,route.path);assert.equal(document.querySelectorAll('.ps-footer').length,1,route.path);
  assert.ok(document.querySelector('.ps-footer-v2-brand img[src="/brand/myparkshare-logo-hd.webp"]'));
  assert.ok(document.querySelector('.ps-footer-v2-powered img[src="/brand/eska-footer.webp"]'));
  for(const path of ['/terms','payments','cancellations','liability','privacy'].map(value=>value.startsWith('/')?value:'/'+value))assert.ok(document.querySelector(`.ps-footer a[href="${path}"]`),`${route.path}: ${path}`);
  assert.equal(document.querySelector('[data-public-overview]'),null);assert.equal(document.querySelector('#public-document'),null);assert.ok(document.querySelector('.ps-staged-review'));assert.ok(document.querySelector('.ps-staged-menu summary'));
  assert.equal(document.querySelector('meta[name="robots"]').content,'noindex,nofollow');
  assert.ok(document.querySelector('.ps-header a[href="/help"]'),route.path+' Help');assert.ok(document.querySelector('.ps-header a[href="/trust-and-safety"]'),route.path+' Trust');
  dom.window.close();
 }
 for(const route of PARKSHARE_ROUTES.filter(route=>route.private))assert.equal(byName.has(reviewRouteFile(route.path)),false,route.path);
});

test('the public policy page uses its real non-landing Header variant, while ordinary public rendering remains opt-in',async()=>{
 const dom=domFor('/terms');const labels=[...dom.window.document.querySelector('.ps-desktop-guest-nav').children].map(element=>element.textContent.trim());
 assert.equal(labels[0],'Find Parking');assert.match(labels[1],/^Discover/);assert.equal(labels[2],'Become a Host');dom.window.close();
 const renderer=await createPublicRenderer();try{
  const html=renderer.render(PARKSHARE_ROUTES.find(route=>route.path==='/terms')).html;
  assert.ok(!html.includes('class="ps-staged-review"'),'The staged site banner is not added to normal production rendering');
 }finally{await renderer.close();}
});

test('the static deployment cannot inherit application bootstrap, APIs, credentials, forms or jobs',()=>{
 const terms=domFor('/terms');
 assert.match(terms.window.document.body.textContent,/Planned effective date: January 11, 2027/);
 assert.match(terms.window.document.body.textContent,/customerservice@myparkshare.ca/);
 assert.doesNotMatch(terms.window.document.body.textContent,/DO NOT DISPLAY INHERITED ADDRESS/);terms.window.close();
 for(const version of ['2027-01-02','2027-01-11'])assert.ok(byName.has(`legal/versions/${version}/manifest.json`));
 assert.equal(networkCalls,0);assert.equal(process.env.VERCEL_ENV,'production','The generator restores the calling process flags');
 assert.ok(!files.some(file=>/^(?:api|\.vercel|node_modules)\//.test(file.file)||/\.(?:m?js|tsx?|jsx)$/.test(file.file)));
 for(const file of files.filter(file=>file.file.endsWith('.html'))){
  const dom=new JSDOM(file.data,{virtualConsole:new VirtualConsole()}),document=dom.window.document;
  assert.equal(document.querySelector('script,iframe,video,audio,form,base'),null,file.file);
  assert.equal(document.querySelector('[data-home-hydration],#root'),null,file.file);
  for(const control of document.querySelectorAll('input,select,textarea,button'))assert.equal(control.disabled,true,file.file);
  dom.window.close();
 }
 const text=files.filter(file=>file.encoding!=='base64').map(file=>file.data).join('\n');
 for(const secret of ['synthetic-never-ship-this-key','sk_live_synthetic_never_ship','fake-live-project.invalid'])assert.ok(!text.includes(secret));
 const config=JSON.parse(byName.get('vercel.json').data);assert.equal(config.framework,null);assert.equal(config.buildCommand,'');assert.equal(config.installCommand,'');assert.equal(config.crons,undefined);assert.equal(config.env,undefined);assert.equal(config.functions,undefined);
 assert.equal(config.headers[0].headers.find(header=>header.key==='Content-Security-Policy').value,BRANDED_REVIEW_CSP);
 for(const directive of ["script-src 'none'","connect-src 'none'","form-action 'none'","frame-src 'none'"])assert.ok(BRANDED_REVIEW_CSP.includes(directive));
 assert.equal(byName.get('robots.txt').data,'User-agent: *\nDisallow: /\n');
});

test('all referenced local images and responsive alternatives are packaged with the exact site styles',async()=>{
 for(const route of PARKSHARE_ROUTES.filter(route=>!route.private)){
  const dom=domFor(route.path);
  for(const image of dom.window.document.querySelectorAll('[src],[srcset]')){
   const paths=[...(image.hasAttribute('src')?[image.getAttribute('src')]:[]),...(image.getAttribute('srcset')||'').split(',').filter(Boolean).map(part=>part.trim().split(/\s+/)[0])];
   for(const path of paths)if(path.startsWith('/'))assert.ok(byName.has(path.slice(1)),`${route.path}: ${path}`);
  }
  dom.window.close();
 }
 const logo=byName.get('brand/myparkshare-logo-hd.webp');assert.equal(logo.encoding,'base64');assert.deepEqual(Buffer.from(logo.data,'base64'),await readFile(new URL('../public/brand/myparkshare-logo-hd.webp',import.meta.url)));
 const css=files.find(file=>/^assets\/branded-review-.+\.css$/.test(file.file)).data;
 const indexCss=await readFile(new URL('../src/index.css',import.meta.url),'utf8');
 assert.ok(css.includes(indexCss));assert.ok(css.includes(await readFile(new URL('../src/legal/LegalPolicyPage.css',import.meta.url),'utf8')));
 const footerRules=[...indexCss.matchAll(/\.ps-footer-v2-column button\s*\{([^}]+)\}/g)].map(match=>match[1]);
 assert.ok(css.includes(`.ps-footer-v2-column a[data-public-action]{${footerRules[0]}`),'Converted footer anchors retain the exact desktop font, color and spacing');
 assert.ok(css.includes(`@media(max-width:768px){.ps-footer-v2-column a[data-public-action]{${footerRules[1]}`),'Mobile footer sizing follows the exact source rule');
 for(const match of css.matchAll(/url\(\s*['"]?(\/[^'"\s)]+)['"]?\s*\)/gi))assert.ok(byName.has(match[1].slice(1)),match[1]);
});

test('policy placement renders the real account and final-review wording without recording an agreement',()=>{
 const dom=domFor('/policy-placement'),document=dom.window.document;
 for(const id of ['driver-signup','host-signup','driver-booking','host-application'])assert.ok(document.getElementById(id));
 assert.match(document.getElementById('driver-signup').textContent,/before each booking/);assert.match(document.getElementById('host-signup').textContent,/Host responsibilities/);
 assert.match(document.getElementById('driver-booking').textContent,/selected space, arrival and departure, total price and cancellation deadline/);
 assert.match(document.getElementById('host-application').textContent,/authority to offer the space/);
 assert.equal(document.querySelectorAll('input[type="checkbox"]').length,4);assert.ok([...document.querySelectorAll('input')].every(input=>input.disabled&&!input.checked));
 for(const anchor of document.querySelectorAll('main a[href]'))assert.ok(['/terms','/payments','/cancellations','/liability','/privacy'].includes(anchor.getAttribute('href')));
 dom.window.close();
});

test('public fallback navigation maps the website legal and support labels to their actual routes',()=>{
 const mapping=[['Terms &amp; Conditions','/terms'],['Terms of Service','/terms'],['Payments &amp; Host Payouts','/payments'],['Cancellations &amp; Refunds','/cancellations'],['Safety &amp; Liability','/liability'],['Privacy Policy','/privacy'],['About Us','/about'],['Help &amp; FAQ','/help']];
 for(const [label,path]of mapping)assert.match(readOnlyMarkup(`<button>${label}</button>`),new RegExp(`href="${path}"`));
});
