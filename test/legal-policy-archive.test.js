import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {LEGAL_DRAFT_RELEASE} from '../shared/legalRelease.js';
import {LEGAL_DRAFT_DOCUMENTS,LEGAL_DRAFT_VERSION} from '../src/legal/policyContent.js';

const sha=value=>createHash('sha256').update(value).digest('hex');
test('the recorded release identifies the exact retained policy copies',async()=>{
  assert.equal(LEGAL_DRAFT_RELEASE.id,LEGAL_DRAFT_VERSION);
  assert.equal(LEGAL_DRAFT_RELEASE.sourceSha256,sha(JSON.stringify(LEGAL_DRAFT_DOCUMENTS)));
  assert.deepEqual(LEGAL_DRAFT_RELEASE.documents.map(x=>x.id),LEGAL_DRAFT_DOCUMENTS.map(x=>x.id));
  for(const document of LEGAL_DRAFT_RELEASE.documents) {
    const html=await readFile(new URL('../public'+document.url,import.meta.url),'utf8');
    assert.equal(sha(html),document.sha256);
    assert.match(html,/QA review draft — not yet effective/);
    assert.doesNotMatch(html,/Part F|F1\.|Draft status and proposed business decisions|Airbnb|<script/i);
  }
  assert.equal(LEGAL_DRAFT_RELEASE.bundleSha256,sha(JSON.stringify(LEGAL_DRAFT_RELEASE.documents)));
});
test('legacy policy copies remain separate from the unadopted replacement',async()=>{
  const base=new URL('../public/legal/versions/legacy-2027-01-01/',import.meta.url);
  const manifest=JSON.parse(await readFile(new URL('manifest.json',base),'utf8'));
  assert.equal(manifest.legacyGuestVersion,'guest-checkout-2026-12-31');
  for(const document of manifest.documents) {
    const html=await readFile(new URL(document.id+'.html',base),'utf8');
    assert.equal(sha(html),document.sha256);
    assert.match(html,/Archived legal text/);
    assert.doesNotMatch(html,/2027-01-01-draft/);
  }
});
