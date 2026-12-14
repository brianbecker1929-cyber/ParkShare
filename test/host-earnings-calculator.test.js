import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import React, {act, useId, useState} from "react";
import {createRoot} from "react-dom/client";
import {Simulate} from "react-dom/test-utils";
import {JSDOM} from "jsdom";
import {computeAccessibleName} from "dom-accessibility-api";
import {transform} from "esbuild";
import {getRouteFromPath, getRouteForState} from "../src/lib/routes.js";

const source = await readFile(new URL("../src/components/HostEarningsEstimator.jsx", import.meta.url), "utf8");
const compiled = await transform(source.replace(/^import .*$/gm, "").replace("export function ", "function ").replace("export default function ", "function "), {loader: "jsx"});
const {Estimator, estimate} = new Function("React", "useId", "useState", compiled.code + ";return {Estimator: HostEarningsEstimator, estimate: estimateHostIncome};")(React, useId, useState);

test("Host calculator preserves the existing illustrative monthly and annual calculation, including no bookings", () => {
  assert.deepEqual(estimate(12, 5, 3), {monthly: 779, annual: 9348});
  assert.deepEqual(estimate(5, 1, 0), {monthly: 0, annual: 0});
  assert.deepEqual(estimate(30, 7, 10), {monthly: 9093, annual: 109116});
});

test("multiple parking spots multiply the displayed per-spot income consistently", () => {
  assert.deepEqual(estimate(12, 5, 3, 2), {monthly: 1558, annual: 18696});
  assert.deepEqual(estimate(12, 5, 3, 3), {monthly: 2337, annual: 28044});
  assert.deepEqual(estimate(30, 7, 10, 10), {monthly: 90930, annual: 1091160});
  assert.deepEqual(estimate(5, 1, 0, 10), {monthly: 0, annual: 0});
});

test("the accessible parking-spot dropdown and sliders update the total and the CTA starts Host signup", async () => {
  const dom = new JSDOM("<div id='test-root'></div>", {url: "https://www.myparkshare.ca/host-calculator"});
  const saved = new Map(["window", "document", "navigator", "IS_REACT_ACT_ENVIRONMENT"].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries({window: dom.window, document: dom.window.document, navigator: dom.window.navigator, IS_REACT_ACT_ENVIRONMENT: true})) Object.defineProperty(globalThis, key, {value, configurable: true, writable: true});
  const root = createRoot(document.getElementById("test-root"));
  let starts = 0;
  try {
    await act(async () => root.render(React.createElement(Estimator, {onGetStarted: () => starts++})));
    const sliders = [...document.querySelectorAll('input[type="range"]')];
    assert.deepEqual(sliders.map(computeAccessibleName), ["Your hourly price per spot", "Days available per week", "Expected booked hours per day"]);
    assert.match(document.querySelector(".ps-income-monthly").textContent, /779/);
    const spots = document.querySelector("select");
    assert.equal(computeAccessibleName(spots), "Number of parking spots");
    assert.equal(spots.value, "1");
    assert.deepEqual([...spots.options].map(option => option.value), Array.from({length: 10}, (_, index) => String(index + 1)));
    await act(async () => Simulate.change(spots, {target: {value: "2"}}));
    assert.match(document.querySelector(".ps-income-monthly").textContent, /1,558/);
    assert.match(document.querySelector(".ps-income-annual").textContent, /18,696/);
    assert.match(document.querySelector(".ps-income-basis").textContent, /2 parking spots/);
    for (const [slider, value] of sliders.map((slider, i) => [slider, [10, 2, 4][i]])) {
      await act(async () => Simulate.change(slider, {target: {value: String(value)}}));
    }
    assert.match(document.querySelector(".ps-income-monthly").textContent, /692/);
    assert.match(document.querySelector(".ps-income-annual").textContent, /8,304/);
    await act(async () => Simulate.change(spots, {target: {value: "10"}}));
    assert.match(document.querySelector(".ps-income-monthly").textContent, /3,460/);
    assert.match(document.querySelector(".ps-income-annual").textContent, /41,520/);
    await act(async () => Simulate.change(spots, {target: {value: "1"}}));
    assert.match(document.querySelector(".ps-income-monthly").textContent, /346/);
    assert.match(document.querySelector(".ps-income-annual").textContent, /4,152/);
    assert.match(document.querySelector(".ps-income-basis").textContent, /1 parking spot$/);
    assert.match(document.querySelector(".ps-income-basis").textContent, /Before fees and taxes/);
    await act(async () => Simulate.change(sliders[2], {target: {value: "0"}}));
    assert.match(document.querySelector(".ps-income-monthly").textContent, /\$0/);
    assert.match(document.querySelector(".ps-income-annual").textContent, /\$0/);
    assert.equal(sliders[2].getAttribute("aria-valuetext"), "0 hours");
    await act(async () => Simulate.click(document.querySelector(".ps-income-action button")));
    assert.equal(starts, 1);
    assert.match(document.querySelector(".ps-income-disclaimer").textContent, /does not guarantee/);
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
    for (const [key, descriptor] of saved) {if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key];}
  }
});

test("the mailer destination is a public route and Host auth continues to listing creation", async () => {
  const route = getRouteFromPath("/host-calculator/?utm_source=host_mailer");
  assert.equal(route.screen, "host-calculator");
  assert.equal(route.private, undefined);
  assert.equal(getRouteForState("host-calculator").path, "/host-calculator");
  const app = await readFile(new URL("../src/App.jsx", import.meta.url), "utf8");
  const start = app.indexOf("  const handleAuth = (u) => {");
  const end = app.indexOf("  const handleSignOut =", start);
  for (const role of ["host", "driver"]) {
    const events = [];
    const auth = new Function("setUser", "hostAuthIntent", "screen", "moveToRoute", "setHostOnboardingAccount", "messageBookingId", app.slice(start, end) + ";return handleAuth;")(
      () => {}, true, "host-calculator", (...args) => events.push(args), user => events.push(["onboarding", user.role]), null,
    );
    auth({id: role, role});
    assert.deepEqual(events, role === "host" ? [["app", "List Your Driveway"]] : [["onboarding", "driver"]]);
  }
});
