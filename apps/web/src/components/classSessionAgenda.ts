/**
 * CLASS-DETAIL-CLEANUP-01: pure helpers for the class session agenda (the
 * Sessions tab list grouped by day and the rail's "next session" card).
 * Every calendar day is computed in the viewer's time zone.
 */

const dayMS = 86_400_000;

/** One shared set of formatters per (locale, time zone) pair. */
export interface AgendaFormatters {
  civilDay: Intl.DateTimeFormat;
  dayOfMonth: Intl.DateTimeFormat;
  dayTime: Intl.DateTimeFormat;
  fullDate: Intl.DateTimeFormat;
  monthTitle: Intl.DateTimeFormat;
  time: Intl.DateTimeFormat;
  weekdayDate: Intl.DateTimeFormat;
  weekdayShort: Intl.DateTimeFormat;
}

export function createAgendaFormatters(
  locale: string,
  timeZone: string,
): AgendaFormatters {
  return {
    civilDay: new Intl.DateTimeFormat("en-US", {
      day: "numeric",
      month: "numeric",
      timeZone,
      year: "numeric",
    }),
    dayOfMonth: new Intl.DateTimeFormat(locale, { day: "2-digit", timeZone }),
    dayTime: new Intl.DateTimeFormat(locale, {
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      month: "numeric",
      timeZone,
    }),
    fullDate: new Intl.DateTimeFormat(locale, { dateStyle: "full", timeZone }),
    // Month titles are built from a UTC civil date, never shifted.
    monthTitle: new Intl.DateTimeFormat(locale, {
      month: "long",
      timeZone: "UTC",
      year: "numeric",
    }),
    time: new Intl.DateTimeFormat(locale, { timeStyle: "short", timeZone }),
    weekdayDate: new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month: "numeric",
      timeZone,
      weekday: "short",
    }),
    weekdayShort: new Intl.DateTimeFormat(locale, {
      timeZone,
      weekday: "short",
    }),
  };
}

/** Days since 1970-01-01 of the civil date `instant` falls on. */
export function civilDayIndex(
  instant: number,
  formatters: Pick<AgendaFormatters, "civilDay">,
): number {
  const parts = formatters.civilDay.formatToParts(new Date(instant));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((item) => item.type === type)?.value);
  return Math.floor(
    Date.UTC(part("year"), part("month") - 1, part("day")) / dayMS,
  );
}

export type AgendaBucket =
  | { kind: "past" }
  | { kind: "today" }
  | { kind: "tomorrow" }
  | { kind: "thisWeek" }
  | { kind: "nextWeek" }
  | { kind: "month"; month: number; year: number };

/** Monday-based offset of a civil day index (1970-01-01 was a Thursday). */
function mondayOffset(day: number) {
  return (((day + 3) % 7) + 7) % 7;
}

export function agendaBucket(day: number, today: number): AgendaBucket {
  if (day < today) {
    return { kind: "past" };
  }
  if (day === today) {
    return { kind: "today" };
  }
  if (day === today + 1) {
    return { kind: "tomorrow" };
  }
  const weekStart = today - mondayOffset(today);
  if (day < weekStart + 7) {
    return { kind: "thisWeek" };
  }
  if (day < weekStart + 14) {
    return { kind: "nextWeek" };
  }
  const date = new Date(day * dayMS);
  return {
    kind: "month",
    month: date.getUTCMonth(),
    year: date.getUTCFullYear(),
  };
}

function bucketKey(bucket: AgendaBucket) {
  return bucket.kind === "month"
    ? `month-${bucket.year}-${bucket.month + 1}`
    : bucket.kind;
}

export interface AgendaGroup<T> {
  bucket: AgendaBucket;
  items: T[];
  key: string;
}

/**
 * Splits an already sorted list into consecutive runs of the same bucket.
 * Buckets follow time, so this keeps the caller's sort direction.
 */
export function groupAgenda<T>(
  items: readonly T[],
  dayOf: (item: T) => number,
  today: number,
): AgendaGroup<T>[] {
  const groups: AgendaGroup<T>[] = [];
  for (const item of items) {
    const bucket = agendaBucket(dayOf(item), today);
    const key = bucketKey(bucket);
    const last = groups.at(-1);
    if (last?.key === key) {
      last.items.push(item);
    } else {
      groups.push({ bucket, items: [item], key });
    }
  }
  return groups;
}

/** First UTC instant of a month bucket, for its heading. */
export function monthTitleDate(bucket: { month: number; year: number }) {
  return new Date(Date.UTC(bucket.year, bucket.month, 1));
}

/**
 * Weekday and day of month only: the group heading (or the rail's day
 * label) already says which week or month it is.
 */
export interface DateTileParts {
  day: string;
  weekday: string;
}

export function dateTileParts(
  instant: number,
  formatters: AgendaFormatters,
): DateTileParts {
  const date = new Date(instant);
  return {
    day: formatters.dayOfMonth.format(date),
    weekday: formatters.weekdayShort.format(date),
  };
}

/**
 * "19:00 – 20:30" when the session stays within one viewer day; otherwise
 * the end also carries its date.
 */
export function sessionTimeText(
  startsAt: string,
  endsAt: string,
  formatters: AgendaFormatters,
) {
  const start = Date.parse(startsAt);
  const end = Date.parse(endsAt);
  const sameDay =
    civilDayIndex(start, formatters) ===
    civilDayIndex(Math.max(start, end - 1), formatters);
  const startText = formatters.time.format(new Date(start));
  const endText = sameDay
    ? formatters.time.format(new Date(end))
    : formatters.dayTime.format(new Date(end));
  return `${startText} – ${endText}`;
}
