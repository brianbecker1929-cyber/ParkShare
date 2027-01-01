import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {JSDOM} from 'jsdom';
import {build} from 'esbuild';
import {worldToScreen} from '../src/lib/drivewayCamera.js';

const built = await build({entryPoints: [new URL('../src/components/DrivewayCleanView.jsx', import.meta.url).pathname],
  bundle: true, platform: 'node', format: 'cjs', packages: 'external', write: false});
const module = {exports: {}};
new Function('require', 'module', 'exports', built.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
const CleanView = module.exports.default;
const boundary = Object.freeze([{x: -3, y: -6}, {x: 3, y: -6}, {x: 3, y: 6}, {x: -3, y: 6}].map(Object.freeze));

test('clean drawing uses the same exact footprint projection as the parking overlays', () => {
  const viewport = {width: 300, height: 320};
  const camera = {x: 0, y: 0, span: 16, bearing: 35};
  const html = renderToStaticMarkup(React.createElement('svg', null, React.createElement(CleanView, {boundary, camera, viewport})));
  const dom = new JSDOM(html);
  const polygon = dom.window.document.querySelector('.dp-clean-pavement');
  const expected = boundary.map(point => worldToScreen(point, camera, viewport)).map(point => `${point.x},${point.y}`).join(' ');
  assert.equal(polygon.getAttribute('points'), expected);
  assert.equal(dom.window.document.querySelectorAll('image, img, script, foreignObject').length, 0);
  assert.doesNotMatch(html, /https?:|data:/);
  assert.equal(dom.window.document.querySelector('.dp-clean-drawing').getAttribute('aria-hidden'), 'true');
  dom.window.close();
});

test('road and garage labels follow the marked entrance and rear edges after camera rotation', () => {
  const viewport = {width: 300, height: 320};
  const camera = {x: 0, y: 0, span: 16, bearing: 90};
  const dom = new JSDOM(renderToStaticMarkup(React.createElement('svg', null, React.createElement(CleanView, {boundary, camera, viewport}))));
  const labels = [...dom.window.document.querySelectorAll('text')];
  const road = labels.find(label => label.textContent === 'Road side');
  const garage = labels.find(label => label.textContent === 'Garage side');
  assert.ok(Number(road.getAttribute('x')) > viewport.width / 2);
  assert.ok(Number(garage.getAttribute('x')) < viewport.width / 2);
  dom.window.close();
});

test('incomplete or invalid projection does not invent a driveway drawing', () => {
  const viewport = {width: 300, height: 320};
  const html = renderToStaticMarkup(React.createElement('svg', null, React.createElement(CleanView,
    {boundary: boundary.slice(0, 2), camera: {x: 0, y: 0, span: 16, bearing: 0}, viewport})));
  assert.doesNotMatch(html, /<polygon|<pattern|Road side|Garage side/);
});
