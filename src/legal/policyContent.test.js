import test from 'node:test';
import assert from 'node:assert/strict';
import {LEGAL_DRAFT_DOCUMENTS, LEGAL_DRAFT_VERSION} from './policyContent.js';

const policy = id => LEGAL_DRAFT_DOCUMENTS.find(document => document.id === id);
const section = id => LEGAL_DRAFT_DOCUMENTS.flatMap(document => document.sections).find(item => item.id === id);
const text = id => JSON.stringify(section(id).blocks);

test('the draft has five complete, separately addressable policies with stable clause identifiers', () => {
  assert.equal(LEGAL_DRAFT_VERSION, '2027-01-01-draft');
  assert.deepEqual(LEGAL_DRAFT_DOCUMENTS.map(document => [document.id, document.slug]), [
    ['terms', '/terms'], ['payments', '/payments'], ['cancellations', '/cancellations'],
    ['liability', '/liability'], ['privacy', '/privacy'],
  ]);
  for (const [index, [letter, count]] of [['A', 18], ['B', 7], ['C', 6], ['D', 5], ['E', 8]].entries()) {
    const document = LEGAL_DRAFT_DOCUMENTS[index];
    assert.ok(document.title.length > 0);
    assert.deepEqual(document.sections.map(item => item.id), Array.from({length: count}, (_, number) => `${letter}${number + 1}`));
    for (const item of document.sections) {
      assert.ok(item.title.length > 0 && item.blocks.length > 0);
      for (const block of item.blocks) {
        assert.ok(['paragraph', 'list', 'table'].includes(block.type));
        if (block.type === 'paragraph') assert.ok(block.text.trim().length > 0);
        if (block.type === 'list') assert.ok(block.items.length > 0 && block.items.every(value => value.trim().length > 0));
        if (block.type === 'table') {
          assert.ok(block.headers.every(value => value.trim().length > 0));
          assert.ok(block.rows.every(row => row.length === block.headers.length && row.every(value => value.trim().length > 0)));
        }
      }
    }
  }
});

test('native pricing and cancellation tables and the Host responsibility list remain structured', () => {
  const tables = LEGAL_DRAFT_DOCUMENTS.flatMap(document => document.sections.flatMap(item => item.blocks.filter(block => block.type === 'table')));
  assert.equal(tables.length, 2);
  assert.deepEqual(tables[0].rows.map(row => row[0]), ['Hourly', 'Daily', 'Weekly', 'Monthly']);
  assert.match(tables[0].rows[1][1], /24 elapsed hours/);
  assert.match(tables[0].rows[2][1], /168 elapsed hours/);
  assert.match(tables[0].rows[3][1], /not a fixed 30-day period/);
  assert.deepEqual(tables[1].rows.map(row => row.slice(0, 2)), [
    ['Less than 168 elapsed hours', 'At least 1 hour'],
    ['168 elapsed hours or longer', 'At least 24 hours'],
  ]);
  assert.equal(section('A9').blocks.find(block => block.type === 'list').items.length, 6);
});

test('public policy data excludes the draft introduction, internal decisions and reference material', () => {
  const publicText = JSON.stringify(LEGAL_DRAFT_DOCUMENTS);
  assert.doesNotMatch(publicText, /Airbnb|Part F|F1\.|F2\.|F3\.|F4\.|Brian Becker|Internal review notes|Basis and references|Draft status and proposed business decisions/);
  assert.doesNotMatch(publicText, /58d720bd|source-documents|github\.com|QA branch|GUEST_BOOKING_SECRET/);
});

test('guest access, additional time and existing cancellation protections are explicit', () => {
  assert.match(text('A5'), /without creating an account or password/);
  assert.match(text('A5'), /does not include account-only messaging or reviews/);
  assert.match(text('A5'), /private email link/);
  assert.match(text('A7'), /There is no automatic renewal/);
  assert.match(text('A8'), /Even an extension priced at zero dollars needs confirmation/);
  assert.match(text('C1'), /including after an extension/);
  assert.match(text('C2'), /A later staff response does not turn timely notice into late notice/);
  assert.match(text('B5'), /amounts already refunded count toward the total due/);
});

test('privacy notices identify private Host documents and actual third-party disclosures', () => {
  assert.match(text('E2'), /documents are stored privately in Supabase for authorized staff review/);
  assert.match(text('E2'), /not displayed with public listings/);
  assert.match(text('E2'), /Stripe also receives booking and vehicle metadata, including the licence plate/);
  assert.match(text('E6'), /Waze, Google Maps or Apple Maps/);
  assert.match(text('E6'), /Google Fonts or embedded YouTube content/);
  assert.match(text('E6'), /IP address and browser or device details/);
});

test('policy content is deeply immutable so page rendering cannot change accepted draft text', () => {
  const document = policy('terms');
  assert.ok(Object.isFrozen(LEGAL_DRAFT_DOCUMENTS));
  assert.ok(Object.isFrozen(document) && Object.isFrozen(document.sections));
  assert.ok(Object.isFrozen(section('A7').blocks.find(block => block.type === 'table').rows[0]));
  assert.throws(() => { section('A5').blocks[0].text = 'Changed'; }, TypeError);
});
