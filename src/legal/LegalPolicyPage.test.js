import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import React, {act} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createRoot} from 'react-dom/client';
import {JSDOM, VirtualConsole} from 'jsdom';
import {build} from 'esbuild';
import {LEGAL_DRAFT_DOCUMENTS} from './policyContent.js';
import {LEGAL_PUBLISHED_DOCUMENTS} from './publishedPolicyContent.js';

async function loadPolicyPage(define={}) {
  const built = await build({
    entryPoints: [new URL('./LegalPolicyPage.jsx', import.meta.url).pathname],
    bundle: true, platform: 'node', format: 'cjs', packages: 'external', write: false,
    loader: {'.css': 'empty'}, metafile: true,define,
  });
  const compiled = {exports: {}};
  new Function('require', 'module', 'exports', built.outputFiles[0].text)(createRequire(import.meta.url), compiled, compiled.exports);
  return {built,Component:compiled.exports.default};
}
const {built,Component:LegalPolicyPage}=await loadPolicyPage();

test('all five policy pages show the draft status, canonical navigation and complete clause anchors', () => {
  for (const document of LEGAL_DRAFT_DOCUMENTS) {
    const dom = new JSDOM(renderToStaticMarkup(React.createElement(LegalPolicyPage, {kind: document.id})));
    const page = dom.window.document;
    assert.equal(page.querySelector('h1').textContent, document.title);
    assert.match(page.querySelector('[aria-label="QA draft notice"]').textContent, /QA draft — not yet effective/);
    assert.match(page.body.textContent, /Effective date has not been set/);
    assert.doesNotMatch(page.querySelector('[aria-label="Business contact"]').textContent, /GST\/HST registration|799251640RT0001/);
    const links = [...page.querySelectorAll('nav[aria-label="MyParkShare legal policies"] > a')];
    assert.deepEqual(links.map(link => link.getAttribute('href')), LEGAL_DRAFT_DOCUMENTS.map(item => item.slug));
    assert.equal(links.filter(link => link.getAttribute('aria-current') === 'page').length, 1);
    assert.equal(links.find(link => link.getAttribute('aria-current') === 'page').getAttribute('href'), document.slug);
    const sections = [...page.querySelectorAll('article > section')];
    assert.equal(sections.length, document.sections.length);
    for (const item of document.sections) {
      const anchor = `${document.id}-${item.id.toLowerCase()}`;
      assert.ok(page.getElementById(anchor));
      assert.ok(page.querySelector(`a[href="#${anchor}"]`));
    }
    assert.equal(new Set([...page.querySelectorAll('[id]')].map(element => element.id)).size, page.querySelectorAll('[id]').length);
    assert.equal(page.querySelectorAll('form,input,button').length, 0, 'Review pages must not ask for contractual acceptance or initiate a booking.');
    assert.doesNotMatch(page.body.textContent, /Airbnb|Part F|Brian Becker|Internal review notes/);
    dom.window.close();
  }
});

test('pricing and cancellation tables render with readable column headers and the full source rows', () => {
  for (const kind of ['terms', 'cancellations']) {
    const dom = new JSDOM(renderToStaticMarkup(React.createElement(LegalPolicyPage, {kind})));
    const table = dom.window.document.querySelector('table');
    assert.ok(table.querySelector('caption').textContent.length > 0);
    assert.ok([...table.querySelectorAll('th')].every(header => header.getAttribute('scope') === 'col'));
    const source = LEGAL_DRAFT_DOCUMENTS.find(document => document.id === kind).sections.flatMap(section => section.blocks).find(block => block.type === 'table');
    assert.deepEqual([...table.querySelectorAll('tbody tr')].map(row => [...row.cells].map(cell => cell.textContent)), source.rows);
    dom.window.close();
  }
});

test('an unknown policy falls back to Terms and remains usable as ordinary links without a callback', () => {
  const dom = new JSDOM(renderToStaticMarkup(React.createElement(LegalPolicyPage, {kind: 'internal-notes'})));
  assert.equal(dom.window.document.querySelector('h1').textContent, 'Terms of Service');
  assert.equal(dom.window.document.querySelector('[aria-current="page"]').getAttribute('href'), '/terms');
  dom.window.close();
});

test('normal navigation uses the supplied callback while modified clicks preserve browser link behaviour', async () => {
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', error => {
    // Native modified-click navigation is intentional; JSDOM cannot open the
    // destination document. Surface every other browser-simulation error.
    if (!/navigation to another Document/.test(error.message)) throw error;
  });
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', {url: 'https://qa.example.invalid/terms', pretendToBeVisual: true, virtualConsole});
  const previous = new Map(['window', 'document', 'navigator', 'IS_REACT_ACT_ENVIRONMENT', 'fetch'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const requests = [];
  for (const [key, value] of Object.entries({window: dom.window, document: dom.window.document,
    navigator: dom.window.navigator, IS_REACT_ACT_ENVIRONMENT: true,
    fetch: (...args) => {requests.push(args); throw new Error('A policy review must not request a backend.');}})) {
    Object.defineProperty(globalThis, key, {value, configurable: true, writable: true});
  }
  const root = createRoot(document.getElementById('root'));
  const navigations = [];
  try {
    const onNavigate = (...args) => navigations.push(args);
    await act(async () => root.render(React.createElement(LegalPolicyPage, {kind: 'terms', onNavigate})));
    assert.equal(document.activeElement, document.querySelector('h1'));
    const link = document.querySelector('nav[aria-label="MyParkShare legal policies"] a[href="/privacy"]');
    const normal = new dom.window.MouseEvent('click', {bubbles: true, cancelable: true, button: 0});
    await act(async () => link.dispatchEvent(normal));
    assert.equal(normal.defaultPrevented, true);
    assert.deepEqual(navigations, [['privacy', '/privacy']]);
    for (const modifier of ['ctrlKey', 'metaKey', 'shiftKey', 'altKey']) {
      const modified = new dom.window.MouseEvent('click', {bubbles: true, cancelable: true, button: 0, [modifier]: true});
      await act(async () => link.dispatchEvent(modified));
      assert.equal(modified.defaultPrevented, false, `${modifier} must preserve native anchor behaviour.`);
    }
    assert.equal(navigations.length, 1);
    await act(async () => root.render(React.createElement(LegalPolicyPage, {kind: 'privacy', onNavigate})));
    assert.equal(document.activeElement, document.querySelector('h1'));
    assert.equal(document.querySelector('[aria-current="page"]').getAttribute('href'), '/privacy');
    assert.deepEqual(requests, []);
    assert.equal(window.localStorage.length, 0);
    assert.equal(window.sessionStorage.length, 0);
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});

test('the policy component has no account, payment, database or application dependency', () => {
  const inputs = Object.keys(built.metafile.inputs).join('\n');
  assert.doesNotMatch(inputs, /src\/App\.jsx|supabaseClient|GuestBookingPage|create-checkout|api\//);
  const externals = Object.values(built.metafile.outputs).flatMap(output => output.imports).filter(item => item.external).map(item => item.path);
  assert.deepEqual([...new Set(externals)], ['react']);
});

test('final QA uses the selected release copy while clearly withholding a publication claim',async()=>{
  const {Component}=await loadPolicyPage({
    __PARKSHARE_LEGAL_QA__:'true',__PARKSHARE_LEGAL_ACCEPTANCE_QA__:'true',
    __PARKSHARE_LEGAL_VERSION__:'"2027-01-11"',__PARKSHARE_LEGAL_FINAL__:'true',__PARKSHARE_LEGAL_PUBLISHED__:'false',
  });
  const dom=new JSDOM(renderToStaticMarkup(React.createElement(Component,{kind:'terms'})));
  const page=dom.window.document;
  assert.equal(page.querySelector('[data-legal-version]').dataset.legalVersion,'2027-01-11');
  assert.equal(page.querySelector('[data-legal-status]').dataset.legalStatus,'final-preview');
  const notice=page.querySelector('[aria-label="Final release preview notice"]');
  assert.match(notice.textContent,/Final release preview — not yet published/);
  assert.match(notice.textContent,/Planned effective date: January 11, 2027, subject to publication/);
  assert.equal(page.querySelector('[aria-label="Policy effective date"]'),null);
  assert.ok(page.querySelector('a[href="mailto:customerservice@myparkshare.ca"]'));
  assert.doesNotMatch(page.querySelector('[aria-label="Business contact"]').textContent,/info@myparkshare.ca/);
  assert.match(page.querySelector('[aria-label="Business contact"]').textContent,/MyParkShare platform GST\/HST registration: 799251640RT0001/);
  assert.doesNotMatch(page.querySelector('article').textContent,/proposed polic(?:y|ies)|Draft dated/i);
  assert.match(page.querySelector('.ps-legal-draft-date').textContent,/Publication pending/);
  dom.window.close();
});

test('only an active published release labels all five final policies effective',async()=>{
  const {Component}=await loadPolicyPage({
    __PARKSHARE_LEGAL_QA__:'true',__PARKSHARE_LEGAL_ACCEPTANCE_QA__:'true',
    __PARKSHARE_LEGAL_VERSION__:'"2027-01-11"',__PARKSHARE_LEGAL_FINAL__:'true',__PARKSHARE_LEGAL_PUBLISHED__:'true',
  });
  for(const policy of LEGAL_PUBLISHED_DOCUMENTS){
    const dom=new JSDOM(renderToStaticMarkup(React.createElement(Component,{kind:policy.id})));
    const page=dom.window.document;
    assert.equal(page.querySelector('[data-legal-status]').dataset.legalStatus,'published');
    assert.match(page.querySelector('[aria-label="Policy effective date"]').textContent,/Effective January 11, 2027/);
    assert.match(page.querySelector('.ps-legal-draft-date').textContent,/Version 2027-01-11/);
    assert.equal(page.querySelector('h1').textContent,policy.title);
    assert.doesNotMatch(page.body.textContent,/proposed polic(?:y|ies)|not yet published|not yet effective|Draft dated|Publication pending/i);
    assert.equal(page.querySelectorAll('article > section').length,policy.sections.length);
    dom.window.close();
  }
});
