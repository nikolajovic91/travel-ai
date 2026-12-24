import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveTripDates } from "./trip-dates.ts";

const WEDNESDAY = "2026-12-16";
const SATURDAY = "2026-12-19";

test("saturday to tuesday, asked on a wednesday", () => {
  assert.deepEqual(
    resolveTripDates({ startDay: "saturday", endDay: "tuesday" }, WEDNESDAY),
    { startDate: "2026-12-19", endDate: "2026-12-22" },
  );
});

test("the named day is today, so it means next week", () => {
  assert.deepEqual(resolveTripDates({ startDay: "saturday", days: 1 }, SATURDAY), {
    startDate: "2026-12-26",
    endDate: "2026-12-26",
  });
});

test("friday to monday crosses into the next week", () => {
  assert.deepEqual(
    resolveTripDates({ startDay: "friday", endDay: "monday" }, WEDNESDAY),
    { startDate: "2026-12-18", endDate: "2026-12-21" },
  );
});

test("an end day equal to the start day means a week later", () => {
  assert.deepEqual(
    resolveTripDates({ startDay: "saturday", endDay: "saturday" }, WEDNESDAY),
    { startDate: "2026-12-19", endDate: "2026-12-26" },
  );
});

test("an explicit date wins over a day name", () => {
  assert.deepEqual(
    resolveTripDates(
      { startDate: "2027-07-03", startDay: "saturday", endDate: "2027-07-07" },
      WEDNESDAY,
    ),
    { startDate: "2027-07-03", endDate: "2027-07-07" },
  );
});

test("an end day counts from an explicit start date", () => {
  assert.deepEqual(
    resolveTripDates({ startDate: "2027-07-03", endDay: "tuesday" }, WEDNESDAY),
    { startDate: "2027-07-03", endDate: "2027-07-06" },
  );
});

test("no start at all is an error the model can act on", () => {
  assert.throws(() => resolveTripDates({ endDay: "tuesday" }, WEDNESDAY), /startDate/);
});

test("5 days from saturday include saturday", () => {
  assert.deepEqual(resolveTripDates({ startDay: "saturday", days: 5 }, WEDNESDAY), {
    startDate: "2026-12-19",
    endDate: "2026-12-23",
  });
});

test("4 nights from saturday end on wednesday", () => {
  assert.deepEqual(resolveTripDates({ startDay: "saturday", nights: 4 }, WEDNESDAY), {
    startDate: "2026-12-19",
    endDate: "2026-12-23",
  });
});

test("0 days is a day trip", () => {
  assert.deepEqual(resolveTripDates({ startDay: "saturday", days: 0 }, WEDNESDAY), {
    startDate: "2026-12-19",
    endDate: "2026-12-19",
  });
});

test("a named end day wins over a length", () => {
  assert.deepEqual(
    resolveTripDates({ startDay: "saturday", endDay: "monday", days: 5 }, WEDNESDAY),
    { startDate: "2026-12-19", endDate: "2026-12-21" },
  );
});

test("no end and no length means a single day", () => {
  assert.deepEqual(resolveTripDates({ startDay: "saturday" }, WEDNESDAY), {
    startDate: "2026-12-19",
    endDate: "2026-12-19",
  });
});

const SUNDAY = "2026-12-20";

test("this weekend, asked on a wednesday, is the coming saturday and sunday", () => {
  assert.deepEqual(resolveTripDates({ startDay: "weekend" }, WEDNESDAY), {
    startDate: "2026-12-19",
    endDate: "2026-12-20",
  });
});

test("this weekend, asked on a saturday, starts today", () => {
  assert.deepEqual(resolveTripDates({ startDay: "weekend" }, SATURDAY), {
    startDate: "2026-12-19",
    endDate: "2026-12-20",
  });
});

test("this weekend, asked on a sunday, is just today", () => {
  assert.deepEqual(resolveTripDates({ startDay: "weekend" }, SUNDAY), {
    startDate: "2026-12-20",
    endDate: "2026-12-20",
  });
});

test("a weekend with a length uses the length", () => {
  assert.deepEqual(resolveTripDates({ startDay: "weekend", days: 3 }, WEDNESDAY), {
    startDate: "2026-12-19",
    endDate: "2026-12-21",
  });
});
