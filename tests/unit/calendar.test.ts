import { describe, expect, it } from "vitest";
import {
  getCalendarDates,
  getDateKey,
  parseDateKey,
  shiftCalendarDate,
} from "../../lib/calendar";

describe("calendar date navigation", () => {
  it("AC-1.2-1 displays seven consecutive dates for the selected week", () => {
    expect(getCalendarDates(parseDateKey("2026-11-29"), "week").map(getDateKey)).toEqual([
      "2026-11-23",
      "2026-11-24",
      "2026-11-25",
      "2026-11-26",
      "2026-11-27",
      "2026-11-28",
      "2026-11-29",
    ]);
  });

  it("AC-1.2-1 changes to the adjacent week without repeating its dates", () => {
    const currentWeek = getCalendarDates(parseDateKey("2026-11-29"), "week");
    const nextAnchor = shiftCalendarDate(parseDateKey("2026-11-29"), "week", 1);
    const nextWeek = getCalendarDates(nextAnchor, "week");

    expect(nextWeek.map(getDateKey)).toEqual([
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
      "2026-12-06",
    ]);
    expect(nextWeek.map(getDateKey)).not.toEqual(currentWeek.map(getDateKey));
  });

  it("AC-1.2-1 includes every date in the selected month grid", () => {
    const dates = getCalendarDates(parseDateKey("2026-11-29"), "month");

    expect(dates.map(getDateKey)).toHaveLength(42);
    expect(dates.some((date) => getDateKey(date) === "2026-11-01")).toBe(true);
    expect(dates.some((date) => getDateKey(date) === "2026-11-30")).toBe(true);
  });

  it("AC-1.2-1 clamps month navigation to the last day of shorter months", () => {
    expect(getDateKey(shiftCalendarDate(
      parseDateKey("2026-01-31"),
      "month",
      1,
    ))).toBe("2026-02-28");
  });
});
