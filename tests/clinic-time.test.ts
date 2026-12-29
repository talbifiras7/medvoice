import { expect, test } from "vitest";
import { parisTime } from "../lib/clinic-time";

test("winter time is one hour ahead of UTC", () => {
  expect(parisTime("2027-01-04", 9 * 60).toISOString()).toBe("2027-01-04T08:00:00.000Z");
});

test("summer time is two hours ahead of UTC", () => {
  expect(parisTime("2027-07-05", 9 * 60).toISOString()).toBe("2027-07-05T07:00:00.000Z");
});

test("both days the clocks change", () => {
  expect(parisTime("2027-03-28", 9 * 60).toISOString()).toBe("2027-03-28T07:00:00.000Z");
  expect(parisTime("2027-10-31", 9 * 60).toISOString()).toBe("2027-10-31T08:00:00.000Z");
});

test("midnight stays on the same Paris day", () => {
  expect(parisTime("2027-07-05", 0).toISOString()).toBe("2027-07-04T22:00:00.000Z");
});
