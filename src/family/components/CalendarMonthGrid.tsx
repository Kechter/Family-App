import React, { useMemo } from 'react';
import type { EventCategory, FamilyEvent } from '../types';
import { UiButton, UiCard } from '../ui';

export interface CalendarMonthGridProps {
  viewYear: number;
  viewMonth: number;
  events: FamilyEvent[];
  selectedDate: string | null;
  onSelectDate: (date: string | null) => void;
  onChangeMonth: (year: number, month: number) => void;
}

interface CalendarCell {
  date: string;
  day: number;
  year: number;
  month: number;
  isCurrentMonth: boolean;
  isToday: boolean;
  events: FamilyEvent[];
}

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'] as const;

const MONTH_NAMES = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember',
] as const;

const CATEGORY_DOTS: Record<EventCategory, string> = {
  christmas: 'bg-brand-primary',
  birthday: 'bg-brand-accent',
  gathering: 'bg-brand-secondary',
  vacation: 'bg-warning',
  other: 'bg-muted',
};

function formatDateIso(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatDateGerman(dateStr: string): string {
  try {
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10) - 1;
      const d = parseInt(parts[2], 10);
      return new Date(y, m, d).toLocaleDateString('de-DE', {
        weekday: 'short',
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      });
    }
    return new Date(dateStr).toLocaleDateString('de-DE');
  } catch {
    return dateStr;
  }
}

export const CalendarMonthGrid: React.FC<CalendarMonthGridProps> = ({
  viewYear,
  viewMonth,
  events,
  selectedDate,
  onSelectDate,
  onChangeMonth,
}) => {
  const monthTitle = `${MONTH_NAMES[viewMonth] ?? ''} ${viewYear}`;

  const eventsByDate = useMemo(() => {
    const map = new Map<string, FamilyEvent[]>();
    for (const ev of events) {
      const list = map.get(ev.event_date);
      if (list) {
        list.push(ev);
      } else {
        map.set(ev.event_date, [ev]);
      }
    }
    return map;
  }, [events]);

  const cells = useMemo<CalendarCell[]>(() => {
    const result: CalendarCell[] = [];
    const todayStr = formatDateIso(new Date());

    const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
    const startDayOffset = (firstDayOfMonth.getDay() + 6) % 7;

    const daysInCurrentMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

    for (let i = startDayOffset - 1; i >= 0; i -= 1) {
      const dayNum = daysInPrevMonth - i;
      const prevDate = new Date(viewYear, viewMonth - 1, dayNum);
      const dateStr = formatDateIso(prevDate);
      result.push({
        date: dateStr,
        day: dayNum,
        year: prevDate.getFullYear(),
        month: prevDate.getMonth(),
        isCurrentMonth: false,
        isToday: dateStr === todayStr,
        events: eventsByDate.get(dateStr) ?? [],
      });
    }

    for (let d = 1; d <= daysInCurrentMonth; d += 1) {
      const curDate = new Date(viewYear, viewMonth, d);
      const dateStr = formatDateIso(curDate);
      result.push({
        date: dateStr,
        day: d,
        year: curDate.getFullYear(),
        month: curDate.getMonth(),
        isCurrentMonth: true,
        isToday: dateStr === todayStr,
        events: eventsByDate.get(dateStr) ?? [],
      });
    }

    const totalCells = Math.ceil(result.length / 7) * 7;
    const paddingNext = totalCells - result.length;
    for (let d = 1; d <= paddingNext; d += 1) {
      const nextDate = new Date(viewYear, viewMonth + 1, d);
      const dateStr = formatDateIso(nextDate);
      result.push({
        date: dateStr,
        day: d,
        year: nextDate.getFullYear(),
        month: nextDate.getMonth(),
        isCurrentMonth: false,
        isToday: dateStr === todayStr,
        events: eventsByDate.get(dateStr) ?? [],
      });
    }

    return result;
  }, [viewYear, viewMonth, eventsByDate]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      onChangeMonth(viewYear - 1, 11);
    } else {
      onChangeMonth(viewYear, viewMonth - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      onChangeMonth(viewYear + 1, 0);
    } else {
      onChangeMonth(viewYear, viewMonth + 1);
    }
  };

  const handleGoToToday = () => {
    const today = new Date();
    onChangeMonth(today.getFullYear(), today.getMonth());
    onSelectDate(formatDateIso(today));
  };

  const handleCellClick = (cell: CalendarCell) => {
    if (selectedDate === cell.date) {
      onSelectDate(null);
      return;
    }
    onSelectDate(cell.date);
    if (!cell.isCurrentMonth) {
      onChangeMonth(cell.year, cell.month);
    }
  };

  return (
    <UiCard extraClass="space-y-5">
      {/* Month Navigation Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="font-display text-xl sm:text-2xl font-black text-main tracking-tight">
            {monthTitle}
          </h2>
        </div>

        <div className="flex items-center gap-1.5">
          <UiButton variant="outline" size="sm" onClick={handleGoToToday}>
            Heute
          </UiButton>
          <UiButton
            variant="outline"
            size="sm"
            extraClass="!px-2.5"
            onClick={handlePrevMonth}
            title="Vorheriger Monat"
          >
            ◀
          </UiButton>
          <UiButton
            variant="outline"
            size="sm"
            extraClass="!px-2.5"
            onClick={handleNextMonth}
            title="Nächster Monat"
          >
            ▶
          </UiButton>
        </div>
      </div>

      {/* Weekday Headers (Mo - So) */}
      <div className="grid grid-cols-7 gap-1 text-center font-bold text-xs uppercase tracking-wider text-muted pb-1 border-b border-border">
        {WEEKDAYS.map((wd) => (
          <div key={wd} className="py-1">
            {wd}
          </div>
        ))}
      </div>

      {/* Calendar Day Cells Grid */}
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {cells.map((cell) => {
          const isSelected = cell.date === selectedDate;
          let cellStateClass =
            'bg-surface text-main border-border hover:bg-surface-alt';

          if (isSelected) {
            cellStateClass =
              'bg-brand-secondary text-on-secondary border-ink-border shadow-btn ring-2 ring-brand-secondary/40';
          } else if (!cell.isCurrentMonth) {
            cellStateClass =
              'bg-surface-alt/40 text-muted/50 border-transparent opacity-60';
          } else if (cell.isToday) {
            cellStateClass =
              'bg-brand-primary/10 border-brand-primary text-brand-primary font-bold ring-1 ring-brand-primary/30';
          }

          return (
            <button
              key={cell.date}
              type="button"
              onClick={() => handleCellClick(cell)}
              className={`calendar-day-cell select-none min-h-[46px] sm:min-h-[64px] p-1 sm:p-1.5 rounded-input flex flex-col justify-between cursor-pointer border transition-all text-left relative ${cellStateClass}`}
            >
              {/* Day Number & Today indicator */}
              <div className="flex items-center justify-center sm:justify-between w-full">
                <span
                  className={`text-xs sm:text-sm font-semibold inline-block px-1 rounded-md ${
                    isSelected
                      ? 'text-on-secondary'
                      : cell.isToday
                        ? 'text-brand-primary font-black'
                        : ''
                  }`}
                >
                  {cell.day}
                </span>

                {cell.isToday && !isSelected && (
                  <span className="hidden sm:inline-block text-[9px] uppercase font-bold text-brand-primary px-1 rounded bg-brand-primary/15">
                    Heute
                  </span>
                )}
              </div>

              {/* Events Indicator Dots / Badges */}
              {cell.events.length > 0 && (
                <div className="flex flex-wrap justify-center sm:justify-start gap-1 mt-1 w-full">
                  {cell.events.slice(0, 3).map((ev) => (
                    <div
                      key={ev.id}
                      className={`w-2 h-2 rounded-full shrink-0 shadow-xs ${
                        isSelected
                          ? 'bg-white'
                          : CATEGORY_DOTS[ev.category] || 'bg-muted'
                      }`}
                      title={ev.title}
                    />
                  ))}
                  {cell.events.length > 3 && (
                    <span
                      className={`text-[9px] font-bold leading-none self-center ${
                        isSelected ? 'text-on-secondary' : 'text-muted'
                      }`}
                    >
                      +{cell.events.length - 3}
                    </span>
                  )}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Selected Date Banner / Clear Pill */}
      {selectedDate && (
        <div className="alert-info justify-between py-2.5">
          <div className="flex items-center gap-2 font-semibold">
            <span>🔍 Filter aktiv:</span>
            <span>{formatDateGerman(selectedDate)}</span>
          </div>
          <button
            type="button"
            onClick={() => onSelectDate(null)}
            className="text-xs font-bold text-brand-primary hover:underline cursor-pointer"
          >
            Filter aufheben
          </button>
        </div>
      )}
    </UiCard>
  );
};
