import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {JSDOM} from 'jsdom';
import {build} from 'esbuild';

const built = await build({entryPoints: [new URL('../src/components/DemoDrivewayGrid.jsx', import.meta.url).pathname],
  bundle: true, platform: 'node', format: 'cjs', packages: 'external', write: false, metafile: true});
const module = {exports: {}};
new Function('require', 'module', 'exports', built.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
const Grid = module.exports.default;
const render = rentableCount => new JSDOM(renderToStaticMarkup(React.createElement(Grid, {rentableCount, className: 'fixture-grid'})));

test('four sample boxes and their borders fit inside the template pavement without covering the garage', () => {
  const dom = render(1), svg = dom.window.document.querySelector('svg');
  assert.equal(svg.getAttribute('viewBox'), '0 0 1065 1477');
  assert.equal(svg.getAttribute('preserveAspectRatio'), 'xMidYMid meet');
  assert.equal(svg.classList.contains('fixture-grid'), true);
  const boxes = [...svg.querySelectorAll('rect')];
  assert.equal(boxes.length, 4);
  for (const box of boxes) {
    const x = Number(box.getAttribute('x')), y = Number(box.getAttribute('y'));
    const width = Number(box.getAttribute('width')), height = Number(box.getAttribute('height'));
    const stroke = Number(box.getAttribute('stroke-width')) / 2;
    assert.ok(x - stroke > 250 && x + width + stroke < 814);
    assert.ok(y - stroke > 242 && y + height + stroke < 1164);
  }
  dom.window.close();
});

test('rentable colours match the example count while all four positions remain visible', () => {
  for (const count of [0, 1, 2]) {
    const dom = render(count), svg = dom.window.document.querySelector('svg');
    assert.equal(svg.querySelectorAll('[data-example-spot]').length, 4);
    assert.equal(svg.querySelectorAll('.is-rentable').length, count);
    assert.equal(svg.querySelector('[data-example-spot="A"]').classList.contains('is-private'), true);
    assert.equal(svg.querySelector('[data-example-spot="B"]').classList.contains('is-private'), true);
    assert.match(svg.getAttribute('aria-label'), /Example only, unavailable to book/);
    dom.window.close();
  }
});

test('sample grid stays noninteractive and uses only approved local artwork', () => {
  const dom = render(2), svg = dom.window.document.querySelector('svg');
  assert.equal(svg.getAttribute('role'), 'img');
  assert.equal(svg.querySelectorAll('button, a, input, [tabindex], script, foreignObject').length, 0);
  assert.deepEqual([...new Set([...svg.querySelectorAll('image')].map(image => image.getAttribute('href')))], ['/driveway-template.png', '/car-icon.png']);
  assert.doesNotMatch(svg.outerHTML, /https?:|data:|onclick|onpointer/i);
  const inputs = Object.keys(built.metafile.inputs);
  assert.equal(inputs.length, 1);
  assert.match(inputs[0], /src\/components\/DemoDrivewayGrid\.jsx$/);
  dom.window.close();
});
