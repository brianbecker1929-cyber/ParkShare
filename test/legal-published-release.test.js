import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {LEGAL_PREVIOUS_PUBLISHED_RELEASE} from '../shared/legalPreviousRelease.js';
import {LEGAL_PUBLISHED_RELEASE} from '../shared/legalPublishedRelease.js';
import {LEGAL_PUBLISHED_DOCUMENTS} from '../src/legal/publishedPolicyContent.js';
import {LEGAL_DRAFT_DOCUMENTS} from '../src/legal/policyContent.js';
import {legalBuildDefines,legalProductionBuildEnabled,LEGAL_PRODUCTION_PROJECT_ID,LEGAL_PRODUCTION_DATABASE_URL} from '../shared/legalPolicyPreview.js';

const hash=value=>createHash('sha256').update(value).digest('hex');
test('the final archive has its own immutable hashes and discloses guest receipt names',async()=>{
 assert.equal(LEGAL_PUBLISHED_RELEASE.id,'2027-01-11');
 assert.equal(LEGAL_PUBLISHED_RELEASE.sourceSha256,hash(JSON.stringify(LEGAL_PUBLISHED_DOCUMENTS)));
 assert.equal(LEGAL_PUBLISHED_RELEASE.bundleSha256,hash(JSON.stringify(LEGAL_PUBLISHED_RELEASE.documents)));
 for(const doc of LEGAL_PUBLISHED_RELEASE.documents){
  const bytes=await readFile(new URL('../public'+doc.url,import.meta.url));assert.equal(hash(bytes),doc.sha256);
  assert.doesNotMatch(bytes.toString(),/QA review draft|proposed policy for new Reservations/);
 }
 assert.match(JSON.stringify(LEGAL_PUBLISHED_DOCUMENTS),/customerservice@myparkshare.ca/);
 assert.doesNotMatch(JSON.stringify(LEGAL_PUBLISHED_DOCUMENTS),/info@myparkshare.ca/);
 assert.match(JSON.stringify(LEGAL_PUBLISHED_DOCUMENTS),/Guest checkout requires your full name/);
 assert.match(JSON.stringify(LEGAL_PUBLISHED_DOCUMENTS),/your full name for the booking agreement and receipt/);
 assert.match(JSON.stringify(LEGAL_DRAFT_DOCUMENTS),/Guest checkout requires an email address/);
 assert.doesNotMatch(JSON.stringify(LEGAL_DRAFT_DOCUMENTS),/requires your full name/);
});
test('the earlier final archive remains byte-identical after preparing the January 11 release',async()=>{
 const prior=LEGAL_PREVIOUS_PUBLISHED_RELEASE;
 assert.equal(prior.id,'2027-01-02');
 assert.equal(prior.bundleSha256,'aedc3711088664a4bb8ba644c5fad2ccdaac5fcf0a6b1c929f39172b08f2573f');
 const manifest=JSON.parse(await readFile(new URL('../public/legal/versions/2027-01-02/manifest.json',import.meta.url),'utf8'));
 assert.deepEqual(manifest,prior);
 for(const document of prior.documents){
  const bytes=await readFile(new URL('../public'+document.url,import.meta.url));
  assert.equal(hash(bytes),document.sha256);
 }
});
const production={VERCEL_ENV:'production',VERCEL_PROJECT_ID:LEGAL_PRODUCTION_PROJECT_ID,SUPABASE_URL:LEGAL_PRODUCTION_DATABASE_URL,
 VITE_SUPABASE_URL:LEGAL_PRODUCTION_DATABASE_URL,STRIPE_SECRET_KEY:'sk_live_synthetic',LEGAL_POLICY_PRODUCTION_ENABLED:'true',
 VITE_LEGAL_POLICY_PRODUCTION_ENABLED:'true',LEGAL_SUPPLIER_ADDRESS:'TEST FIXTURE business address',VITE_LEGAL_SUPPLIER_ADDRESS:'TEST FIXTURE business address'};
test('production publication is explicit, isolated from QA and requires consistent supplier details',()=>{
 assert.equal(legalProductionBuildEnabled({}),false);assert.equal(legalProductionBuildEnabled(production),true);
 for(const bad of [{VERCEL_ENV:'preview'},{LEGAL_POLICY_QA_ENABLED:'true'},{STRIPE_SECRET_KEY:'sk_test_synthetic'},
  {VITE_SUPABASE_URL:'https://other.invalid'},{LEGAL_SUPPLIER_ADDRESS:''},{VITE_LEGAL_SUPPLIER_ADDRESS:'mismatch'},
  {VITE_LEGAL_POLICY_PRODUCTION_ENABLED:'false'}])assert.equal(legalProductionBuildEnabled({...production,...bad}),false);
 const definitions=legalBuildDefines(production);
 assert.equal(definitions.__PARKSHARE_LEGAL_PUBLISHED__,'true');assert.equal(definitions.__PARKSHARE_LEGAL_VERSION__,'"2027-01-11"');
 assert.equal(Object.values(definitions).some(value=>value.includes('sk_live_')),false,'No provider key enters browser definitions.');
 const qa=legalBuildDefines({VITE_LEGAL_POLICY_PREVIEW:'true',LEGAL_POLICY_LOCAL_PREVIEW:'true',VITE_LEGAL_POLICY_VERSION:'2027-01-11',VITE_LEGAL_ACCEPTANCE_QA_ENABLED:'true'});
 assert.equal(qa.__PARKSHARE_LEGAL_FINAL__,'true');assert.equal(qa.__PARKSHARE_LEGAL_PUBLISHED__,'false');
});
