import test from "node:test";
import assert from "node:assert/strict";
import { RESTAURANT_CUISINES, buildRestaurantSearchText, chooseRandomRestaurant, normalizeRestaurantPlace } from "../src/lib/restaurants.js";

test("builds restaurant searches from a name or area and selected cuisine", () => {
  assert.equal(buildRestaurantSearchText("Vaughan", "italian_restaurant"), "Vaughan Italian");
  assert.equal(buildRestaurantSearchText("Kinton Ramen", ""), "Kinton Ramen");
  assert.equal(buildRestaurantSearchText("", "thai_restaurant"), "Thai restaurants");
  assert.equal(buildRestaurantSearchText("", ""), "restaurants");
});

test("offers an all-cuisines choice and common cuisine filters", () => {
  assert.equal(RESTAURANT_CUISINES[0].label, "All cuisines");
  assert.ok(RESTAURANT_CUISINES.some(option => option.value === "italian_restaurant"));
  assert.ok(RESTAURANT_CUISINES.some(option => option.value === "vegetarian_restaurant"));
});

test("normalizes Google Place restaurant fields for MyParkShare", () => {
  assert.deepEqual(
    normalizeRestaurantPlace({
      id: "place-123",
      displayName: "MyParkShare Bistro",
      formattedAddress: "18 Centre Street, Vaughan, ON",
      primaryTypeDisplayName: "Italian restaurant",
      location: { lat: () => 43.8, lng: () => -79.5 },
    }),
    {
      id: "place-123",
      name: "MyParkShare Bistro",
      address: "18 Centre Street, Vaughan, ON",
      cuisine: "Italian restaurant",
      lat: 43.8,
      lng: -79.5,
    },
  );
});

test("ignores places without a usable map location", () => {
  assert.equal(normalizeRestaurantPlace({ id: "no-location" }), null);
});

test("Be Adventurous chooses one restaurant from the current search results", () => {
  const restaurants = [{ id: "first" }, { id: "middle" }, { id: "last" }];
  assert.equal(chooseRandomRestaurant(restaurants, () => 0).id, "first");
  assert.equal(chooseRandomRestaurant(restaurants, () => 0.5).id, "middle");
  assert.equal(chooseRandomRestaurant(restaurants, () => 0.999).id, "last");
  assert.equal(chooseRandomRestaurant([], () => 0.5), null);
});
