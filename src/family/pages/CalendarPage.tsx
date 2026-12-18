import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarEventCard,
} from '../components/CalendarEventCard';
import {
  CalendarEventForm,
  type CalendarEventFormData,
} from '../components/CalendarEventForm';
import { CalendarMonthGrid } from '../components/CalendarMonthGrid';
import { useFamily } from '../FamilyContext';
import { buildFamilyCalendarIcs } from '../calendarExport';
import { familyService } from '../familyService';
import type { EventCategory, FamilyEvent, Profile, RsvpStatus } from '../types';
import { UiAlert, UiButton, UiCard, UiConfirmModal } from '../ui';

interface CategoryInfo {
  id: EventCategory | 'all';
  label: string;
  icon: string;
}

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

const CATEGORIES: CategoryInfo[] = [
  { id: 'all', label: 'Alle', icon: '📅' },
  { id: 'christmas', label: 'Weihnachten', icon: '🎄' },
  { id: 'birthday', label: 'Geburtstag', icon: '🎂' },
  { id: 'gathering', label: 'Familientreffen', icon: '👨‍👩‍👧‍👦' },
  { id: 'vacation', label: 'Urlaub', icon: '🏖️' },
  { id: 'other', label: 'Sonstiges', icon: '📌' },
];

function formatDateIso(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const CalendarPage: React.FC = () => {
  const { currentUser } = useFamily();
  const now = useMemo(() => new Date(), []);

  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [events, setEvents] = useState<FamilyEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionInProgress, setActionInProgress] = useState(false);

  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<EventCategory | 'all'>('all');
  const [viewFilter, setViewFilter] = useState<'upcoming' | 'month' | 'all'>('upcoming');

  const [showCreatePanel, setShowCreatePanel] = useState(false);
  const [eventToDelete, setEventToDelete] = useState<FamilyEvent | null>(null);

  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);

  const todayIso = useMemo(() => formatDateIso(new Date()), []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [loadedProfiles, loadedEvents] = await Promise.all([
        familyService.getAllProfiles(),
        familyService.getEvents(),
      ]);
      setProfiles(loadedProfiles);
      setEvents(loadedEvents);
    } catch (err) {
      console.error('Error loading calendar data:', err);
      setFeedbackError('Fehler beim Laden der Termine.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredEvents = useMemo(() => {
    const todayStr = formatDateIso(new Date());
    const yearMonthStr = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;

    return events
      .filter((ev) => {
        if (selectedCategory !== 'all' && ev.category !== selectedCategory) {
          return false;
        }
        if (selectedDate) {
          return ev.event_date === selectedDate;
        }
        if (viewFilter === 'upcoming') {
          return ev.event_date >= todayStr;
        }
        if (viewFilter === 'month') {
          return ev.event_date.startsWith(yearMonthStr);
        }
        return true;
      })
      .sort((a, b) => {
        const dComp = a.event_date.localeCompare(b.event_date);
        if (dComp !== 0) return dComp;
        return (a.event_time || '').localeCompare(b.event_time || '');
      });
  }, [events, selectedCategory, selectedDate, viewFilter, viewYear, viewMonth]);

  const handleChangeMonth = (year: number, month: number) => {
    setViewYear(year);
    setViewMonth(month);
  };

  const handleSaveNewEvent = async (payload: CalendarEventFormData) => {
    setActionInProgress(true);
    setFeedbackError(null);
    setFeedbackSuccess(null);

    try {
      await familyService.createEvent(payload, currentUser?.id ?? null);
      setFeedbackSuccess(`Termin "${payload.title}" wurde erfolgreich angelegt!`);
      setShowCreatePanel(false);
      await loadAll();
      setTimeout(() => setFeedbackSuccess(null), 4000);
    } catch (err) {
      console.error('Error creating event:', err);
      setFeedbackError(
        err instanceof Error ? err.message : 'Fehler beim Erstellen des Termins.',
      );
    } finally {
      setActionInProgress(false);
    }
  };

  const handleConfirmDeleteEvent = async () => {
    if (!eventToDelete) return;

    const target = eventToDelete;
    setActionInProgress(true);
    try {
      await familyService.deleteEvent(target.id);
      setFeedbackSuccess(`Termin "${target.title}" wurde gelöscht.`);
      setEventToDelete(null);
      await loadAll();
      setTimeout(() => setFeedbackSuccess(null), 3000);
    } catch (err) {
      console.error('Error deleting event:', err);
      setFeedbackError(
        err instanceof Error ? err.message : 'Fehler beim Löschen des Termins.',
      );
    } finally {
      setActionInProgress(false);
    }
  };

  const handleRsvp = async (eventId: string, status: RsvpStatus) => {
    if (!currentUser) {
      setFeedbackError('Du musst angemeldet sein, um zu- oder abzusagen.');
      return;
    }

    try {
      const updated = await familyService.toggleRsvp(
        eventId,
        currentUser.id,
        status,
      );
      setEvents((prev) =>
        prev.map((ev) => (ev.id === eventId ? updated : ev)),
      );
    } catch (err) {
      console.error('Error toggling RSVP:', err);
      setFeedbackError(
        err instanceof Error
          ? err.message
          : 'Fehler beim Aktualisieren deiner Zusage.',
      );
    }
  };

  const handleExportIcs = () => {
    const toExport = filteredEvents.length > 0 ? filteredEvents : events;
    if (toExport.length === 0) {
      setFeedbackError('Keine Termine zum Exportieren vorhanden.');
      return;
    }
    const ics = buildFamilyCalendarIcs(toExport);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'familienkalender.ics';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setFeedbackSuccess(`${toExport.length} Termin(e) als .ics exportiert!`);
    setTimeout(() => setFeedbackSuccess(null), 4000);
  };

  const deleteModalMessage = eventToDelete
    ? `Möchtest du den Termin "${eventToDelete.title}" wirklich aus dem Familienkalender entfernen? Dies kann nicht rückgängig gemacht werden.`
    : '';

  return (
    <div className="page-container">
      {/* Compact Page Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Familien-Kalender</h1>
          <p className="page-subtitle">Gemeinsame Termine & Feste</p>
        </div>
        <div className="flex flex-wrap gap-2 w-full sm:w-auto shrink-0">
          <UiButton
            variant="secondary"
            extraClass="flex-1 sm:flex-none"
            onClick={handleExportIcs}
          >
            <span>📅 .ics Export</span>
          </UiButton>
          <UiButton
            variant="secondary"
            extraClass="flex-1 sm:flex-none"
            onClick={() => setShowCreatePanel((prev) => !prev)}
          >
            <span>{showCreatePanel ? '✕ Schließen' : '+ Neuer Termin'}</span>
          </UiButton>
        </div>
      </div>

      {/* Global Feedback Banners */}
      <UiAlert
        type="error"
        message={feedbackError}
        dismissible
        onDismiss={() => setFeedbackError(null)}
      />
      <UiAlert
        type="success"
        message={feedbackSuccess}
        dismissible
        onDismiss={() => setFeedbackSuccess(null)}
      />

      {/* Collapsible Event Creation Panel */}
      {showCreatePanel && (
        <CalendarEventForm
          initialDate={selectedDate || todayIso}
          loading={actionInProgress}
          onSubmit={handleSaveNewEvent}
          onCancel={() => setShowCreatePanel(false)}
        />
      )}

      {/* Main Content Grid: Interactive Calendar & Filters */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* LEFT COLUMN: Month Grid (7 cols on lg) */}
        <section className="lg:col-span-7">
          <CalendarMonthGrid
            viewYear={viewYear}
            viewMonth={viewMonth}
            events={events}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            onChangeMonth={handleChangeMonth}
          />
        </section>

        {/* RIGHT COLUMN: Category Filter Chips & Events List (5 cols on lg) */}
        <section className="lg:col-span-5 space-y-6">
          {/* Category Filter Chips */}
          <UiCard variant="compact" extraClass="space-y-3">
            <div className="form-label !mb-0">Kategorien</div>

            <div className="flex overflow-x-auto no-scrollbar pb-1 sm:flex-wrap sm:overflow-visible gap-2">
              {CATEGORIES.map((cat) => (
                <UiButton
                  key={cat.id}
                  size="sm"
                  extraClass="shrink-0"
                  variant={selectedCategory === cat.id ? 'primary' : 'outline'}
                  onClick={() => setSelectedCategory(cat.id)}
                >
                  <span>{cat.icon}</span>
                  <span>{cat.label}</span>
                </UiButton>
              ))}
            </div>
          </UiCard>

          {/* View Mode Filter Tabs */}
          <div className="bg-surface-alt p-1 rounded-btn border border-border flex items-center gap-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setViewFilter('upcoming')}
              className={`flex-1 min-w-0 text-[11px] sm:text-xs px-1.5 py-2 min-h-[40px] truncate rounded-btn transition-colors text-center cursor-pointer ${
                viewFilter === 'upcoming'
                  ? 'bg-surface text-brand-primary shadow-btn'
                  : 'text-muted hover:text-main'
              }`}
            >
              Kommende
            </button>
            <button
              type="button"
              onClick={() => setViewFilter('month')}
              className={`flex-1 min-w-0 text-[11px] sm:text-xs px-1.5 py-2 min-h-[40px] truncate rounded-btn transition-colors text-center cursor-pointer ${
                viewFilter === 'month'
                  ? 'bg-surface text-brand-primary shadow-btn'
                  : 'text-muted hover:text-main'
              }`}
            >
              Monat ({MONTH_NAMES[viewMonth]})
            </button>
            <button
              type="button"
              onClick={() => setViewFilter('all')}
              className={`flex-1 min-w-0 text-[11px] sm:text-xs px-1.5 py-2 min-h-[40px] truncate rounded-btn transition-colors text-center cursor-pointer ${
                viewFilter === 'all'
                  ? 'bg-surface text-brand-primary shadow-btn'
                  : 'text-muted hover:text-main'
              }`}
            >
              Alle ({events.length})
            </button>
          </div>

          {/* Filtered Events List Header */}
          <div className="flex items-center justify-between">
            <h3 className="section-title">
              <span>📋</span>
              <span>Gefundene Termine ({filteredEvents.length})</span>
            </h3>
          </div>

          {loading ? (
            <UiCard extraClass="text-center p-8 text-sm text-muted">
              Termine werden geladen...
            </UiCard>
          ) : filteredEvents.length === 0 ? (
            <UiCard extraClass="text-center p-8 space-y-3">
              <div className="text-4xl">🏖️</div>
              <h4 className="font-display text-base font-bold text-main">
                Keine Termine für diesen Filter
              </h4>
              <p className="text-xs text-muted max-w-xs mx-auto">
                In diesem Zeitraum oder dieser Kategorie liegen derzeit keine
                Termine vor.
              </p>
              <UiButton
                variant="secondary"
                size="sm"
                onClick={() => setShowCreatePanel(true)}
              >
                + Termin anlegen
              </UiButton>
            </UiCard>
          ) : (
            <div className="space-y-4">
              {currentUser &&
                filteredEvents.map((ev) => (
                  <CalendarEventCard
                    key={ev.id}
                    event={ev}
                    currentUser={currentUser}
                    profiles={profiles}
                    onDelete={setEventToDelete}
                    onRsvp={handleRsvp}
                  />
                ))}
            </div>
          )}
        </section>
      </div>

      {/* Confirmation Modal for Event Deletion */}
      <UiConfirmModal
        open={Boolean(eventToDelete)}
        icon="🗑️"
        title="Termin wirklich löschen?"
        message={deleteModalMessage}
        confirmLabel="Ja, Termin löschen"
        cancelLabel="Abbrechen"
        variant="danger"
        loading={actionInProgress}
        onConfirm={handleConfirmDeleteEvent}
        onCancel={() => {
          if (!actionInProgress) setEventToDelete(null);
        }}
      />
    </div>
  );
};
