import test from 'node:test';
import assert from 'node:assert/strict';
import {legalPreviewBuildEnabled,legalAcceptanceBuildEnabled,LEGAL_QA_PROJECT_ID,LEGAL_QA_DATABASE_URL} from '../shared/legalPolicyPreview.js';

const qa={VITE_LEGAL_POLICY_PREVIEW:'true',VERCEL_ENV:'preview',VERCEL_PROJECT_ID:LEGAL_QA_PROJECT_ID,VITE_SUPABASE_URL:LEGAL_QA_DATABASE_URL};
test('policy review requires isolated preview metadata and never activates in production',()=>{
  assert.equal(legalPreviewBuildEnabled({}),false);
  assert.equal(legalPreviewBuildEnabled(qa),true);
  for(const changed of [{VERCEL_ENV:'production'},{VERCEL_PROJECT_ID:'production-project'},{VITE_SUPABASE_URL:'https://another.supabase.co'}]) {
    assert.equal(legalPreviewBuildEnabled({...qa,...changed}),false);
  }
  assert.equal(legalPreviewBuildEnabled({...qa,LEGAL_POLICY_LOCAL_PREVIEW:'true',VERCEL_ENV:'production'}),false);
});
test('showing draft policies does not itself activate acceptance',()=>{
  assert.equal(legalAcceptanceBuildEnabled(qa),false);
  assert.equal(legalAcceptanceBuildEnabled({...qa,VITE_LEGAL_ACCEPTANCE_QA_ENABLED:'true'}),true);
  assert.equal(legalAcceptanceBuildEnabled({...qa,VERCEL_ENV:'production',VITE_LEGAL_ACCEPTANCE_QA_ENABLED:'true'}),false);
});
