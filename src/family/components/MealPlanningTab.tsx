import React, { useMemo, useState } from 'react';
import {
  MEAL_COURSE_META,
  MEAL_COURSE_ORDER,
  MEAL_STATUS_META,
  PLANNING_DAY_PRESETS,
  type FamilyMealItem,
  type FamilyShoppingItem,
  type MealCourse,
  type MealStatus,
  type Profile,
  type ShoppingCategory,
} from '../types';
import { UiAvatar, UiBadge, UiButton, UiCard } from '../ui';
import { RecipeToShoppingModal } from './RecipeToShoppingModal';

export interface MealPlanningTabProps {
  meals: FamilyMealItem[];
  shoppingItems: FamilyShoppingItem[];
  profiles: Profile[];
  currentUser: Profile;
  onCreateMeal: (input: {
    title: string;
    course: MealCourse;
    day_label: string;
    notes: string;
    assigned_to: string | null;
    status: MealStatus;
  }) => Promise<void>;
  onUpdateMeal: (
    id: string,
    patch: Partial<Omit<FamilyMealItem, 'id' | 'created_at'>>,
  ) => Promise<void>;
  onDeleteMeal: (id: string) => Promise<void>;
  onToggleVote: (meal: FamilyMealItem) => Promise<void>;
  onAddRecipeIngredients: (
    meal: FamilyMealItem,
    items: Array<{
      name: string;
      quantity: string;
      category: ShoppingCategory;
    }>,
  ) => Promise<void>;
}

type MealFilterMode = 'all' | 'ideas' | 'planned_ready';

const NEXT_STATUS: Record<MealStatus, MealStatus> = {
  idea: 'planned',
  planned: 'ready',
  ready: 'idea',
};

function sortByVotesAndCreatedAt(a: FamilyMealItem, b: FamilyMealItem): number {
  const votesDiff = (b.votes?.length ?? 0) - (a.votes?.length ?? 0);
  if (votesDiff !== 0) return votesDiff;
  return a.created_at.localeCompare(b.created_at);
}

function getCourseLeaders(
  meals: FamilyMealItem[],
  course: MealCourse,
): { titles: string[]; count: number } | null {
  const candidates = meals
    .filter((m) => m.course === course && (m.votes?.length ?? 0) > 0)
    .sort(sortByVotesAndCreatedAt);
  if (candidates.length === 0) return null;
  const maxVotes = candidates[0].votes.length;
  const leaders = candidates
    .filter((m) => m.votes.length === maxVotes)
    .map((m) => m.title);
  return { titles: leaders, count: maxVotes };
}

export const MealPlanningTab: React.FC<MealPlanningTabProps> = ({
  meals,
  shoppingItems,
  profiles,
  currentUser,
  onCreateMeal,
  onUpdateMeal,
  onDeleteMeal,
  onToggleVote,
  onAddRecipeIngredients,
}) => {
  const [filterMode, setFilterMode] = useState<MealFilterMode>('all');
  const [selectedDay, setSelectedDay] = useState<string>('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [recipeModalMeal, setRecipeModalMeal] = useState<FamilyMealItem | null>(
    null,
  );

  // Add form state
  const [title, setTitle] = useState('');
  const [course, setCourse] = useState<MealCourse>('main');
  const [dayLabel, setDayLabel] = useState('');
  const [assignedTo, setAssignedTo] = useState<string>('');
  const [status, setStatus] = useState<MealStatus>('idea');
  const [notes, setNotes] = useState('');

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCourse, setEditCourse] = useState<MealCourse>('main');
  const [editDayLabel, setEditDayLabel] = useState('');
  const [editAssignedTo, setEditAssignedTo] = useState<string>('');
  const [editStatus, setEditStatus] = useState<MealStatus>('planned');
  const [editNotes, setEditNotes] = useState('');

  const profileMap = useMemo(
    () => new Map(profiles.map((p) => [p.id, p])),
    [profiles],
  );

  // Abstimmung summary stats across all meals
  const votingSummary = useMemo(() => {
    const voterSet = new Set<string>();
    let totalVotes = 0;
    for (const meal of meals) {
      for (const uid of meal.votes ?? []) {
        voterSet.add(uid);
        totalVotes += 1;
      }
    }
    const topMain = getCourseLeaders(meals, 'main');
    const topSalad = getCourseLeaders(meals, 'salad');
    return {
      uniqueVoterCount: voterSet.size,
      totalVotes,
      topMain,
      topSalad,
    };
  }, [meals]);

  const ideaCount = useMemo(
    () => meals.filter((m) => m.status === 'idea').length,
    [meals],
  );
  const plannedReadyCount = useMemo(
    () => meals.filter((m) => m.status !== 'idea').length,
    [meals],
  );

  const availableDays = useMemo(() => {
    const unique = Array.from(
      new Set(
        meals.map((m) => m.day_label.trim()).filter((d) => d.length > 0),
      ),
    );
    const presetOrder = new Map<string, number>(
      PLANNING_DAY_PRESETS.map((d, idx) => [d, idx]),
    );
    return unique.sort((a, b) => {
      const idxA = presetOrder.get(a);
      const idxB = presetOrder.get(b);
      if (idxA !== undefined && idxB !== undefined) return idxA - idxB;
      if (idxA !== undefined) return -1;
      if (idxB !== undefined) return 1;
      return a.localeCompare(b, 'de');
    });
  }, [meals]);

  const effectiveDay =
    selectedDay !== 'all' && !availableDays.includes(selectedDay)
      ? 'all'
      : selectedDay;

  const filteredMeals = useMemo(() => {
    return meals.filter((m) => {
      if (filterMode === 'ideas' && m.status !== 'idea') return false;
      if (filterMode === 'planned_ready' && m.status === 'idea') return false;
      if (effectiveDay !== 'all' && m.day_label.trim() !== effectiveDay) {
        return false;
      }
      return true;
    });
  }, [meals, filterMode, effectiveDay]);

  const groupedByCourse = useMemo(() => {
    return MEAL_COURSE_ORDER.map((c) => {
      const items = filteredMeals
        .filter((m) => m.course === c)
        .sort(sortByVotesAndCreatedAt);
      const maxVotes = items.reduce(
        (max, item) => Math.max(max, item.votes?.length ?? 0),
        0,
      );
      return {
        course: c,
        meta: MEAL_COURSE_META[c],
        items,
        maxVotes,
      };
    }).filter((g) => g.items.length > 0);
  }, [filteredMeals]);

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || saving) return;
    setSaving(true);
    try {
      await onCreateMeal({
        title: title.trim(),
        course,
        day_label: dayLabel.trim(),
        notes: notes.trim(),
        assigned_to: assignedTo || null,
        status,
      });
      setTitle('');
      setCourse('main');
      setDayLabel('');
      setAssignedTo('');
      setStatus(filterMode === 'planned_ready' ? 'planned' : 'idea');
      setNotes('');
      setShowAddForm(false);
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (meal: FamilyMealItem) => {
    setEditingId(meal.id);
    setEditTitle(meal.title);
    setEditCourse(meal.course);
    setEditDayLabel(meal.day_label);
    setEditAssignedTo(meal.assigned_to ?? '');
    setEditStatus(meal.status);
    setEditNotes(meal.notes);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId || !editTitle.trim() || saving) return;
    setSaving(true);
    try {
      await onUpdateMeal(editingId, {
        title: editTitle.trim(),
        course: editCourse,
        day_label: editDayLabel.trim(),
        assigned_to: editAssignedTo || null,
        status: editStatus,
        notes: editNotes.trim(),
      });
      setEditingId(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Abstimmung Summary / Banner */}
      <UiCard
        variant="subtle"
        extraClass="border-brand-accent/40 bg-gradient-to-br from-surface to-surface-alt/80 space-y-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="space-y-0.5">
            <p className="text-sm sm:text-base font-bold text-main">
              🗳️ Abstimmung: Tippe auf 👍 bei allen Gerichten, die du gut findest!
            </p>
            <p className="text-xs text-muted">
              {votingSummary.uniqueVoterCount === 0
                ? 'Noch keine Stimmen abgegeben – mach den Anfang!'
                : `${votingSummary.uniqueVoterCount} ${
                    votingSummary.uniqueVoterCount === 1
                      ? 'Familienmitglied hat'
                      : 'Familienmitglieder haben'
                  } bisher abgestimmt (${votingSummary.totalVotes} ${
                    votingSummary.totalVotes === 1 ? 'Stimme' : 'Stimmen'
                  } gesamt)`}
            </p>
          </div>
          {votingSummary.uniqueVoterCount > 0 && (
            <UiBadge variant="primary" extraClass="self-start sm:self-center shrink-0">
              🗳️ {votingSummary.uniqueVoterCount} abgestimmt
            </UiBadge>
          )}
        </div>

        {votingSummary.totalVotes > 0 &&
          (votingSummary.topMain || votingSummary.topSalad) && (
            <div className="pt-2 border-t border-border/60 flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-main">
                🏆 Aktuelle Favoriten:
              </span>
              {votingSummary.topMain && (
                <UiBadge variant="accent">
                  🍖{' '}
                  {votingSummary.topMain.titles.join(' / ')} (
                  {votingSummary.topMain.count} 👍)
                </UiBadge>
              )}
              {votingSummary.topSalad && (
                <UiBadge variant="secondary">
                  🥗{' '}
                  {votingSummary.topSalad.titles.join(' / ')} (
                  {votingSummary.topSalad.count} 👍)
                </UiBadge>
              )}
            </div>
          )}
      </UiCard>

      {/* Top Toolbar: Mode filter chips + Day filter + Add button */}
      <div className="space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="flex overflow-x-auto no-scrollbar pb-1 sm:pb-0 sm:flex-wrap gap-1.5 items-center">
            <UiButton
              size="sm"
              variant={filterMode === 'all' ? 'primary' : 'outline'}
              extraClass="shrink-0"
              onClick={() => setFilterMode('all')}
            >
              Alle ({meals.length})
            </UiButton>
            <UiButton
              size="sm"
              variant={filterMode === 'ideas' ? 'primary' : 'outline'}
              extraClass="shrink-0"
              onClick={() => setFilterMode('ideas')}
            >
              🗳️ Abstimmung (Ideen) ({ideaCount})
            </UiButton>
            <UiButton
              size="sm"
              variant={filterMode === 'planned_ready' ? 'primary' : 'outline'}
              extraClass="shrink-0"
              onClick={() => setFilterMode('planned_ready')}
            >
              📝 Geplant &amp; Fertig ({plannedReadyCount})
            </UiButton>
          </div>

          <UiButton
            variant={showAddForm ? 'ghost' : 'secondary'}
            size="sm"
            extraClass="shrink-0 self-start sm:self-auto"
            onClick={() => setShowAddForm((prev) => !prev)}
          >
            {showAddForm ? '✕ Formular schließen' : '+ Gericht hinzufügen'}
          </UiButton>
        </div>

        {/* Day filter pills when multiple days exist */}
        {availableDays.length > 1 && (
          <div className="flex overflow-x-auto no-scrollbar pb-1 sm:pb-0 sm:flex-wrap gap-1.5 items-center">
            <span className="text-xs font-semibold text-muted shrink-0 mr-1">
              📅 Tag:
            </span>
            <UiButton
              size="sm"
              variant={effectiveDay === 'all' ? 'secondary' : 'outline'}
              extraClass="shrink-0 !min-h-[32px] !py-1"
              onClick={() => setSelectedDay('all')}
            >
              Alle Tage
            </UiButton>
            {availableDays.map((day) => {
              const count = meals.filter(
                (m) => m.day_label.trim() === day,
              ).length;
              return (
                <UiButton
                  key={day}
                  size="sm"
                  variant={effectiveDay === day ? 'secondary' : 'outline'}
                  extraClass="shrink-0 !min-h-[32px] !py-1"
                  onClick={() => setSelectedDay(day)}
                >
                  {day} ({count})
                </UiButton>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Meal Form */}
      {showAddForm && (
        <UiCard extraClass="border-2 border-brand-accent/40 space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-border">
            <h2 className="section-title">🍽️ Neues Gericht / Idee eintragen</h2>
          </div>

          <form onSubmit={handleAddSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div className="sm:col-span-2">
                <label htmlFor="mealTitle" className="form-label">
                  Gericht / Beitrag *
                </label>
                <input
                  id="mealTitle"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="z.B. Pelmeni, Olivje oder Tiramisu"
                  className="input-field"
                />
              </div>

              <div>
                <label htmlFor="mealCourse" className="form-label">
                  Gang
                </label>
                <select
                  id="mealCourse"
                  value={course}
                  onChange={(e) => setCourse(e.target.value as MealCourse)}
                  className="select-field"
                >
                  {MEAL_COURSE_ORDER.map((c) => (
                    <option key={c} value={c}>
                      {MEAL_COURSE_META[c].emoji} {MEAL_COURSE_META[c].label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2 lg:col-span-3 space-y-2">
                <label htmlFor="mealDay" className="form-label !mb-0">
                  Tag / Anlass (optional)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {PLANNING_DAY_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() =>
                        setDayLabel((prev) => (prev === preset ? '' : preset))
                      }
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                        dayLabel === preset
                          ? 'bg-brand-primary text-white border-brand-primary'
                          : 'bg-surface-alt text-muted border-border hover:text-main'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <input
                  id="mealDay"
                  type="text"
                  value={dayLabel}
                  onChange={(e) => setDayLabel(e.target.value)}
                  placeholder="Preset wählen oder eigenen Tag eingeben (z.B. Silvester)"
                  className="input-field"
                />
              </div>

              <div>
                <label htmlFor="mealAssignee" className="form-label">
                  Wer macht&apos;s?
                </label>
                <select
                  id="mealAssignee"
                  value={assignedTo}
                  onChange={(e) => setAssignedTo(e.target.value)}
                  className="select-field"
                >
                  <option value="">Noch offen</option>
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.username}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="mealStatus" className="form-label">
                  Status
                </label>
                <select
                  id="mealStatus"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as MealStatus)}
                  className="select-field"
                >
                  {(['idea', 'planned', 'ready'] as MealStatus[]).map((st) => (
                    <option key={st} value={st}>
                      {MEAL_STATUS_META[st].emoji} {MEAL_STATUS_META[st].label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="mealNotes" className="form-label">
                  Notiz (optional)
                </label>
                <input
                  id="mealNotes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="z.B. vegan, für 8 Personen..."
                  className="input-field"
                />
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-1">
              <UiButton
                type="button"
                variant="ghost"
                onClick={() => setShowAddForm(false)}
              >
                Abbrechen
              </UiButton>
              <UiButton
                type="submit"
                variant="secondary"
                loading={saving}
                disabled={!title.trim() || saving}
              >
                💾 Gericht speichern
              </UiButton>
            </div>
          </form>
        </UiCard>
      )}

      {/* Meals Grouped by Course */}
      {groupedByCourse.length === 0 ? (
        <UiCard extraClass="text-center py-10 space-y-3">
          <div className="text-4xl">🍲</div>
          <h3 className="font-display text-base font-bold text-main">
            Keine passenden Gerichte gefunden
          </h3>
          <p className="text-xs text-muted max-w-xs mx-auto">
            {meals.length === 0
              ? 'Plant hier gemeinsam Fleischgerichte, Salate, Vorspeisen, Desserts und Getränke für die Festtage.'
              : 'Für diesen Filter gibt es aktuell keine Einträge. Wechsle den Filter oder füge eine neue Idee hinzu.'}
          </p>
          <UiButton
            variant="secondary"
            size="sm"
            onClick={() => setShowAddForm(true)}
          >
            + Neues Gericht hinzufügen
          </UiButton>
        </UiCard>
      ) : (
        <div className="space-y-5">
          {groupedByCourse.map(({ course: c, meta, items, maxVotes }) => (
            <section key={c} className="space-y-2.5">
              <div className="flex items-center gap-2 px-1">
                <span className="text-lg">{meta.emoji}</span>
                <h3 className="font-display text-base font-bold text-main">
                  {meta.label}
                </h3>
                <UiBadge variant="neutral">{items.length}</UiBadge>
              </div>

              <div className="space-y-2.5">
                {items.map((meal) => {
                  const assignee = meal.assigned_to
                    ? profileMap.get(meal.assigned_to)
                    : undefined;
                  const statusMeta = MEAL_STATUS_META[meal.status];
                  const isMine = meal.assigned_to === currentUser.id;
                  const isEditing = editingId === meal.id;

                  const votes = Array.isArray(meal.votes) ? meal.votes : [];
                  const hasVoted = votes.includes(currentUser.id);
                  const isCourseFavorite =
                    maxVotes > 0 && votes.length === maxVotes;
                  const voterProfiles = votes.map((uid) => ({
                    id: uid,
                    profile: profileMap.get(uid),
                  }));
                  const voterNames = voterProfiles
                    .map((v) => v.profile?.username ?? 'Familienmitglied')
                    .join(', ');

                  if (isEditing) {
                    return (
                      <UiCard
                        key={meal.id}
                        variant="compact"
                        extraClass="border-2 border-brand-primary/40"
                      >
                        <form onSubmit={handleSaveEdit} className="space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            <div className="sm:col-span-2">
                              <label className="form-label">Titel *</label>
                              <input
                                type="text"
                                required
                                value={editTitle}
                                onChange={(e) => setEditTitle(e.target.value)}
                                className="input-field"
                              />
                            </div>
                            <div>
                              <label className="form-label">Gang</label>
                              <select
                                value={editCourse}
                                onChange={(e) =>
                                  setEditCourse(e.target.value as MealCourse)
                                }
                                className="select-field"
                              >
                                {MEAL_COURSE_ORDER.map((mc) => (
                                  <option key={mc} value={mc}>
                                    {MEAL_COURSE_META[mc].emoji}{' '}
                                    {MEAL_COURSE_META[mc].label}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="sm:col-span-2 lg:col-span-3 space-y-1.5">
                              <label className="form-label !mb-0">
                                Tag / Anlass
                              </label>
                              <div className="flex flex-wrap gap-1.5">
                                {PLANNING_DAY_PRESETS.map((preset) => (
                                  <button
                                    key={preset}
                                    type="button"
                                    onClick={() =>
                                      setEditDayLabel((prev) =>
                                        prev === preset ? '' : preset,
                                      )
                                    }
                                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                                      editDayLabel === preset
                                        ? 'bg-brand-primary text-white border-brand-primary'
                                        : 'bg-surface-alt text-muted border-border hover:text-main'
                                    }`}
                                  >
                                    {preset}
                                  </button>
                                ))}
                              </div>
                              <input
                                type="text"
                                value={editDayLabel}
                                onChange={(e) => setEditDayLabel(e.target.value)}
                                placeholder="Tag / Anlass"
                                className="input-field"
                              />
                            </div>
                            <div>
                              <label className="form-label">Wer macht&apos;s?</label>
                              <select
                                value={editAssignedTo}
                                onChange={(e) =>
                                  setEditAssignedTo(e.target.value)
                                }
                                className="select-field"
                              >
                                <option value="">Noch offen</option>
                                {profiles.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.username}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="form-label">Status</label>
                              <select
                                value={editStatus}
                                onChange={(e) =>
                                  setEditStatus(e.target.value as MealStatus)
                                }
                                className="select-field"
                              >
                                {(['idea', 'planned', 'ready'] as MealStatus[]).map(
                                  (st) => (
                                    <option key={st} value={st}>
                                      {MEAL_STATUS_META[st].emoji}{' '}
                                      {MEAL_STATUS_META[st].label}
                                    </option>
                                  ),
                                )}
                              </select>
                            </div>
                            <div>
                              <label className="form-label">Notiz</label>
                              <input
                                type="text"
                                value={editNotes}
                                onChange={(e) => setEditNotes(e.target.value)}
                                placeholder="Optionale Notiz"
                                className="input-field"
                              />
                            </div>
                          </div>

                          <div className="flex justify-end gap-2">
                            <UiButton
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => setEditingId(null)}
                            >
                              Abbrechen
                            </UiButton>
                            <UiButton
                              type="submit"
                              variant="primary"
                              size="sm"
                              loading={saving}
                              disabled={!editTitle.trim() || saving}
                            >
                              Speichern
                            </UiButton>
                          </div>
                        </form>
                      </UiCard>
                    );
                  }

                  return (
                    <UiCard
                      key={meal.id}
                      variant="compact"
                      extraClass={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isCourseFavorite
                          ? 'border-brand-accent/60 bg-brand-accent/[0.03]'
                          : ''
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm sm:text-base text-main break-words">
                            {meal.title}
                          </span>
                          {isCourseFavorite && (
                            <UiBadge variant="accent">🏆 Favorit</UiBadge>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              void onUpdateMeal(meal.id, {
                                status: NEXT_STATUS[meal.status],
                              })
                            }
                            className="cursor-pointer transition-transform active:scale-95"
                            title="Tippen um Status zu wechseln"
                          >
                            <UiBadge variant={statusMeta.variant}>
                              {statusMeta.emoji} {statusMeta.label}
                            </UiBadge>
                          </button>
                          {meal.day_label && (
                            <UiBadge variant="accent">
                              📅 {meal.day_label}
                            </UiBadge>
                          )}
                        </div>

                        {meal.notes && (
                          <p className="text-xs text-muted leading-relaxed">
                            {meal.notes}
                          </p>
                        )}

                        {votes.length > 0 && (
                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            <div className="flex -space-x-1.5">
                              {voterProfiles.slice(0, 6).map((v) => (
                                <UiAvatar
                                  key={v.id}
                                  name={v.profile?.username ?? 'F'}
                                  color={v.profile?.avatar_color}
                                  size="xs"
                                  extraClass="ring-2 ring-surface"
                                />
                              ))}
                              {voterProfiles.length > 6 && (
                                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-surface-alt border border-border text-[10px] font-bold text-muted ring-2 ring-surface">
                                  +{voterProfiles.length - 6}
                                </span>
                              )}
                            </div>
                            <span className="text-xs text-muted font-medium">
                              {voterNames}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-border/60 shrink-0">
                        <UiButton
                          variant={hasVoted ? 'primary' : 'outline'}
                          size="sm"
                          aria-pressed={hasVoted}
                          extraClass="!min-h-[42px] px-3.5 text-xs font-bold"
                          onClick={() => void onToggleVote(meal)}
                          title={
                            hasVoted
                              ? 'Deine Stimme zurücknehmen'
                              : 'Für dieses Gericht abstimmen'
                          }
                        >
                          {votes.length > 0
                            ? `👍 ${votes.length}`
                            : '👍 Gefällt mir'}
                        </UiButton>

                        {assignee ? (
                          <div className="flex items-center gap-1.5">
                            <div className="inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full bg-surface-alt border border-border text-xs font-semibold text-main">
                              <UiAvatar
                                name={assignee.username}
                                color={assignee.avatar_color}
                                size="xs"
                              />
                              <span>{assignee.username}</span>
                            </div>
                            {isMine && (
                              <UiButton
                                variant="ghost"
                                size="sm"
                                extraClass="!px-2 !min-h-[34px] text-xs"
                                onClick={() =>
                                  void onUpdateMeal(meal.id, {
                                    assigned_to: null,
                                  })
                                }
                              >
                                Abgeben
                              </UiButton>
                            )}
                          </div>
                        ) : (
                          <UiButton
                            variant="outline"
                            size="sm"
                            extraClass="!min-h-[36px] text-xs"
                            onClick={() =>
                              void onUpdateMeal(meal.id, {
                                assigned_to: currentUser.id,
                              })
                            }
                          >
                            🙋 Übernehme ich
                          </UiButton>
                        )}

                        <UiButton
                          variant="outline"
                          size="sm"
                          extraClass="!min-h-[36px] text-xs"
                          onClick={() => setRecipeModalMeal(meal)}
                        >
                          🛒 Auf Einkaufsliste
                        </UiButton>

                        <div className="flex items-center gap-1">
                          <UiButton
                            variant="ghost"
                            size="sm"
                            extraClass="min-w-[38px] min-h-[38px] !p-1.5"
                            onClick={() => startEdit(meal)}
                            title="Gericht bearbeiten"
                            aria-label="Gericht bearbeiten"
                          >
                            ✏️
                          </UiButton>
                          <UiButton
                            variant="ghost"
                            size="sm"
                            extraClass="min-w-[38px] min-h-[38px] !p-1.5 text-danger hover:bg-danger/10"
                            onClick={() => void onDeleteMeal(meal.id)}
                            title="Gericht löschen"
                            aria-label="Gericht löschen"
                          >
                            🗑️
                          </UiButton>
                        </div>
                      </div>
                    </UiCard>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      <RecipeToShoppingModal
        open={recipeModalMeal !== null}
        meal={recipeModalMeal}
        shoppingItems={shoppingItems}
        onClose={() => setRecipeModalMeal(null)}
        onAddRecipeIngredients={onAddRecipeIngredients}
      />
    </div>
  );
};
