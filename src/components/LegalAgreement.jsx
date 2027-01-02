import React from 'react';
import {LEGAL_ACCEPTANCE_QA, LEGAL_POLICY_PREVIEW, LEGAL_POLICY_FINAL_RELEASE, LEGAL_POLICY_CUSTOMER_SERVICE_EMAIL, LEGAL_SUPPLIER_ADDRESS, legalAgreementPath} from '../lib/legalPolicy.js';
import {SUPPORT_EMAIL,SUPPORT_PHONE,PLATFORM_GST_HST_NUMBER} from '../lib/supportContact.js';

const link = (kind, label) => <a href={legalAgreementPath(kind)} target="_blank" rel="noopener noreferrer">{label}</a>;

export function LegalAgreementText({role='driver',context='booking'}) {
  if (!LEGAL_ACCEPTANCE_QA) return <>
    I have read and agree to the {link('liability','Disclaimer of Liability')} and {link('terms','Terms and Conditions')},
    and acknowledge the {link('privacy','Privacy Policy')}, as a {role === 'host' ? 'Host' : 'Driver'}.
  </>;
  return <>
    I agree to the {link('terms','Terms of Service')}, {link('payments','Payments and Host Payout Policy')},
    {' '}{link('cancellations','Cancellation and Refund Policy')}, and {link('liability','Parking Safety, Insurance and Liability Policy')}.
    {context === 'account' ? (role === 'host'
      ? ' I understand the Host responsibilities for authority, permissions, insurance and honouring confirmed reservations.'
      : ' I understand that I will review the space, times, total price and cancellation deadline before each booking.')
      : role === 'host' ? ' I confirm I have authority to offer the space, have checked permissions and insurance, and will honour confirmed reservations.'
        : ' I have reviewed the selected space, arrival and departure, total price and cancellation deadline.'}
    {' '}The {link('privacy','Privacy Policy')} explains information use and sharing.
  </>;
}

export default function LegalAgreement({checked,onChange,role='driver',disabled=false,id}) {
  return <div style={{margin:'14px 0',fontSize:13,lineHeight:1.65,color:'#0E1B2E'}}>
    <label style={{display:'flex',gap:10,alignItems:'flex-start',cursor:disabled?'default':'pointer'}}>
      <input id={id} type="checkbox" checked={checked} disabled={disabled} onChange={event=>onChange(event.target.checked)} style={{marginTop:5,flexShrink:0}} />
      <span><LegalAgreementText role={role}/></span>
    </label>
    {LEGAL_POLICY_FINAL_RELEASE && <p style={{fontSize:12,lineHeight:1.6,margin:'10px 0 0'}}>ESKA Technologies Inc., operator of MyParkShare · {LEGAL_POLICY_CUSTOMER_SERVICE_EMAIL} · {SUPPORT_PHONE} · Platform GST/HST registration: {PLATFORM_GST_HST_NUMBER}{LEGAL_SUPPLIER_ADDRESS ? ` · ${LEGAL_SUPPLIER_ADDRESS}` : ''}</p>}
    {LEGAL_POLICY_PREVIEW && !LEGAL_ACCEPTANCE_QA && <p style={{fontSize:12,margin:'8px 0 0'}}>The agreement above uses the existing policy version. <a href="/terms" target="_blank" rel="noopener noreferrer">Review the proposed updates</a>.</p>}
  </div>;
}
