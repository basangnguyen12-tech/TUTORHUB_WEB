import type { TranslationKey } from "../../app/i18n";
import {
  civilDayIndex,
  createAgendaFormatters,
} from "../../components/classSessionAgenda";

const DAY_MS = 86_400_000;

/**
 * Everything on Home is written in the profile time zone, the one the
 * calendar query already uses. A zone this browser does not know reads as UTC.
 */
export function createHomeFormatters(locale: string, timeZone: string) {
  const build = (zone: string) => {
    const format = (options: Intl.DateTimeFormatOptions) =>
      new Intl.DateTimeFormat(locale, { ...options, timeZone: zone });
    return {
      agenda: createAgendaFormatters(locale, zone),
      clock: new Intl.DateTimeFormat("en-US", {
        hour: "numeric",
        hourCycle: "h23",
        minute: "numeric",
        timeZone: zone,
      }),
      day: format({ day: "numeric" }),
      dayMonth: format({ day: "numeric", month: "numeric" }),
      longDay: format({ day: "numeric", month: "long", weekday: "long" }),
      moment: format({ dateStyle: "medium", timeStyle: "short" }),
      monthDay: format({ day: "numeric", month: "short" }),
      monthDayYear: format({ day: "numeric", month: "short", year: "numeric" }),
    };
  };
  try {
    return build(timeZone);
  } catch {
    return build("UTC");
  }
}

export type HomeFormatters = ReturnType<typeof createHomeFormatters>;

/** Days since 1970-01-01 of the civil date `instant` falls on. */
export function homeDay(instant: number, { agenda }: HomeFormatters) {
  return civilDayIndex(instant, agenda);
}

/** `2026-12-28`: the civil date of a day index. */
export function civilDate(day: number) {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

export function sameMonth(left: number, right: number) {
  return civilDate(left).slice(0, 7) === civilDate(right).slice(0, 7);
}

export function sameYear(left: number, right: number) {
  return civilDate(left).slice(0, 4) === civilDate(right).slice(0, 4);
}

export function greetingKey(
  now: number,
  { clock }: HomeFormatters,
): TranslationKey {
  const hour = Number(
    clock.formatToParts(now).find((part) => part.type === "hour")?.value,
  );
  if (hour < 5 || hour >= 18) return "home.greeting.evening";
  if (hour < 11) return "home.greeting.morning";
  return hour < 13 ? "home.greeting.noon" : "home.greeting.afternoon";
}

/** The word for a day next to today, or `null` when it needs its date. */
export function nearDayKey(day: number, today: number): TranslationKey | null {
  if (day === today) return "classSession.groupToday";
  if (day === today + 1) return "classSession.groupTomorrow";
  return day === today - 1 ? "home.yesterday" : null;
}

export function formatBytes(value: number, language: "en" | "vi") {
  if (value < 1_000_000) return `${Math.max(1, Math.round(value / 1000))} KB`;
  return `${new Intl.NumberFormat(language === "vi" ? "vi-VN" : "en-US", {
    maximumFractionDigits: 1,
  }).format(value / 1_000_000)} MB`;
}
