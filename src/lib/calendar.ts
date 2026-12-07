/**
 * Calendar exports for meetups. Meetup times are stored as local wall-clock time with no
 * zone, so they're written as "floating" times: 3 pm shows as 3 pm in the attendee's calendar.
 */
import { appUrl } from "./email";
import { shiftStamp } from "./time";

export const MEETUP_HOURS = 2;

type CalendarMeetup = { id: number; title: string; description: string; venue: string; city: string; starts_at: string; cancelled_at: string | null };

/** "2026-12-12T15:30" -> "20261212T153000" */
const icsStamp = (s: string) => `${s.replace(/[-:]/g, "")}00`;
const endOf = (startsAt: string) => {
  const [date, time] = startsAt.split("T");
  const [h, m] = time.split(":").map(Number);
  const total = h * 60 + m + MEETUP_HOURS * 60;
  const day = shiftStamp(`${date}T00:00`, { days: Math.floor(total / 1440) }).slice(0, 10);
  const mins = total % 1440;
  return `${day}T${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
};

/** RFC 5545 text escaping. */
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Lines must be folded at 75 octets. */
function fold(line: string) {
  const bytes = Buffer.from(line, "utf8");
  if (bytes.length <= 75) return line;
  const parts: string[] = [];
  let start = 0;
  while (start < bytes.length) {
    let end = Math.min(start + (start === 0 ? 75 : 74), bytes.length);
    while (end < bytes.length && (bytes[end] & 0xc0) === 0x80) end--; // don't split a UTF-8 character
    parts.push(bytes.subarray(start, end).toString("utf8"));
    start = end;
  }
  return parts.join("\r\n ");
}

/** The place to put in calendars. Private homes only get the city, like the public page. */
const placeFor = (m: CalendarMeetup, exact: boolean) => (exact ? `${m.venue}, ${m.city}` : m.city);

export function meetupIcs(m: CalendarMeetup, exactPlace: boolean, updatedAt: string) {
  const url = appUrl(`/meetups/${m.id}`);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Cabin//Cat meetups//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:meetup-${m.id}@cabin`,
    `DTSTAMP:${updatedAt.replace(/[-:]/g, "").replace(" ", "T").slice(0, 15)}Z`,
    `DTSTART:${icsStamp(m.starts_at)}`,
    `DTEND:${icsStamp(endOf(m.starts_at))}`,
    `SUMMARY:${esc(`🐾 ${m.title}`)}`,
    `LOCATION:${esc(placeFor(m, exactPlace))}`,
    `DESCRIPTION:${esc(`${m.description ? `${m.description}\n\n` : ""}Details and updates: ${url}`)}`,
    `URL:${url}`,
    `STATUS:${m.cancelled_at ? "CANCELLED" : "CONFIRMED"}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "DESCRIPTION:Cat meetup soon. Carrier\\, water and treats packed?",
    "TRIGGER:-PT2H",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}

export function googleCalendarUrl(m: CalendarMeetup, exactPlace: boolean) {
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `🐾 ${m.title}`,
    dates: `${icsStamp(m.starts_at)}/${icsStamp(endOf(m.starts_at))}`,
    details: `Details and updates: ${appUrl(`/meetups/${m.id}`)}`,
    location: placeFor(m, exactPlace),
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}
