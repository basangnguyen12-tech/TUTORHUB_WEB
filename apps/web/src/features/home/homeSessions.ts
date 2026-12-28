import type { CalendarItem, MediaSpaceSource } from "@tutorhub/api-client";
import { sessionTimeText } from "../../components/classSessionAgenda";
import { civilDate, homeDay, type HomeFormatters } from "./homeFormat";

/** The room can be opened from Home this long before the session starts. */
const ROOM_LEAD_MS = 60 * 60_000;

/**
 * `started`: the hour has come but nobody has opened the room yet, so the
 * server still calls the session scheduled.
 */
export type SessionPhase = "later" | "live" | "soon" | "started";

export function sessionPhase(
  item: Pick<CalendarItem, "starts_at" | "status">,
  now: number,
): SessionPhase {
  if (item.status === "live") return "live";
  const wait = Date.parse(item.starts_at) - now;
  if (wait <= 0) return "started";
  return wait <= ROOM_LEAD_MS ? "soon" : "later";
}

/** How much of the session is behind us, from 0 to 1. */
export function sessionProgress(
  item: Pick<CalendarItem, "ends_at" | "starts_at">,
  now: number,
) {
  const start = Date.parse(item.starts_at);
  const share = (now - start) / (Date.parse(item.ends_at) - start);
  return Number.isFinite(share) ? Math.min(1, Math.max(0, share)) : 0;
}

/** What the media API resolves the session's room from. */
export function sessionRoom(
  item: Pick<CalendarItem, "occurrence_key" | "series_id" | "source_id">,
): MediaSpaceSource {
  return item.series_id
    ? {
        kind: "class_session_occurrence",
        occurrence_key: item.occurrence_key,
        series_id: item.series_id,
      }
    : { class_session_id: item.source_id, kind: "class_session" };
}

/** "19:00 – 20:30"; only the start when the end is not known. */
export function sessionHours(
  item: Pick<CalendarItem, "ends_at" | "starts_at">,
  { agenda }: HomeFormatters,
) {
  return Number.isNaN(Date.parse(item.ends_at))
    ? agenda.time.format(Date.parse(item.starts_at))
    : sessionTimeText(item.starts_at, item.ends_at, agenda);
}

/** The calendar on the session's own day, in the viewer's usual view. */
export function sessionPath(
  item: Pick<CalendarItem, "starts_at">,
  formatters: HomeFormatters,
) {
  return `/app/calendar?date=${civilDate(homeDay(Date.parse(item.starts_at), formatters))}`;
}

export interface SessionDay {
  day: number;
  items: CalendarItem[];
}

/** Splits a list sorted by start into one entry per civil day. */
export function groupByDay(
  items: readonly CalendarItem[],
  formatters: HomeFormatters,
): SessionDay[] {
  const days: SessionDay[] = [];
  for (const item of items) {
    const day = homeDay(Date.parse(item.starts_at), formatters);
    const last = days.at(-1);
    if (last?.day === day) last.items.push(item);
    else days.push({ day, items: [item] });
  }
  return days;
}
