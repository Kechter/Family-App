import React, { useEffect, useState } from 'react';
import type { EventCategory } from '../types';
import { UiButton, UiCard } from '../ui';

export interface CalendarEventFormData {
  title: string;
  category: EventCategory;
  event_date: string;
  event_time: string;
  location: string;
  description: string;
}

export interface CalendarEventFormProps {
  initialDate: string;
  loading: boolean;
  onSubmit: (data: CalendarEventFormData) => Promise<void>;
  onCancel: () => void;
}

export const CalendarEventForm: React.FC<CalendarEventFormProps> = ({
  initialDate,
  loading,
  onSubmit,
  onCancel,
}) => {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<EventCategory>('gathering');
  const [eventDate, setEventDate] = useState(initialDate);
  const [eventTime, setEventTime] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');

  useEffect(() => {
    if (initialDate) {
      setEventDate(initialDate);
    }
  }, [initialDate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanDate = eventDate.trim();
    if (!cleanTitle || !cleanDate || loading) return;

    await onSubmit({
      title: cleanTitle,
      category,
      event_date: cleanDate,
      event_time: eventTime.trim(),
      location: location.trim(),
      description: description.trim(),
    });
  };

  return (
    <UiCard extraClass="border-2 border-brand-accent/40 space-y-6">
      <div className="flex items-center justify-between pb-4 border-b border-border">
        <div className="flex items-center gap-2.5">
          <span className="text-2xl">✨</span>
          <h2 className="section-title">Neuen Familientermin anlegen</h2>
        </div>
        <UiButton
          variant="ghost"
          size="sm"
          extraClass="!p-1 text-lg font-bold"
          onClick={onCancel}
          title="Schließen"
        >
          ✕
        </UiButton>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* Title */}
          <div className="sm:col-span-2">
            <label htmlFor="eventTitle" className="form-label">
              Titel des Termins *
            </label>
            <input
              id="eventTitle"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="z.B. Omas Geburtstagskuchen oder Plätzchenbacken"
              className="input-field"
            />
          </div>

          {/* Category */}
          <div>
            <label htmlFor="eventCategory" className="form-label">
              Kategorie
            </label>
            <select
              id="eventCategory"
              value={category}
              onChange={(e) => setCategory(e.target.value as EventCategory)}
              className="select-field"
            >
              <option value="gathering">👨‍👩‍👧‍👦 Familientreffen</option>
              <option value="christmas">🎄 Weihnachten</option>
              <option value="birthday">🎂 Geburtstag</option>
              <option value="vacation">🏖️ Urlaub</option>
              <option value="other">📌 Sonstiges</option>
            </select>
          </div>

          {/* Date */}
          <div>
            <label htmlFor="eventDate" className="form-label">
              Datum *
            </label>
            <input
              id="eventDate"
              type="date"
              required
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="input-field"
            />
          </div>

          {/* Time */}
          <div>
            <label htmlFor="eventTime" className="form-label">
              Uhrzeit (optional)
            </label>
            <input
              id="eventTime"
              type="text"
              value={eventTime}
              onChange={(e) => setEventTime(e.target.value)}
              placeholder="z.B. 15:00 oder 15:00 - 18:00"
              className="input-field"
            />
          </div>

          {/* Location */}
          <div>
            <label htmlFor="eventLocation" className="form-label">
              Ort / Treffpunkt (optional)
            </label>
            <input
              id="eventLocation"
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="z.B. Bei Mama & Papa oder Wohnzimmer"
              className="input-field"
            />
          </div>

          {/* Description */}
          <div className="sm:col-span-2 lg:col-span-3">
            <label htmlFor="eventDescription" className="form-label">
              Beschreibung & Notizen (optional)
            </label>
            <textarea
              id="eventDescription"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              placeholder="Was gibt es zu beachten? Wer bringt was mit?"
              className="textarea-field resize-y"
            />
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-2">
          <UiButton
            type="button"
            variant="ghost"
            extraClass="w-full sm:w-auto"
            onClick={onCancel}
          >
            Abbrechen
          </UiButton>
          <UiButton
            type="submit"
            variant="secondary"
            extraClass="w-full sm:w-auto"
            loading={loading}
            disabled={loading || !title.trim() || !eventDate.trim()}
          >
            <span>💾</span>
            <span>{loading ? 'Wird gespeichert...' : 'Termin speichern'}</span>
          </UiButton>
        </div>
      </form>
    </UiCard>
  );
};
