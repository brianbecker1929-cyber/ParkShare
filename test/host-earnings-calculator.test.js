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

test("all three accessible sliders change the displayed income and the CTA starts Host signup", async () => {
  const dom = new JSDOM("<div id='test-root'></div>", {url: "https://www.myparkshare.ca/host-calculator"});
  const saved = new Map(["window", "document", "navigator", "IS_REACT_ACT_ENVIRONMENT"].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries({window: dom.window, document: dom.window.document, navigator: dom.window.navigator, IS_REACT_ACT_ENVIRONMENT: true})) Object.defineProperty(globalThis, key, {value, configurable: true, writable: true});
  const root = createRoot(document.getElementById("test-root"));
  let starts = 0;
  try {
    await act(async () => root.render(React.createElement(Estimator, {onGetStarted: () => starts++})));
    const sliders = [...document.querySelectorAll('input[type="range"]')];
    assert.deepEqual(sliders.map(computeAccessibleName), ["Your hourly price", "Days available per week", "Expected booked hours per day"]);
    assert.match(document.querySelector(".ps-income-monthly").textContent, /779/);
    for (const [slider, value] of sliders.map((slider, i) => [slider, [10, 2, 4][i]])) {
      await act(async () => Simulate.change(slider, {target: {value: String(value)}}));
    }
    assert.match(document.querySelector(".ps-income-monthly").textContent, /346/);
    assert.match(document.querySelector(".ps-income-annual").textContent, /4,152/);
    assert.match(document.querySelector(".ps-income-basis").textContent, /Before fees and taxes/);
    await act(async () => Simulate.change(sliders[2], {target: {value: "0"}}));
    assert.match(document.querySelector(".ps-income-monthly").textContent, /\$0/);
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
