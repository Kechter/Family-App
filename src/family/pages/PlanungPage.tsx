import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { InventoryTab } from '../components/InventoryTab';
import { MealPlanningTab } from '../components/MealPlanningTab';
import { OrgaTasksTab } from '../components/OrgaTasksTab';
import { ShoppingListTab } from '../components/ShoppingListTab';
import { useFamily } from '../FamilyContext';
import { familyService } from '../familyService';
import type {
  FamilyMealItem,
  FamilyOrgaTask,
  FamilyShoppingItem,
  MealCourse,
  MealStatus,
  Profile,
  ShoppingCategory,
} from '../types';
import { UiAlert, UiBadge, UiButton, UiCard } from '../ui';

export interface PlanungPageProps {
  onOpenWichteln: () => void;
}

type PlanningTab = 'meals' | 'shopping' | 'inventory' | 'orga';

interface PlanningFeedback {
  message: string;
  targetTab?: PlanningTab;
  targetLabel?: string;
}

export const PlanungPage: React.FC<PlanungPageProps> = ({
  onOpenWichteln,
}) => {
  const { currentUser } = useFamily();

  const [activeTab, setActiveTab] = useState<PlanningTab>('meals');
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [meals, setMeals] = useState<FamilyMealItem[]>([]);
  const [shoppingItems, setShoppingItems] = useState<FamilyShoppingItem[]>([]);
  const [orgaTasks, setOrgaTasks] = useState<FamilyOrgaTask[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<PlanningFeedback | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  const showFeedback = useCallback((next: PlanningFeedback) => {
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    setFeedback(next);
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedback(null);
      feedbackTimerRef.current = null;
    }, 5000);
  }, []);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const loadAll = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const [loadedProfiles, loadedMeals, loadedShopping, loadedOrga] =
        await Promise.all([
          familyService.getAllProfiles(),
          familyService.getMealItems(),
          familyService.getShoppingItems(),
          familyService.getOrgaTasks(),
        ]);
      setProfiles(loadedProfiles);
      setMeals(loadedMeals);
      setShoppingItems(loadedShopping);
      setOrgaTasks(loadedOrga);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Planungsdaten konnten nicht geladen werden.',
      );
    } finally {
      if (showSpinner) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll(true);
  }, [loadAll]);

  useEffect(() => {
    const unsubscribe = familyService.subscribeToPlanningChanges(() => {
      void loadAll(false);
    });
    return unsubscribe;
  }, [loadAll]);

  const openShoppingCount = useMemo(
    () => shoppingItems.filter((i) => !i.checked).length,
    [shoppingItems],
  );
  const inventoryCount = useMemo(
    () => shoppingItems.filter((i) => i.checked).length,
    [shoppingItems],
  );
  const openOrgaCount = useMemo(
    () => orgaTasks.filter((t) => !t.done).length,
    [orgaTasks],
  );

  // Meal handlers with optimistic updates
  const handleCreateMeal = async (input: {
    title: string;
    course: MealCourse;
    day_label: string;
    notes: string;
    assigned_to: string | null;
    status: MealStatus;
  }) => {
    setError(null);
    try {
      const created = await familyService.createMealItem({
        ...input,
        created_by: currentUser?.id ?? null,
      });
      setMeals((prev) =>
        prev.some((m) => m.id === created.id) ? prev : [...prev, created],
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gericht konnte nicht erstellt werden.',
      );
    }
  };

  const handleUpdateMeal = async (
    id: string,
    patch: Partial<Omit<FamilyMealItem, 'id' | 'created_at'>>,
  ) => {
    setError(null);
    const snapshot = meals;
    setMeals((prev) =>
      prev.map((m) =>
        m.id === id
          ? { ...m, ...patch, updated_at: new Date().toISOString() }
          : m,
      ),
    );
    try {
      const updated = await familyService.updateMealItem(id, patch);
      setMeals((prev) => prev.map((m) => (m.id === id ? updated : m)));
    } catch (err) {
      setMeals(snapshot);
      setError(
        err instanceof Error
          ? err.message
          : 'Gericht konnte nicht aktualisiert werden.',
      );
    }
  };

  const handleDeleteMeal = async (id: string) => {
    setError(null);
    const snapshot = meals;
    setMeals((prev) => prev.filter((m) => m.id !== id));
    try {
      await familyService.deleteMealItem(id);
    } catch (err) {
      setMeals(snapshot);
      setError(
        err instanceof Error
          ? err.message
          : 'Gericht konnte nicht gelöscht werden.',
      );
    }
  };

  const handleToggleMealVote = async (meal: FamilyMealItem) => {
    if (!currentUser) return;
    setError(null);
    const snapshot = meals;
    const currentVotes = Array.isArray(meal.votes) ? meal.votes : [];
    const hasVoted = currentVotes.includes(currentUser.id);
    const optimisticVotes = hasVoted
      ? currentVotes.filter((uid) => uid !== currentUser.id)
      : Array.from(new Set([...currentVotes, currentUser.id]));

    setMeals((prev) =>
      prev.map((m) =>
        m.id === meal.id
          ? { ...m, votes: optimisticVotes, updated_at: new Date().toISOString() }
          : m,
      ),
    );
    try {
      const updated = await familyService.toggleMealVote(
        meal.id,
        currentUser.id,
      );
      setMeals((prev) => prev.map((m) => (m.id === meal.id ? updated : m)));
    } catch (err) {
      setMeals(snapshot);
      setError(
        err instanceof Error
          ? err.message
          : 'Stimme konnte nicht gespeichert werden.',
      );
    }
  };

  const handleAddRecipeIngredients = async (
    meal: FamilyMealItem,
    items: Array<{
      name: string;
      quantity: string;
      category: ShoppingCategory;
    }>,
  ) => {
    setError(null);
    try {
      const created = await familyService.createShoppingItemsBatch(
        items.map((item) => ({
          name: item.name,
          quantity: item.quantity,
          category: item.category,
          notes: `Für: ${meal.title}`,
          created_by: currentUser?.id ?? null,
        })),
      );
      setShoppingItems((prev) => {
        const existingIds = new Set(prev.map((s) => s.id));
        const additions = created.filter((c) => !existingIds.has(c.id));
        return [...prev, ...additions];
      });
      showFeedback({
        message: `${created.length} Artikel für „${meal.title}“ auf die Einkaufsliste gesetzt.`,
        targetTab: 'shopping',
        targetLabel: 'Einkaufsliste öffnen →',
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Zutaten konnten nicht auf die Einkaufsliste gesetzt werden.',
      );
      throw err;
    }
  };

  // Shopping & Inventory handlers with optimistic updates
  const handleCreateShoppingItem = async (input: {
    name: string;
    quantity: string;
    category: ShoppingCategory;
    notes: string;
  }) => {
    setError(null);
    try {
      const created = await familyService.createShoppingItem({
        ...input,
        created_by: currentUser?.id ?? null,
      });
      setShoppingItems((prev) =>
        prev.some((s) => s.id === created.id) ? prev : [...prev, created],
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Artikel konnte nicht hinzugefügt werden.',
      );
    }
  };

  const handleCreateInventoryItem = async (input: {
    name: string;
    quantity: string;
    category: ShoppingCategory;
  }) => {
    setError(null);
    try {
      const created = await familyService.createShoppingItem({
        ...input,
        checked: true,
        checked_by: currentUser?.id ?? null,
        created_by: currentUser?.id ?? null,
      });
      setShoppingItems((prev) =>
        prev.some((s) => s.id === created.id) ? prev : [...prev, created],
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Artikel konnte nicht ins Inventar eingetragen werden.',
      );
    }
  };

  const handleUpdateShoppingItem = async (
    id: string,
    patch: Partial<Omit<FamilyShoppingItem, 'id' | 'created_at'>>,
  ) => {
    setError(null);
    const snapshot = shoppingItems;
    setShoppingItems((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    );
    try {
      const updated = await familyService.updateShoppingItem(id, patch);
      setShoppingItems((prev) => prev.map((s) => (s.id === id ? updated : s)));
    } catch (err) {
      setShoppingItems(snapshot);
      setError(
        err instanceof Error
          ? err.message
          : 'Artikel konnte nicht aktualisiert werden.',
      );
    }
  };

  const handleCheckOffShoppingItem = async (item: FamilyShoppingItem) => {
    if (!currentUser) return;
    const now = new Date().toISOString();
    await handleUpdateShoppingItem(item.id, {
      checked: true,
      checked_by: currentUser.id,
      checked_at: now,
    });
    showFeedback({
      message: `„${item.name}“ ins Inventar verschoben.`,
      targetTab: 'inventory',
      targetLabel: 'Inventar öffnen →',
    });
  };

  const handleMoveBackToList = async (item: FamilyShoppingItem) => {
    await handleUpdateShoppingItem(item.id, {
      checked: false,
      checked_by: null,
      checked_at: null,
    });
    showFeedback({
      message: `„${item.name}“ wieder auf die Einkaufsliste verschoben.`,
      targetTab: 'shopping',
      targetLabel: 'Einkaufsliste öffnen →',
    });
  };

  const handleDeleteShoppingItem = async (id: string) => {
    setError(null);
    const snapshot = shoppingItems;
    setShoppingItems((prev) => prev.filter((s) => s.id !== id));
    try {
      await familyService.deleteShoppingItem(id);
    } catch (err) {
      setShoppingItems(snapshot);
      setError(
        err instanceof Error
          ? err.message
          : 'Artikel konnte nicht gelöscht werden.',
      );
    }
  };

  const handleClearInventory = async () => {
    setError(null);
    const snapshot = shoppingItems;
    setShoppingItems((prev) => prev.filter((s) => !s.checked));
    try {
      await familyService.clearCheckedShoppingItems();
    } catch (err) {
      setShoppingItems(snapshot);
      setError(
        err instanceof Error
          ? err.message
          : 'Inventar konnte nicht geleert werden.',
      );
    }
  };

  // Orga task handlers with optimistic updates
  const handleCreateOrgaTask = async (input: {
    title: string;
    day_label: string;
    notes: string;
  }) => {
    setError(null);
    try {
      const created = await familyService.createOrgaTask({
        ...input,
        created_by: currentUser?.id ?? null,
      });
      setOrgaTasks((prev) =>
        prev.some((t) => t.id === created.id) ? prev : [...prev, created],
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Aufgabe konnte nicht erstellt werden.',
      );
    }
  };

  const handleUpdateOrgaTask = async (
    id: string,
    patch: Partial<Omit<FamilyOrgaTask, 'id' | 'created_at'>>,
  ) => {
    setError(null);
    const snapshot = orgaTasks;
    setOrgaTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    );
    try {
      const updated = await familyService.updateOrgaTask(id, patch);
      setOrgaTasks((prev) => prev.map((t) => (t.id === id ? updated : t)));
    } catch (err) {
      setOrgaTasks(snapshot);
      setError(
        err instanceof Error
          ? err.message
          : 'Aufgabe konnte nicht aktualisiert werden.',
      );
    }
  };

  const handleDeleteOrgaTask = async (id: string) => {
    setError(null);
    const snapshot = orgaTasks;
    setOrgaTasks((prev) => prev.filter((t) => t.id !== id));
    try {
      await familyService.deleteOrgaTask(id);
    } catch (err) {
      setOrgaTasks(snapshot);
      setError(
        err instanceof Error
          ? err.message
          : 'Aufgabe konnte nicht gelöscht werden.',
      );
    }
  };

  return (
    <div className="max-w-4xl mx-auto page-container">
      {/* Header / Hero Area */}
      <div className="space-y-3">
        <div className="page-header">
          <div>
            <h1 className="page-title">🍽️ Essen &amp; Einkauf</h1>
            <p className="page-subtitle">
              Gemeinsam planen, wer was kocht, mitbringt &amp; einkauft
            </p>
          </div>

          <div className="shrink-0 self-start sm:self-center">
            <UiButton
              variant="outline"
              size="sm"
              onClick={onOpenWichteln}
            >
              🎁 Mein Wichtel-Los
            </UiButton>
          </div>
        </div>

        {/* Compact Live Summary Pills */}
        <div className="flex flex-wrap items-center gap-2">
          <UiBadge variant="primary">
            🍽️ {meals.length} {meals.length === 1 ? 'Gericht' : 'Gerichte'}
          </UiBadge>
          <UiBadge variant="secondary">
            🛒 {openShoppingCount} offen
          </UiBadge>
          <UiBadge variant="success">
            📦 {inventoryCount} im Inventar
          </UiBadge>
          <UiBadge variant="accent">
            ✅ {openOrgaCount}{' '}
            {openOrgaCount === 1 ? 'Aufgabe' : 'Aufgaben'}
          </UiBadge>
        </div>
      </div>

      <UiAlert
        type="error"
        message={error}
        dismissible
        onDismiss={() => setError(null)}
      />

      {feedback && (
        <div
          className="alert-success flex flex-wrap items-center justify-between gap-2"
          role="status"
        >
          <span className="flex-1 text-xs sm:text-sm font-semibold">
            ✅ {feedback.message}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            {feedback.targetTab && feedback.targetLabel && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab(feedback.targetTab!);
                  setFeedback(null);
                }}
                className="text-xs font-bold underline hover:opacity-80 cursor-pointer"
              >
                {feedback.targetLabel}
              </button>
            )}
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="rounded p-0.5 opacity-70 transition hover:opacity-100 cursor-pointer"
              aria-label="Hinweis schließen"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* 4-Tab Segmented Switcher */}
      <div
        role="tablist"
        aria-label="Planungsbereiche"
        className="w-full bg-surface-alt p-1 rounded-btn border border-border grid grid-cols-2 sm:grid-cols-4 gap-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'meals'}
          onClick={() => setActiveTab('meals')}
          className={`flex items-center justify-center gap-1.5 px-2 sm:px-3 py-2 min-h-[44px] rounded-btn text-xs sm:text-sm font-bold transition-all cursor-pointer ${
            activeTab === 'meals'
              ? 'bg-surface text-brand-primary shadow-btn'
              : 'text-muted hover:text-main'
          }`}
        >
          <span className="truncate">🍽️ Essen &amp; Menü</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none ${
              activeTab === 'meals'
                ? 'bg-brand-primary/15 text-brand-primary'
                : 'bg-surface text-muted'
            }`}
          >
            {meals.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'shopping'}
          onClick={() => setActiveTab('shopping')}
          className={`flex items-center justify-center gap-1.5 px-2 sm:px-3 py-2 min-h-[44px] rounded-btn text-xs sm:text-sm font-bold transition-all cursor-pointer ${
            activeTab === 'shopping'
              ? 'bg-surface text-brand-primary shadow-btn'
              : 'text-muted hover:text-main'
          }`}
        >
          <span className="truncate">🛒 Einkaufsliste</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none ${
              activeTab === 'shopping'
                ? 'bg-brand-primary/15 text-brand-primary'
                : 'bg-surface text-muted'
            }`}
          >
            {openShoppingCount}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'inventory'}
          onClick={() => setActiveTab('inventory')}
          className={`flex items-center justify-center gap-1.5 px-2 sm:px-3 py-2 min-h-[44px] rounded-btn text-xs sm:text-sm font-bold transition-all cursor-pointer ${
            activeTab === 'inventory'
              ? 'bg-surface text-brand-primary shadow-btn'
              : 'text-muted hover:text-main'
          }`}
        >
          <span className="truncate">📦 Inventar</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none ${
              activeTab === 'inventory'
                ? 'bg-brand-primary/15 text-brand-primary'
                : 'bg-surface text-muted'
            }`}
          >
            {inventoryCount}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'orga'}
          onClick={() => setActiveTab('orga')}
          className={`flex items-center justify-center gap-1.5 px-2 sm:px-3 py-2 min-h-[44px] rounded-btn text-xs sm:text-sm font-bold transition-all cursor-pointer ${
            activeTab === 'orga'
              ? 'bg-surface text-brand-primary shadow-btn'
              : 'text-muted hover:text-main'
          }`}
        >
          <span className="truncate">✅ Aufgaben &amp; Orga</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none ${
              activeTab === 'orga'
                ? 'bg-brand-primary/15 text-brand-primary'
                : 'bg-surface text-muted'
            }`}
          >
            {openOrgaCount}
          </span>
        </button>
      </div>

      {/* Active Tab Content */}
      {loading ? (
        <UiCard className="py-12 flex flex-col items-center justify-center text-center gap-3">
          <span className="text-4xl animate-pulse" aria-hidden="true">
            🍽️
          </span>
          <p className="text-sm font-medium text-muted">
            Planung wird geladen...
          </p>
        </UiCard>
      ) : (
        currentUser && (
          <>
            {activeTab === 'meals' && (
              <MealPlanningTab
                meals={meals}
                shoppingItems={shoppingItems}
                profiles={profiles}
                currentUser={currentUser}
                onCreateMeal={handleCreateMeal}
                onUpdateMeal={handleUpdateMeal}
                onDeleteMeal={handleDeleteMeal}
                onToggleVote={handleToggleMealVote}
                onAddRecipeIngredients={handleAddRecipeIngredients}
              />
            )}

            {activeTab === 'shopping' && (
              <ShoppingListTab
                items={shoppingItems}
                profiles={profiles}
                currentUser={currentUser}
                onCreateItem={handleCreateShoppingItem}
                onUpdateItem={handleUpdateShoppingItem}
                onCheckOffItem={handleCheckOffShoppingItem}
                onDeleteItem={handleDeleteShoppingItem}
                onOpenInventory={() => setActiveTab('inventory')}
              />
            )}

            {activeTab === 'inventory' && (
              <InventoryTab
                items={shoppingItems}
                profiles={profiles}
                currentUser={currentUser}
                onCreateInventoryItem={handleCreateInventoryItem}
                onMoveBackToList={handleMoveBackToList}
                onDeleteItem={handleDeleteShoppingItem}
                onClearInventory={handleClearInventory}
              />
            )}

            {activeTab === 'orga' && (
              <OrgaTasksTab
                tasks={orgaTasks}
                profiles={profiles}
                currentUser={currentUser}
                onCreateTask={handleCreateOrgaTask}
                onUpdateTask={handleUpdateOrgaTask}
                onDeleteTask={handleDeleteOrgaTask}
              />
            )}
          </>
        )
      )}
    </div>
  );
};
