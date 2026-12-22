import React, { useMemo, useRef, useState } from 'react';
import {
  PLANNING_DAY_PRESETS,
  type FamilyOrgaTask,
  type Profile,
} from '../types';
import { UiAvatar, UiBadge, UiButton, UiCard } from '../ui';

export interface OrgaTasksTabProps {
  tasks: FamilyOrgaTask[];
  profiles: Profile[];
  currentUser: Profile;
  onCreateTask: (input: {
    title: string;
    day_label: string;
    notes: string;
  }) => Promise<void>;
  onUpdateTask: (
    id: string,
    patch: Partial<Omit<FamilyOrgaTask, 'id' | 'created_at'>>,
  ) => Promise<void>;
  onDeleteTask: (id: string) => Promise<void>;
}

export const OrgaTasksTab: React.FC<OrgaTasksTabProps> = ({
  tasks,
  profiles,
  currentUser,
  onCreateTask,
  onUpdateTask,
  onDeleteTask,
}) => {
  const [title, setTitle] = useState('');
  const [dayLabel, setDayLabel] = useState('');
  const [notes, setNotes] = useState('');
  const [adding, setAdding] = useState(false);

  const titleInputRef = useRef<HTMLInputElement | null>(null);

  const profileMap = useMemo(
    () => new Map(profiles.map((p) => [p.id, p])),
    [profiles],
  );

  const openTasks = useMemo(() => tasks.filter((t) => !t.done), [tasks]);
  const doneTasks = useMemo(() => tasks.filter((t) => t.done), [tasks]);

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || adding) return;
    setAdding(true);
    try {
      await onCreateTask({
        title: title.trim(),
        day_label: dayLabel.trim(),
        notes: notes.trim(),
      });
      setTitle('');
      setDayLabel('');
      setNotes('');
      titleInputRef.current?.focus();
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Quick-Add Bar */}
      <UiCard variant="compact" extraClass="border border-brand-primary/25">
        <form onSubmit={handleQuickAdd} className="space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
            <div className="sm:col-span-5">
              <label htmlFor="orgaQuickTitle" className="form-label">
                Aufgabe *
              </label>
              <input
                ref={titleInputRef}
                id="orgaQuickTitle"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="z.B. Tisch decken, Stühle holen..."
                className="input-field min-h-[44px]"
              />
            </div>

            <div className="sm:col-span-3">
              <label htmlFor="orgaQuickDay" className="form-label">
                Tag / Anlass (optional)
              </label>
              <input
                id="orgaQuickDay"
                type="text"
                list="orga-day-presets"
                value={dayLabel}
                onChange={(e) => setDayLabel(e.target.value)}
                placeholder="z.B. Heiligabend"
                className="input-field min-h-[44px]"
              />
              <datalist id="orga-day-presets">
                {PLANNING_DAY_PRESETS.map((preset) => (
                  <option key={preset} value={preset} />
                ))}
              </datalist>
            </div>

            <div className="sm:col-span-3">
              <label htmlFor="orgaQuickNotes" className="form-label">
                Notiz (optional)
              </label>
              <input
                id="orgaQuickNotes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Kurzer Hinweis..."
                className="input-field min-h-[44px]"
              />
            </div>

            <div className="sm:col-span-1">
              <UiButton
                type="submit"
                variant="secondary"
                block
                loading={adding}
                disabled={!title.trim() || adding}
                extraClass="min-h-[44px] !px-3 text-base font-bold"
                title="Aufgabe hinzufügen"
                aria-label="Aufgabe hinzufügen"
              >
                +
              </UiButton>
            </div>
          </div>
        </form>
      </UiCard>

      {/* Open Tasks List */}
      {openTasks.length === 0 && doneTasks.length === 0 ? (
        <UiCard extraClass="text-center py-10 space-y-2">
          <div className="text-4xl">📋</div>
          <h3 className="font-display text-base font-bold text-main">
            Noch keine Orga-Aufgaben
          </h3>
          <p className="text-xs text-muted max-w-xs mx-auto">
            Sammelt hier alles rund um Deko, Aufbau, Musik, Mitbringsel oder
            Vorbereitungen.
          </p>
        </UiCard>
      ) : (
        <div className="space-y-4">
          {openTasks.length === 0 ? (
            <UiCard extraClass="text-center py-6 space-y-1">
              <div className="text-2xl">🎉</div>
              <p className="text-sm font-semibold text-main">
                Alle offenen Aufgaben erledigt!
              </p>
            </UiCard>
          ) : (
            <div className="space-y-2">
              {openTasks.map((task) => {
                const assignee = task.assigned_to
                  ? profileMap.get(task.assigned_to)
                  : undefined;
                const isMine = task.assigned_to === currentUser.id;

                return (
                  <UiCard
                    key={task.id}
                    variant="compact"
                    extraClass="!p-2.5 sm:!p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="flex items-start sm:items-center gap-2 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() =>
                          void onUpdateTask(task.id, { done: true })
                        }
                        className="min-w-[44px] min-h-[44px] shrink-0 flex items-center justify-center rounded-input hover:bg-surface-alt transition-colors cursor-pointer"
                        aria-label={`${task.title} als erledigt markieren`}
                      >
                        <span className="w-6 h-6 rounded-md border-2 border-brand-primary/60 bg-surface flex items-center justify-center transition-colors hover:border-brand-primary" />
                      </button>

                      <div className="min-w-0 flex-1 py-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-sm sm:text-base text-main break-words">
                            {task.title}
                          </span>
                          {task.day_label && (
                            <UiBadge variant="accent">
                              📅 {task.day_label}
                            </UiBadge>
                          )}
                        </div>
                        {task.notes && (
                          <p className="text-xs text-muted mt-0.5">
                            {task.notes}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2 pl-12 sm:pl-0 shrink-0">
                      {assignee ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (isMine) {
                              void onUpdateTask(task.id, { assigned_to: null });
                            }
                          }}
                          disabled={!isMine}
                          title={
                            isMine
                              ? 'Tippen, um Aufgabe abzugeben'
                              : `Übernommen von ${assignee.username}`
                          }
                          className={`inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 min-h-[36px] rounded-full bg-surface-alt border border-border text-xs font-semibold text-main ${
                            isMine
                              ? 'hover:bg-surface cursor-pointer'
                              : 'cursor-default'
                          }`}
                        >
                          <UiAvatar
                            name={assignee.username}
                            color={assignee.avatar_color}
                            size="xs"
                          />
                          <span>{assignee.username}</span>
                          {isMine && (
                            <span className="text-muted text-[11px] ml-0.5">
                              ✕
                            </span>
                          )}
                        </button>
                      ) : (
                        <UiButton
                          variant="outline"
                          size="sm"
                          extraClass="!min-h-[36px] text-xs"
                          onClick={() =>
                            void onUpdateTask(task.id, {
                              assigned_to: currentUser.id,
                            })
                          }
                        >
                          🙋 Übernehme ich
                        </UiButton>
                      )}

                      <UiButton
                        variant="ghost"
                        size="sm"
                        extraClass="min-w-[38px] min-h-[38px] !p-1.5 text-danger hover:bg-danger/10"
                        onClick={() => void onDeleteTask(task.id)}
                        title="Aufgabe löschen"
                        aria-label="Aufgabe löschen"
                      >
                        🗑️
                      </UiButton>
                    </div>
                  </UiCard>
                );
              })}
            </div>
          )}

          {/* Done Tasks Section */}
          {doneTasks.length > 0 && (
            <section className="pt-2 space-y-2">
              <div className="px-1 font-display text-sm font-bold text-muted">
                Erledigt ({doneTasks.length})
              </div>
              <div className="space-y-2">
                {doneTasks.map((task) => {
                  const assignee = task.assigned_to
                    ? profileMap.get(task.assigned_to)
                    : undefined;

                  return (
                    <UiCard
                      key={task.id}
                      variant="subtle"
                      extraClass="!p-2 sm:!p-2.5 flex items-center justify-between gap-2 opacity-80"
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() =>
                            void onUpdateTask(task.id, { done: false })
                          }
                          className="min-w-[44px] min-h-[44px] shrink-0 flex items-center justify-center rounded-input hover:bg-surface transition-colors cursor-pointer"
                          aria-label={`${task.title} wieder öffnen`}
                        >
                          <span className="w-6 h-6 rounded-md bg-success text-white flex items-center justify-center text-xs font-bold">
                            ✓
                          </span>
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-medium text-muted line-through break-words">
                              {task.title}
                            </span>
                            {assignee && (
                              <span className="text-[11px] text-muted">
                                · {assignee.username}
                              </span>
                            )}
                          </div>
                          {task.notes && (
                            <p className="text-[11px] text-muted line-through">
                              {task.notes}
                            </p>
                          )}
                        </div>
                      </div>

                      <UiButton
                        variant="ghost"
                        size="sm"
                        extraClass="min-w-[38px] min-h-[38px] !p-1.5 text-danger hover:bg-danger/10 shrink-0"
                        onClick={() => void onDeleteTask(task.id)}
                        title="Aufgabe löschen"
                        aria-label="Aufgabe löschen"
                      >
                        🗑️
                      </UiButton>
                    </UiCard>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
