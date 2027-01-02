import React, {useEffect, useRef} from 'react';
import {LEGAL_DRAFT_DOCUMENTS, LEGAL_DRAFT_VERSION} from './policyContent.js';
import {LEGAL_PUBLISHED_DOCUMENTS} from './publishedPolicyContent.js';
import {LEGAL_POLICY_FINAL_RELEASE,LEGAL_POLICY_PUBLISHED,LEGAL_POLICY_VERSION,LEGAL_POLICY_EFFECTIVE_DATE,LEGAL_POLICY_CUSTOMER_SERVICE_EMAIL,LEGAL_SUPPLIER_ADDRESS} from '../lib/legalPolicy.js';
import './LegalPolicyPage.css';
import {SUPPORT_PHONE,SUPPORT_PHONE_URI,PLATFORM_GST_HST_NUMBER} from '../lib/supportContact.js';

const navigationLabels = {
  terms: 'Terms of Service',
  payments: 'Payments and Host Payouts',
  cancellations: 'Cancellations and Refunds',
  liability: 'Safety, Insurance and Liability',
  privacy: 'Privacy Policy',
};

function policyAnchor(documentId, sectionId) {
  return `${documentId}-${sectionId.toLowerCase()}`;
}

function PolicyLink({policy, active, onNavigate}) {
  function navigate(event) {
    if (typeof onNavigate !== 'function' || event.defaultPrevented || event.button !== 0
      || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onNavigate(policy.id, policy.slug);
  }

  return <a href={policy.slug} onClick={navigate} aria-current={active ? 'page' : undefined}>
    <span aria-hidden="true" className="ps-legal-draft-nav-marker" />
    {navigationLabels[policy.id]}
  </a>;
}

function PolicyBlock({block, sectionTitle}) {
  if (block.type === 'list') {
    return <ul>{block.items.map((item, index) => <li key={index}>{item}</li>)}</ul>;
  }
  if (block.type === 'table') {
    return <div className="ps-legal-draft-table-wrap">
      <table>
        <caption>{sectionTitle}</caption>
        <thead><tr>{block.headers.map((header, index) => <th key={index} scope="col">{header}</th>)}</tr></thead>
        <tbody>{block.rows.map((row, rowIndex) => <tr key={rowIndex}>
          {row.map((cell, columnIndex) => <td key={columnIndex}>{cell}</td>)}
        </tr>)}</tbody>
      </table>
    </div>;
  }
  return <p>{block.text}</p>;
}

/**
 * Read-only policy body. The application supplies its existing Header and
 * Footer; the selected release and publication gates determine the notice.
 * onNavigate receives (policyId, canonicalPath); ordinary links work without it.
 */
export default function LegalPolicyPage({kind = 'terms', onNavigate}) {
  const finalRelease=LEGAL_POLICY_FINAL_RELEASE === true;
  const published=finalRelease && LEGAL_POLICY_PUBLISHED === true;
  const documents=finalRelease ? LEGAL_PUBLISHED_DOCUMENTS : LEGAL_DRAFT_DOCUMENTS;
  const version=finalRelease ? LEGAL_POLICY_VERSION : LEGAL_DRAFT_VERSION;
  const policy = documents.find(document => document.id === kind) || documents[0];
  const title = useRef(null);

  useEffect(() => {
    title.current?.focus({preventScroll: true});
  }, [policy.id]);

  return <div className="ps-legal-draft" data-legal-version={version} data-legal-status={published ? 'published' : finalRelease ? 'final-preview' : 'draft'}>
    <div className="ps-legal-draft-notice" role="note" aria-label={published ? 'Policy effective date' : finalRelease ? 'Final release preview notice' : 'QA draft notice'}>
      <strong>{published ? `Effective ${LEGAL_POLICY_EFFECTIVE_DATE}` : finalRelease ? 'Final release preview — not yet published' : 'QA draft — not yet effective'}</strong>
      <p>{published
        ? 'These policies apply to new acceptances for this version. Existing Reservations keep the terms accepted for their booking.'
        : finalRelease
          ? `The final policies are prepared for release. Planned effective date: ${LEGAL_POLICY_EFFECTIVE_DATE}, subject to publication. Existing Reservations keep the terms accepted for their booking.`
          : 'These proposed policies are dated January 1, 2027 and are available for review. They have not been adopted. Existing Reservations keep the terms accepted for their booking.'}</p>
    </div>

    <div className="ps-legal-draft-contact" aria-label="Business contact">
      <strong>ESKA Technologies Inc.</strong>
      <span><a href={`mailto:${LEGAL_POLICY_CUSTOMER_SERVICE_EMAIL}`}>{LEGAL_POLICY_CUSTOMER_SERVICE_EMAIL}</a></span>
      <span><a href={SUPPORT_PHONE_URI}>{SUPPORT_PHONE}</a></span>
      {LEGAL_POLICY_FINAL_RELEASE && <span>MyParkShare platform GST/HST registration: {PLATFORM_GST_HST_NUMBER}</span>}
      {LEGAL_POLICY_FINAL_RELEASE && LEGAL_SUPPLIER_ADDRESS && <span>{LEGAL_SUPPLIER_ADDRESS}</span>}
    </div>

    <div className="ps-legal-draft-layout">
      <nav id="legal-documents" className="ps-legal-draft-navigation" aria-label="MyParkShare legal policies">
        <p className="ps-legal-draft-eyebrow">Legal documents</p>
        {documents.map(document => <PolicyLink key={document.id} policy={document}
          active={document.id === policy.id} onNavigate={onNavigate} />)}
      </nav>

      <article className="ps-legal-draft-document" aria-labelledby={`legal-draft-title-${policy.id}`}>
        <header className="ps-legal-draft-document-header">
          <p className="ps-legal-draft-eyebrow">Legal document {documents.indexOf(policy) + 1} of {documents.length}</p>
          <h1 id={`legal-draft-title-${policy.id}`} ref={title} tabIndex={-1}>{policy.title}</h1>
          <p className="ps-legal-draft-date">{published
            ? `Effective ${LEGAL_POLICY_EFFECTIVE_DATE}. Version ${version}.`
            : finalRelease
              ? `Planned effective date: ${LEGAL_POLICY_EFFECTIVE_DATE}. Publication pending. Version ${version}.`
              : 'Draft dated January 1, 2027. Effective date has not been set.'}</p>
        </header>

        <details className="ps-legal-draft-contents" key={policy.id}>
          <summary>On this page</summary>
          <nav aria-label={`Sections in ${policy.title}`}>
            <ol>{policy.sections.map(section => <li key={section.id}>
              <a href={`#${policyAnchor(policy.id, section.id)}`}>{section.id}. {section.title}</a>
            </li>)}</ol>
          </nav>
        </details>

        {policy.sections.map(section => <section key={section.id} id={policyAnchor(policy.id, section.id)}
          className="ps-legal-draft-section" aria-labelledby={`${policyAnchor(policy.id, section.id)}-title`}>
          <h2 id={`${policyAnchor(policy.id, section.id)}-title`}>{section.id}. {section.title}</h2>
          {section.blocks.map((block, index) => <PolicyBlock key={index} block={block} sectionTitle={section.title} />)}
        </section>)}

        <a className="ps-legal-draft-back" href="#legal-documents">Back to legal documents ↑</a>
      </article>
    </div>
  </div>;
}
