import {LEGAL_DRAFT_DOCUMENTS} from './policyContent.js';

export const LEGAL_PUBLISHED_VERSION = '2027-01-11';
export const LEGAL_PUBLISHED_DATE_LABEL = 'January 11, 2027';
export const LEGAL_PUBLISHED_SUPPORT_EMAIL = 'customerservice@myparkshare.ca';

// Preserve the reviewed draft and its archive. The final release changes only
// the draft-status sentence, receipt-name disclosure and confirmed service contact.
const finalDocuments = structuredClone(LEGAL_DRAFT_DOCUMENTS);
for (const document of finalDocuments) for (const section of document.sections) for (const block of section.blocks) {
  if (block.type !== 'paragraph') continue;
  block.text = block.text
    .replaceAll('info@myparkshare.ca', LEGAL_PUBLISHED_SUPPORT_EMAIL)
    .replace('Guest checkout requires an email address,', 'Guest checkout requires your full name, an email address,')
    .replace('The rules below describe the proposed policy for new Reservations accepting this package.', 'The rules below apply to new Reservations accepting this policy version.')
    .replace('For guest checkout, we collect email, vehicle make, model, colour and licence plate;', 'For guest checkout, we collect your full name for the booking agreement and receipt, email, vehicle make, model, colour and licence plate;');
}
function freeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze); Object.freeze(value);
  }
  return value;
}
export const LEGAL_PUBLISHED_DOCUMENTS = freeze(finalDocuments);
