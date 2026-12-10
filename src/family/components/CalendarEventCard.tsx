import React, { useMemo, useState } from 'react';
import type { EventCategory, FamilyEvent, Profile, RsvpStatus } from '../types';
import { UiBadge, UiButton, UiCard } from '../ui';

export interface CalendarEventCardProps {
  event: FamilyEvent;
  currentUser: Profile;
  profiles: Profile[];
  onDelete: (event: FamilyEvent) => void;
  onRsvp: (eventId: string, status: RsvpStatus) => Promise<void>;
}

const CATEGORY_META: Record<
  EventCategory,
  {
    variant: 'primary' | 'secondary' | 'accent' | 'warning' | 'neutral';
    label: string;
    icon: string;
  }
> = {
  christmas: { variant: 'primary', label: 'Weihnachten', icon: '🎄' },
  birthday: { variant: 'accent', label: 'Geburtstag', icon: '🎂' },
  gathering: { variant: 'secondary', label: 'Familientreffen', icon: '👨‍👩‍👧‍👦' },
  vacation: { variant: 'warning', label: 'Urlaub', icon: '🏖️' },
  other: { variant: 'neutral', label: 'Sonstiges', icon: '📌' },
};

function formatDateGerman(dateStr?: string): string {
  if (!dateStr) return '';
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

export const CalendarEventCard: React.FC<CalendarEventCardProps> = ({
  event,
  currentUser,
  profiles,
  onDelete,
  onRsvp,
}) => {
  const [rsvpSaving, setRsvpSaving] = useState(false);

  const category = CATEGORY_META[event.category] ?? CATEGORY_META.other;
  const canDelete =
    currentUser.role === 'admin' || event.created_by === currentUser.id;

  const creatorName = useMemo(() => {
    if (!event.created_by) return 'Familie';
    const prof = profiles.find((p) => p.id === event.created_by);
    return prof?.username || 'Familienmitglied';
  }, [event.created_by, profiles]);

  const userRsvpStatus: RsvpStatus | null =
    event.attendees?.[currentUser.id] ?? null;

  const groupedAttendees = useMemo(() => {
    const byStatus = (status: RsvpStatus): Profile[] => {
      if (!event.attendees) return [];
      return Object.entries(event.attendees)
        .filter(([, st]) => st === status)
        .map(([uid]) => profiles.find((p) => p.id === uid))
        .filter((p): p is Profile => Boolean(p));
    };

    return {
      yes: byStatus('yes'),
      maybe: byStatus('maybe'),
      no: byStatus('no'),
    };
  }, [event.attendees, profiles]);

  const handleRsvpClick = async (status: RsvpStatus) => {
    setRsvpSaving(true);
    try {
      await onRsvp(event.id, status);
    } finally {
      setRsvpSaving(false);
    }
  };

  const hasAnyRsvp =
    groupedAttendees.yes.length > 0 ||
    groupedAttendees.maybe.length > 0 ||
    groupedAttendees.no.length > 0;

  return (
    <UiCard variant="interactive" extraClass="space-y-4">
      {/* Card Header: Category & Title */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <UiBadge variant={category.variant}>
            <span>{category.icon}</span>
            <span>{category.label}</span>
          </UiBadge>
          <h4 className="font-display text-lg font-bold text-main mt-2">
            {event.title}
          </h4>
        </div>

        {canDelete && (
          <UiButton
            variant="danger"
            size="sm"
            extraClass="min-w-[38px] min-h-[38px] !p-2 text-sm leading-none"
            onClick={() => onDelete(event)}
            title="Termin löschen"
          >
            🗑️
          </UiButton>
        )}
      </div>

      {/* Details: Date, Time, Location */}
      <div className="space-y-1.5 text-xs sm:text-sm text-muted">
        <div className="flex items-center gap-2">
          <span className="text-brand-secondary font-bold">📅</span>
          <span className="font-semibold text-main">
            {formatDateGerman(event.event_date)}
          </span>
          {event.event_time && (
            <span className="text-muted">um {event.event_time} Uhr</span>
          )}
        </div>

        {event.location && (
          <div className="flex items-center gap-2 text-muted">
            <span className="text-brand-primary">📍</span>
            <span>{event.location}</span>
          </div>
        )}

        {event.description && (
          <div className="pt-2 text-main/90 leading-relaxed font-sans text-xs sm:text-sm whitespace-pre-wrap">
            {event.description}
          </div>
        )}
      </div>

      {/* Creator info */}
      <div className="text-[11px] text-muted pt-2 border-t border-border flex items-center justify-between">
        <span>
          Eingetragen von: <strong className="text-main">{creatorName}</strong>
        </span>
      </div>

      {/* RSVP Section */}
      <UiCard variant="subtle" extraClass="space-y-3">
        <div className="form-label !mb-0">Bist du dabei?</div>

        <div className="grid grid-cols-3 sm:flex gap-1.5 sm:gap-2">
          <UiButton
            size="sm"
            variant={userRsvpStatus === 'yes' ? 'secondary' : 'outline'}
            disabled={rsvpSaving}
            onClick={() => handleRsvpClick('yes')}
            extraClass="w-full sm:w-auto !px-2 sm:!px-3.5 text-[11px] sm:text-xs"
          >
            <span>✓</span>
            <span>Bin dabei</span>
          </UiButton>

          <UiButton
            size="sm"
            variant={userRsvpStatus === 'maybe' ? 'accent' : 'outline'}
            disabled={rsvpSaving}
            onClick={() => handleRsvpClick('maybe')}
            extraClass="w-full sm:w-auto !px-2 sm:!px-3.5 text-[11px] sm:text-xs"
          >
            <span>?</span>
            <span>Vielleicht</span>
          </UiButton>

          <UiButton
            size="sm"
            variant={userRsvpStatus === 'no' ? 'danger' : 'outline'}
            disabled={rsvpSaving}
            onClick={() => handleRsvpClick('no')}
            extraClass="w-full sm:w-auto !px-2 sm:!px-3.5 text-[11px] sm:text-xs"
          >
            <span>✕</span>
            <span>Kann nicht</span>
          </UiButton>
        </div>

        {/* Attendee List Grouped */}
        <div className="space-y-2 pt-2 border-t border-border/60 text-xs">
          {groupedAttendees.yes.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-bold text-success shrink-0">
                Dabei ({groupedAttendees.yes.length}):
              </span>
              <div className="flex flex-wrap gap-1">
                {groupedAttendees.yes.map((u) => (
                  <UiBadge
                    key={u.id}
                    variant="success"
                    extraClass="!text-[11px] inline-flex items-center gap-1.5"
                  >
                    <span
                      className="w-2 h-2 rounded-full inline-block"
                      style={{ backgroundColor: u.avatar_color || '#15803d' }}
                    />
                    <span>{u.username}</span>
                  </UiBadge>
                ))}
              </div>
            </div>
          )}

          {groupedAttendees.maybe.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-bold text-warning shrink-0">
                Vielleicht ({groupedAttendees.maybe.length}):
              </span>
              <div className="flex flex-wrap gap-1">
                {groupedAttendees.maybe.map((u) => (
                  <UiBadge
                    key={u.id}
                    variant="warning"
                    extraClass="!text-[11px] inline-flex items-center gap-1.5"
                  >
                    <span
                      className="w-2 h-2 rounded-full inline-block"
                      style={{ backgroundColor: u.avatar_color || '#ea580c' }}
                    />
                    <span>{u.username}</span>
                  </UiBadge>
                ))}
              </div>
            </div>
          )}

          {groupedAttendees.no.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-bold text-danger shrink-0">
                Kann nicht ({groupedAttendees.no.length}):
              </span>
              <div className="flex flex-wrap gap-1">
                {groupedAttendees.no.map((u) => (
                  <UiBadge
                    key={u.id}
                    variant="danger"
                    extraClass="!text-[11px] inline-flex items-center gap-1.5"
                  >
                    <span
                      className="w-2 h-2 rounded-full inline-block"
                      style={{ backgroundColor: u.avatar_color || '#dc2626' }}
                    />
                    <span>{u.username}</span>
                  </UiBadge>
                ))}
              </div>
            </div>
          )}

          {!hasAnyRsvp && (
            <div className="text-muted italic text-[11px]">
              Noch keine Rückmeldungen zu diesem Termin.
            </div>
          )}
        </div>
      </UiCard>
    </UiCard>
  );
};
