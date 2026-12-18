import type { FamilyEvent } from './types';

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function formatIcsDate(isoDate: string): string {
  return isoDate.replace(/-/g, '');
}

function formatIcsDateTime(isoDate: string, timeStr: string): string {
  const cleanTime = timeStr.replace(/:/g, '').slice(0, 6).padEnd(6, '0');
  return `${formatIcsDate(isoDate)}T${cleanTime}`;
}

function addOneDay(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + 1));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}${mm}${dd}`;
}

function addOneHour(isoDate: string, timeStr: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1, (hh || 0) + 1, mm || 0, 0));
  const yy = dt.getUTCFullYear();
  const mo = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const da = String(dt.getUTCDate()).padStart(2, '0');
  const hr = String(dt.getUTCHours()).padStart(2, '0');
  const mi = String(dt.getUTCMinutes()).padStart(2, '0');
  return `${yy}${mo}${da}T${hr}${mi}00`;
}

/**
 * Generates an RFC 5545 compliant .ics calendar string for Family-App events.
 */
export function buildFamilyCalendarIcs(
  events: FamilyEvent[],
  calendarName = 'Familienkalender',
  now: Date = new Date(),
): string {
  const dtStamp = now
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Family-App//Familienkalender//DE',
    'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
  ];

  for (const ev of events) {
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${ev.id}@family-app`);
    lines.push(`DTSTAMP:${dtStamp}`);
    if (ev.event_time) {
      lines.push(`DTSTART:${formatIcsDateTime(ev.event_date, ev.event_time)}`);
      lines.push(`DTEND:${addOneHour(ev.event_date, ev.event_time)}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${formatIcsDate(ev.event_date)}`);
      lines.push(`DTEND;VALUE=DATE:${addOneDay(ev.event_date)}`);
    }
    lines.push(`SUMMARY:${escapeIcsText(ev.title)}`);
    if (ev.location) {
      lines.push(`LOCATION:${escapeIcsText(ev.location)}`);
    }
    if (ev.description) {
      lines.push(`DESCRIPTION:${escapeIcsText(ev.description)}`);
    }
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
