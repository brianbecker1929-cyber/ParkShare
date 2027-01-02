export const LEGAL_POLICY_PREVIEW = typeof __PARKSHARE_LEGAL_QA__ !== 'undefined' && __PARKSHARE_LEGAL_QA__ === true;
export const LEGAL_ACCEPTANCE_QA = typeof __PARKSHARE_LEGAL_ACCEPTANCE_QA__ !== 'undefined' && __PARKSHARE_LEGAL_ACCEPTANCE_QA__ === true;
export const LEGAL_POLICY_VERSION = typeof __PARKSHARE_LEGAL_VERSION__ !== 'undefined' ? __PARKSHARE_LEGAL_VERSION__ : '2027-01-01-draft';
// Retained local names keep existing checkout callbacks and historical QA tests compatible.
export const LEGAL_DRAFT_VERSION = LEGAL_POLICY_VERSION;
export const LEGAL_POLICY_FINAL_RELEASE = typeof __PARKSHARE_LEGAL_FINAL__ !== 'undefined' && __PARKSHARE_LEGAL_FINAL__ === true;
export const LEGAL_POLICY_PUBLISHED = typeof __PARKSHARE_LEGAL_PUBLISHED__ !== 'undefined' && __PARKSHARE_LEGAL_PUBLISHED__ === true;
export const LEGAL_POLICY_CUSTOMER_SERVICE_EMAIL = LEGAL_POLICY_FINAL_RELEASE ? 'customerservice@myparkshare.ca' : 'info@myparkshare.ca';
export const LEGAL_POLICY_EFFECTIVE_DATE = 'January 11, 2027';
export const LEGAL_SUPPLIER_ADDRESS = typeof __PARKSHARE_LEGAL_SUPPLIER_ADDRESS__ !== 'undefined' ? __PARKSHARE_LEGAL_SUPPLIER_ADDRESS__ : '';
export const LEGACY_LEGAL_ARCHIVE = '/legal/versions/legacy-2027-01-01';

export function legalAgreementPath(kind) {
  if (!['terms','privacy','payments','liability','cancellations'].includes(kind)) return '/terms';
  // Viewing a proposed replacement must never silently change the contract
  // accepted by a legacy checkout while activation is still pending.
  if (LEGAL_POLICY_PREVIEW && !LEGAL_ACCEPTANCE_QA) {
    return `${LEGACY_LEGAL_ARCHIVE}/${kind === 'cancellations' ? 'terms' : kind}.html`;
  }
  return LEGAL_ACCEPTANCE_QA ? `/legal/versions/${LEGAL_DRAFT_VERSION}/${kind}.html` : `/${kind}`;
}

export function legalAcceptancePayload(accepted) {
  return LEGAL_ACCEPTANCE_QA ? {acceptTerms: accepted === true, releaseId: LEGAL_DRAFT_VERSION} : undefined;
}

export async function recordLegalAcceptance(client, userId, accepted, fetcher = fetch) {
  if (!LEGAL_ACCEPTANCE_QA) return null;
  if (accepted !== true) throw Error('Review and accept the booking policies before continuing.');
  const {data,error} = await client.auth.getSession();
  const session = data?.session;
  if (error || !session?.access_token || session.user?.id !== userId) throw Error('Your account changed. Sign in again before accepting the policies.');
  const response = await fetcher('/api/legal-acceptance', {
    method:'POST',cache:'no-store',headers:{Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'},
    body:JSON.stringify(legalAcceptancePayload(accepted)),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.acceptance?.id || body.acceptance.releaseId !== LEGAL_DRAFT_VERSION) {
    throw Error(body.error || 'We could not confirm policy acceptance. Please try again.');
  }
  return body.acceptance;
}
