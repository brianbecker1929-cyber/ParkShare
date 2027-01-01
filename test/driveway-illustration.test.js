import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {JSDOM} from 'jsdom';
import {build} from 'esbuild';
import {drivewayFromAnchors, fitDrivewayCamera, worldToScreen} from '../src/lib/drivewayCamera.js';

const built = await build({entryPoints: [new URL('../src/components/DrivewayIllustration.jsx', import.meta.url).pathname],
  bundle: true, platform: 'node', format: 'cjs', packages: 'external', write: false});
const module = {exports: {}};
new Function('require', 'module', 'exports', built.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
const Illustration = module.exports.default;
const sourceCorners = [{x: .23, y: .82}, {x: .76, y: .82}, {x: .76, y: .16}, {x: .23, y: .16}];
const matrixFor = props => {
  const dom = new JSDOM(renderToStaticMarkup(React.createElement('svg', null, React.createElement(Illustration, props))));
  const image = dom.window.document.querySelector('image');
  const transform = image?.getAttribute('transform');
  const matrix = transform?.slice(7, -1).split(' ').map(Number);
  dom.window.close();
  return matrix;
};
const applyMatrix = ([a, b, c, d, e, f], p) => ({x: a * p.x + c * p.y + e, y: b * p.x + d * p.y + f});
const near = (actual, expected) => {
  assert.ok(Math.abs(actual.x - expected.x) < 1e-7, `${actual.x} ≠ ${expected.x}`);
  assert.ok(Math.abs(actual.y - expected.y) < 1e-7, `${actual.y} ≠ ${expected.y}`);
};
const shapeAt = (width, length, angle) => {
  const a = angle * Math.PI / 180, right = {x: Math.cos(a), y: -Math.sin(a)}, up = {x: Math.sin(a), y: Math.cos(a)};
  const road = {x: 8, y: -3};
  return drivewayFromAnchors({x: road.x - right.x * width / 2, y: road.y - right.y * width / 2},
    {x: road.x + right.x * width / 2, y: road.y + right.y * width / 2},
    {x: road.x + up.x * length, y: road.y + up.y * length});
};

test('illustrated pavement matches every measured driveway corner at phone and desktop sizes', () => {
  for (const [width, length] of [[6.5, 12], [3, 7], [12, 6], [9, 24]]) {
    for (const angle of [0, 35, 90, 180, 295]) {
      const shape = shapeAt(width, length, angle);
      const original = JSON.stringify(shape.boundary);
      for (const viewport of [{width: 300, height: 320}, {width: 800, height: 320}]) {
        const camera = fitDrivewayCamera(shape.boundary, {...viewport, angle});
        const matrix = matrixFor({boundary: shape.boundary, camera, viewport});
        assert.equal(matrix.length, 6);
        assert.ok(matrix[0] * matrix[3] - matrix[1] * matrix[2] > 0, 'artwork must not be mirrored');
        sourceCorners.forEach((point, index) => near(applyMatrix(matrix, point), worldToScreen(shape.boundary[index], camera, viewport)));
      }
      assert.equal(JSON.stringify(shape.boundary), original);
    }
  }
});

test('illustration follows a panned and differently rotated camera without moving overlays', () => {
  const shape = shapeAt(6, 14, 35), viewport = {width: 400, height: 320};
  for (const bearing of [0, 90, 215, 350]) {
    const camera = {x: 11, y: 5, span: 35, bearing};
    const matrix = matrixFor({boundary: shape.boundary, camera, viewport});
    sourceCorners.forEach((point, index) => near(applyMatrix(matrix, point), worldToScreen(shape.boundary[index], camera, viewport)));
  }
});

test('illustration uses only the existing local artwork as a decorative SVG image', () => {
  const shape = shapeAt(6, 12, 0), viewport = {width: 300, height: 320};
  const camera = fitDrivewayCamera(shape.boundary, {...viewport, angle: 0});
  const html = renderToStaticMarkup(React.createElement('svg', null, React.createElement(Illustration, {boundary: shape.boundary, camera, viewport})));
  const dom = new JSDOM(html), image = dom.window.document.querySelector('image');
  assert.equal(image.getAttribute('href'), '/driveway-template.png');
  assert.equal(image.getAttribute('preserveAspectRatio'), 'none');
  assert.equal(dom.window.document.querySelector('.dp-driveway-illustration').getAttribute('pointer-events'), 'none');
  assert.equal(dom.window.document.querySelectorAll('image').length, 1);
  assert.equal(dom.window.document.querySelectorAll('script, foreignObject').length, 0);
  assert.doesNotMatch(html, /https?:|data:/);
  dom.window.close();
});

test('invalid, non-rectangular or reversed boundary data does not render misleading artwork', () => {
  const boundary = shapeAt(6, 12, 0).boundary, viewport = {width: 300, height: 320};
  const camera = fitDrivewayCamera(boundary, {...viewport, angle: 0});
  for (const bad of [undefined, [], boundary.slice(0, 3), [...boundary].reverse(),
    [boundary[0], boundary[1], {...boundary[2], x: 12}, boundary[3]],
    [boundary[0], boundary[0], boundary[2], boundary[3]],
    [{x: NaN, y: 0}, ...boundary.slice(1)]]) {
    assert.equal(matrixFor({boundary: bad, camera, viewport}), undefined);
  }
  assert.equal(matrixFor({boundary, camera: {...camera, span: 0}, viewport}), undefined);
  assert.equal(matrixFor({boundary, camera, viewport: null}), undefined);
});
