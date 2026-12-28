import assert from "node:assert/strict";
import { test } from "node:test";
import { checkBooking, resolveCheckIn } from "./booking.ts";

const today = new Date(2026, 11, 28); // 28 Dec 2026, local time
const valid = { city: "Rome", checkIn: "2027-03-10", nights: 3, guests: 2 };

test("computes check-out in code, across a month end", () => {
  const result = checkBooking({ ...valid, checkIn: "2027-02-27", nights: 3 }, today);
  assert.ok(result.ok);
  assert.equal(result.preview.checkOut, "2027-03-02");
});

test("computes check-out across a year end", () => {
  const result = checkBooking({ ...valid, checkIn: "2026-12-30", nights: 4 }, today);
  assert.ok(result.ok);
  assert.equal(result.preview.checkOut, "2027-01-03");
});

test("max total is price per night times nights", () => {
  const result = checkBooking({ ...valid, maxPricePerNight: 120, nights: 3 }, today);
  assert.ok(result.ok);
  assert.equal(result.preview.maxTotal, 360);
});

test("no price, no total", () => {
  const result = checkBooking(valid, today);
  assert.ok(result.ok);
  assert.equal(result.preview.maxTotal, undefined);
});

test("check-in today is allowed, yesterday is not", () => {
  assert.ok(checkBooking({ ...valid, checkIn: "2026-12-28" }, today).ok);
  const past = checkBooking({ ...valid, checkIn: "2026-12-27" }, today);
  assert.ok(!past.ok);
  assert.match(past.error, /in the past/);
});

test("rejects a day that does not exist", () => {
  const result = checkBooking({ ...valid, checkIn: "2027-02-30" }, today);
  assert.ok(!result.ok);
  assert.match(result.error, /not a real date/);
});

test("rejects more than a year ahead", () => {
  const result = checkBooking({ ...valid, checkIn: "2028-01-15" }, today);
  assert.ok(!result.ok);
  assert.match(result.error, /one year ahead/);
});

test("missing fields give an error for the model, not an exception", () => {
  const result = checkBooking({ city: "Rome" }, today);
  assert.ok(!result.ok);
  assert.match(result.error, /checkIn/);
  assert.match(result.error, /ask the user/);
});

test("rejects a date written another way", () => {
  const result = checkBooking({ ...valid, checkIn: "10.03.2027" }, today);
  assert.ok(!result.ok);
  assert.match(result.error, /day name/);
});

test("a day name becomes the coming date, in code", () => {
  // 28 Dec 2026 is a Monday.
  const result = checkBooking({ ...valid, checkIn: "Saturday", nights: 3 }, today);
  assert.ok(result.ok);
  assert.equal(result.preview.checkIn, "2027-01-02");
  assert.equal(result.preview.checkOut, "2027-01-05");
});

test("today, tomorrow, and the same weekday means next week", () => {
  assert.equal(resolveCheckIn("today", "2026-12-28"), "2026-12-28");
  assert.equal(resolveCheckIn("tomorrow", "2026-12-31"), "2027-01-01");
  assert.equal(resolveCheckIn("monday", "2026-12-28"), "2027-01-04");
  assert.equal(resolveCheckIn("next week", "2026-12-28"), undefined);
});

test("room type comes from the number of guests unless the user asked", () => {
  const room = (input: object) => {
    const result = checkBooking({ ...valid, ...input }, today);
    assert.ok(result.ok);
    return result.preview.roomType;
  };
  assert.equal(room({ guests: 1 }), "single");
  assert.equal(room({ guests: 2 }), "double");
  assert.equal(room({ guests: 5 }), "family");
  assert.equal(room({ guests: 2, roomType: "family" }), "family");
});
