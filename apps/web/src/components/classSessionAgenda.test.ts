import { describe, expect, it } from "vitest";
import {
  agendaBucket,
  civilDayIndex,
  createAgendaFormatters,
  groupAgenda,
  sessionTimeText,
} from "./classSessionAgenda";

const formatters = createAgendaFormatters("vi-VN", "Asia/Ho_Chi_Minh");
const day = (year: number, month: number, date: number) =>
  Date.UTC(year, month - 1, date) / 86_400_000;

describe("classSessionAgenda", () => {
  it("reads the civil day in the viewer time zone", () => {
    // 18:00 UTC on 8 Dec is already 01:00 on 9 Dec in Ho Chi Minh City.
    expect(civilDayIndex(Date.parse("2026-12-08T18:00:00Z"), formatters)).toBe(
      day(2026, 12, 9),
    );
    expect(civilDayIndex(Date.parse("2026-12-08T16:59:00Z"), formatters)).toBe(
      day(2026, 12, 8),
    );
  });

  it("buckets days relative to a Monday-based week", () => {
    const today = day(2026, 12, 8); // Tuesday
    expect(agendaBucket(day(2026, 12, 7), today)).toEqual({ kind: "past" });
    expect(agendaBucket(today, today)).toEqual({ kind: "today" });
    expect(agendaBucket(day(2026, 12, 9), today)).toEqual({
      kind: "tomorrow",
    });
    expect(agendaBucket(day(2026, 12, 13), today)).toEqual({
      kind: "thisWeek",
    });
    expect(agendaBucket(day(2026, 12, 14), today)).toEqual({
      kind: "nextWeek",
    });
    expect(agendaBucket(day(2026, 12, 20), today)).toEqual({
      kind: "nextWeek",
    });
    expect(agendaBucket(day(2026, 12, 21), today)).toEqual({
      kind: "month",
      month: 11,
      year: 2026,
    });
    expect(agendaBucket(day(2027, 1, 5), today)).toEqual({
      kind: "month",
      month: 0,
      year: 2027,
    });
    // On a Sunday, the next Monday is both tomorrow and next week.
    const sunday = day(2026, 12, 13);
    expect(agendaBucket(day(2026, 12, 14), sunday)).toEqual({
      kind: "tomorrow",
    });
    expect(agendaBucket(day(2026, 12, 15), sunday)).toEqual({
      kind: "nextWeek",
    });
  });

  it("groups consecutive runs and keeps the caller's sort direction", () => {
    const today = day(2026, 12, 8);
    const days = [
      day(2026, 12, 7),
      today,
      today,
      day(2026, 12, 9),
      day(2026, 12, 16),
      day(2027, 1, 4),
    ];
    const ascending = groupAgenda(days, (value) => value, today);
    expect(ascending.map((group) => group.key)).toEqual([
      "past",
      "today",
      "tomorrow",
      "nextWeek",
      "month-2027-1",
    ]);
    expect(ascending[1]?.items).toHaveLength(2);

    const descending = groupAgenda(
      [...days].reverse(),
      (value) => value,
      today,
    );
    expect(descending.map((group) => group.key)).toEqual([
      "month-2027-1",
      "nextWeek",
      "tomorrow",
      "today",
      "past",
    ]);
  });

  it("shows only times within one day and adds the end date across days", () => {
    expect(
      sessionTimeText(
        "2026-12-08T12:00:00Z",
        "2026-12-08T13:30:00Z",
        formatters,
      ),
    ).toBe("19:00 – 20:30");
    // Ending exactly at local midnight still counts as the same day.
    expect(
      sessionTimeText(
        "2026-12-08T15:00:00Z",
        "2026-12-08T17:00:00Z",
        formatters,
      ),
    ).toMatch(/^22:00 – (00|24):00$/);
    const overnight = sessionTimeText(
      "2026-12-08T15:00:00Z",
      "2026-12-09T18:00:00Z",
      formatters,
    );
    expect(overnight.startsWith("22:00 – ")).toBe(true);
    expect(overnight).toContain("01:00");
    expect(overnight).toContain("10");
  });
});
