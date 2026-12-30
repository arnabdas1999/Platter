import { describe, expect, it } from "vitest";
import { addInterval } from "../lib/db/interval";

const add = (from: string, interval: string, count = 1) =>
  addInterval(new Date(`${from}T12:00:00.000Z`), interval, count).toISOString().slice(0, 10);

describe("addInterval", () => {
  it.each([
    ["2026-01-31", "month", 1, "2026-02-28"],
    ["2028-01-31", "month", 1, "2028-02-29"],
    ["2026-10-31", "month", 1, "2026-11-30"],
    ["2026-11-30", "month", 3, "2027-02-28"],
    ["2028-02-29", "year", 1, "2029-02-28"],
  ])("bills %s plus %s x%i on the last day of a shorter month", (from, interval, count, expected) => {
    expect(add(from, interval, count)).toBe(expected);
  });

  it.each([
    ["2026-01-15", "month", 1, "2026-02-15"],
    ["2026-12-15", "month", 1, "2027-01-15"],
    ["2026-12-30", "day", 7, "2027-01-06"],
    ["2026-12-30", "week", 2, "2027-01-13"],
    ["2026-03-01", "year", 1, "2027-03-01"],
  ])("adds to %s: %s x%i", (from, interval, count, expected) => {
    expect(add(from, interval, count)).toBe(expected);
  });

  it("keeps the time of day and the original date", () => {
    const from = new Date("2026-01-31T23:59:59.000Z");

    expect(addInterval(from, "month", 1).toISOString()).toBe("2026-02-28T23:59:59.000Z");
    expect(from.toISOString()).toBe("2026-01-31T23:59:59.000Z");
  });

  it("rejects unknown intervals", () => {
    expect(() => add("2026-01-01", "fortnight")).toThrow("Unknown billing interval: fortnight");
  });
});
