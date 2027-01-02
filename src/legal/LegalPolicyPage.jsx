import React, {useEffect, useRef} from 'react';
import {LEGAL_DRAFT_DOCUMENTS, LEGAL_DRAFT_VERSION} from './policyContent.js';
import './LegalPolicyPage.css';
import {SUPPORT_EMAIL,SUPPORT_PHONE,SUPPORT_PHONE_URI} from '../lib/supportContact.js';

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
 * Read-only draft policy body. The application supplies its existing Header and
 * Footer and controls whether this QA-only presentation can be reached.
 * onNavigate receives (policyId, canonicalPath); ordinary links work without it.
 */
export default function LegalPolicyPage({kind = 'terms', onNavigate}) {
  const policy = LEGAL_DRAFT_DOCUMENTS.find(document => document.id === kind) || LEGAL_DRAFT_DOCUMENTS[0];
  const title = useRef(null);

  useEffect(() => {
    title.current?.focus({preventScroll: true});
  }, [policy.id]);

  return <div className="ps-legal-draft" data-legal-version={LEGAL_DRAFT_VERSION}>
    <div className="ps-legal-draft-notice" role="note" aria-label="QA draft notice">
      <strong>QA draft — not yet effective</strong>
      <p>These proposed policies are dated January 1, 2027 and are available for review. They have not been adopted. Existing Reservations keep the terms accepted for their booking.</p>
    </div>

    <div className="ps-legal-draft-contact" aria-label="Business contact">
      <strong>ESKA Technologies Inc.</strong>
      <span><a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a></span>
      <span><a href={SUPPORT_PHONE_URI}>{SUPPORT_PHONE}</a></span>
    </div>

    <div className="ps-legal-draft-layout">
      <nav id="legal-documents" className="ps-legal-draft-navigation" aria-label="MyParkShare legal policies">
        <p className="ps-legal-draft-eyebrow">Legal documents</p>
        {LEGAL_DRAFT_DOCUMENTS.map(document => <PolicyLink key={document.id} policy={document}
          active={document.id === policy.id} onNavigate={onNavigate} />)}
      </nav>

      <article className="ps-legal-draft-document" aria-labelledby={`legal-draft-title-${policy.id}`}>
        <header className="ps-legal-draft-document-header">
          <p className="ps-legal-draft-eyebrow">Legal document {LEGAL_DRAFT_DOCUMENTS.indexOf(policy) + 1} of {LEGAL_DRAFT_DOCUMENTS.length}</p>
          <h1 id={`legal-draft-title-${policy.id}`} ref={title} tabIndex={-1}>{policy.title}</h1>
          <p className="ps-legal-draft-date">Draft dated January 1, 2027. Effective date has not been set.</p>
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
