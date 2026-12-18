import { describe, expect, it } from 'vitest';
import { buildFamilyCalendarIcs } from '../calendarExport';
import type { FamilyEvent } from '../types';

describe('buildFamilyCalendarIcs', () => {
  it('generates valid all-day and timed VEVENT entries with escaped text', () => {
    const events: FamilyEvent[] = [
      {
        id: 'ev-1',
        title: 'Weihnachten, Familie; Fest',
        description: 'Geschenke\nEssen',
        event_date: '2026-12-24',
        event_time: '18:00',
        location: 'Zuhause, Wohnzimmer',
        category: 'christmas',
        created_by: null,
        created_at: '2026-12-01T10:00:00Z',
        attendees: {},
      },
      {
        id: 'ev-2',
        title: 'Urlaub',
        description: '',
        event_date: '2026-12-31',
        event_time: '',
        location: '',
        category: 'vacation',
        created_by: null,
        created_at: '2026-12-01T10:00:00Z',
        attendees: {},
      },
    ];

    const ics = buildFamilyCalendarIcs(events, 'Familienkalender', new Date('2026-12-18T12:00:00Z'));
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('END:VCALENDAR');
    expect(ics).toContain('DTSTART:20261224T180000');
    expect(ics).toContain('DTEND:20261224T190000');
    expect(ics).toContain('SUMMARY:Weihnachten\\, Familie\\; Fest');
    expect(ics).toContain('DESCRIPTION:Geschenke\\nEssen');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261231');
    expect(ics).toContain('DTEND;VALUE=DATE:20270101');
  });
});
