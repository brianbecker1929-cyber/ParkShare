// This review shares an existing TEST custom environment. Its private URL
// setting must never change the accepted review's APP_URL or production.
export function deploymentAppUrl(env) {
  const legalReview=env.VERCEL_GIT_COMMIT_REF==='feat/legal-policies-qa-20270101'&&env.LEGAL_POLICY_QA_ENABLED==='true';
  if(legalReview){
    if(env.VERCEL_ENV!=='preview'||env.VERCEL_PROJECT_ID!=='prj_HKX5OcxoBCUDEwqeDNsPD2vh87wC'
      ||env.SUPABASE_URL!=='https://heqxirlsorcztsawaldg.supabase.co'||env.VITE_SUPABASE_URL!==env.SUPABASE_URL
      ||!/^(sk|rk)_test_/.test(env.STRIPE_SECRET_KEY||'')
      ||env.LEGAL_POLICY_REVIEW_APP_URL!=='https://parkshare-qa-env-refund-review-eska-technologies.vercel.app'){
      throw Error('Legal release review requires the isolated Recovery/Test environment and its exact review URL.');
    }
    return env.LEGAL_POLICY_REVIEW_APP_URL;
  }
  const guestReview=env.VERCEL_GIT_COMMIT_REF === 'feat/guest-checkout-20261231';
  if (guestReview || env.VERCEL_GIT_COMMIT_REF === 'feat/long-stay-pricing-foundation-20261223') {
    if (env.VERCEL_ENV !== 'preview'
      || env.VERCEL_PROJECT_ID !== 'prj_HKX5OcxoBCUDEwqeDNsPD2vh87wC'
      || env.SUPABASE_URL !== 'https://heqxirlsorcztsawaldg.supabase.co'
      || env.VITE_SUPABASE_URL !== env.SUPABASE_URL
      || !/^(sk|rk)_test_/.test(env.STRIPE_SECRET_KEY || '')) {
      throw new Error(`${guestReview ? 'Guest checkout' : 'Pricing'} review requires the isolated QA Recovery database and Stripe Test mode.`);
    }
    // Guest cookies and payment returns stay on their exact review hostname.
    // The accepted pricing review retains its frozen Recovery entrypoint.
    return guestReview
      ? 'https://parkshare-qa-git-feat-guest-checkout-20261231-eska-technologies.vercel.app'
      : 'https://parkshare-qa-git-qa-recovery-preflight-oct27-eska-technologies.vercel.app';
  }
  const clockReview = env.VERCEL_ENV === 'preview'
    && env.VERCEL_PROJECT_ID === 'prj_HKX5OcxoBCUDEwqeDNsPD2vh87wC'
    && env.VERCEL_GIT_COMMIT_REF === 'fix/bug-005823-clock-change-nov18';
  if (!clockReview) return env.APP_URL;
  if (typeof env.CLOCK_CHANGE_REVIEW_APP_URL !== 'string' || !env.CLOCK_CHANGE_REVIEW_APP_URL.trim()) {
    throw new Error('Clock-change review APP_URL must be configured.');
  }
  return env.CLOCK_CHANGE_REVIEW_APP_URL;
}
