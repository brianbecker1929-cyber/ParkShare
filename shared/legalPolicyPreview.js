export const LEGAL_QA_PROJECT_ID = 'prj_HKX5OcxoBCUDEwqeDNsPD2vh87wC';
export const LEGAL_QA_DATABASE_URL = 'https://heqxirlsorcztsawaldg.supabase.co';

// Compile a boolean only. Provider credentials never enter browser code.
export function legalPreviewBuildEnabled(env = {}) {
  if (env.VITE_LEGAL_POLICY_PREVIEW !== 'true') return false;
  if (env.VERCEL_ENV === 'production') return false;
  if (!env.VERCEL_ENV && env.LEGAL_POLICY_LOCAL_PREVIEW === 'true') return true;
  return env.VERCEL_ENV === 'preview'
    && env.VERCEL_PROJECT_ID === LEGAL_QA_PROJECT_ID
    && (env.VITE_SUPABASE_URL || env.SUPABASE_URL) === LEGAL_QA_DATABASE_URL;
}

export function legalAcceptanceBuildEnabled(env = {}) {
  return legalPreviewBuildEnabled(env) && env.VITE_LEGAL_ACCEPTANCE_QA_ENABLED === 'true';
}
