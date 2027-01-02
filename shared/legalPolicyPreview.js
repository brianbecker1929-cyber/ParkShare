export const LEGAL_QA_PROJECT_ID = 'prj_HKX5OcxoBCUDEwqeDNsPD2vh87wC';
export const LEGAL_QA_DATABASE_URL = 'https://heqxirlsorcztsawaldg.supabase.co';
export const LEGAL_PRODUCTION_PROJECT_ID = 'prj_oGpk1UWJ0NfPfAIxBYQv6bkv437z';
export const LEGAL_PRODUCTION_DATABASE_URL = 'https://oyxrussraxjgqwzpwyca.supabase.co';
export const LEGAL_FINAL_VERSION = '2027-01-11';

export function legalProductionBuildEnabled(env = {}) {
  const address=typeof env.LEGAL_SUPPLIER_ADDRESS==='string'?env.LEGAL_SUPPLIER_ADDRESS.trim():'';
  return env.VITE_LEGAL_POLICY_PRODUCTION_ENABLED==='true' && env.LEGAL_POLICY_PRODUCTION_ENABLED==='true'
    && env.LEGAL_POLICY_QA_ENABLED!=='true' && env.VERCEL_ENV==='production'
    && env.VERCEL_PROJECT_ID===LEGAL_PRODUCTION_PROJECT_ID
    && env.SUPABASE_URL===LEGAL_PRODUCTION_DATABASE_URL && env.VITE_SUPABASE_URL===LEGAL_PRODUCTION_DATABASE_URL
    && /^(sk|rk)_live_[^\s]+$/.test(env.STRIPE_SECRET_KEY||'')
    && address.length>0 && address.length<=500 && !/[\x00-\x1f\x7f-\x9f\u2028\u2029]/.test(address)
    && env.VITE_LEGAL_SUPPLIER_ADDRESS===address;
}

// Compile a boolean only. Provider credentials never enter browser code.
export function legalPreviewBuildEnabled(env = {}) {
  if (legalProductionBuildEnabled(env)) return true;
  if (env.VITE_LEGAL_POLICY_PREVIEW !== 'true') return false;
  if (env.VERCEL_ENV === 'production') return false;
  if (!env.VERCEL_ENV && env.LEGAL_POLICY_LOCAL_PREVIEW === 'true') return true;
  return env.VERCEL_ENV === 'preview'
    && env.VERCEL_PROJECT_ID === LEGAL_QA_PROJECT_ID
    && (env.VITE_SUPABASE_URL || env.SUPABASE_URL) === LEGAL_QA_DATABASE_URL;
}

export function legalAcceptanceBuildEnabled(env = {}) {
  if (legalProductionBuildEnabled(env)) return true;
  return legalPreviewBuildEnabled(env) && env.VITE_LEGAL_ACCEPTANCE_QA_ENABLED === 'true';
}

export function legalBuildDefines(env = {}) {
  const view=legalPreviewBuildEnabled(env), acceptance=legalAcceptanceBuildEnabled(env);
  const published=legalProductionBuildEnabled(env);
  const final=view&&(published||env.VITE_LEGAL_POLICY_VERSION===LEGAL_FINAL_VERSION);
  const address=final?String(env.VITE_LEGAL_SUPPLIER_ADDRESS||'').trim():'';
  return {
    __PARKSHARE_LEGAL_QA__:JSON.stringify(view),
    __PARKSHARE_LEGAL_ACCEPTANCE_QA__:JSON.stringify(acceptance),
    __PARKSHARE_LEGAL_VERSION__:JSON.stringify(final?LEGAL_FINAL_VERSION:'2027-01-01-draft'),
    __PARKSHARE_LEGAL_FINAL__:JSON.stringify(final),
    __PARKSHARE_LEGAL_PUBLISHED__:JSON.stringify(published),
    __PARKSHARE_LEGAL_SUPPLIER_ADDRESS__:JSON.stringify(address),
  };
}
