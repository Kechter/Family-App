import React, { useMemo, useRef, useState } from 'react';
import {
  SHOPPING_CATEGORY_META,
  SHOPPING_CATEGORY_ORDER,
  type FamilyShoppingItem,
  type Profile,
  type ShoppingCategory,
} from '../types';
import { UiAvatar, UiBadge, UiButton, UiCard } from '../ui';

export interface ShoppingListTabProps {
  items: FamilyShoppingItem[];
  profiles: Profile[];
  currentUser: Profile;
  onCreateItem: (input: {
    name: string;
    quantity: string;
    category: ShoppingCategory;
    notes: string;
  }) => Promise<void>;
  onUpdateItem: (
    id: string,
    patch: Partial<Omit<FamilyShoppingItem, 'id' | 'created_at'>>,
  ) => Promise<void>;
  onCheckOffItem: (item: FamilyShoppingItem) => Promise<void>;
  onDeleteItem: (id: string) => Promise<void>;
  onOpenInventory: () => void;
}

type ShoppingFilter = 'all_open' | 'mine' | 'unassigned';

export const ShoppingListTab: React.FC<ShoppingListTabProps> = ({
  items,
  profiles,
  currentUser,
  onCreateItem,
  onUpdateItem,
  onCheckOffItem,
  onDeleteItem,
  onOpenInventory,
}) => {
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('');
  const [category, setCategory] = useState<ShoppingCategory>('produce');
  const [adding, setAdding] = useState(false);

  const [filter, setFilter] = useState<ShoppingFilter>('all_open');
  const [reassignItemId, setReassignItemId] = useState<string | null>(null);

  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const profileMap = useMemo(
    () => new Map(profiles.map((p) => [p.id, p])),
    [profiles],
  );

  const openItems = useMemo(
    () => items.filter((i) => !i.checked),
    [items],
  );
  const mineCount = useMemo(
    () => openItems.filter((i) => i.assigned_to === currentUser.id).length,
    [openItems, currentUser.id],
  );
  const unassignedCount = useMemo(
    () => openItems.filter((i) => !i.assigned_to).length,
    [openItems],
  );
  const checkedCount = useMemo(
    () => items.filter((i) => i.checked).length,
    [items],
  );

  const filteredOpenItems = useMemo(() => {
    if (filter === 'mine') {
      return openItems.filter((i) => i.assigned_to === currentUser.id);
    }
    if (filter === 'unassigned') {
      return openItems.filter((i) => !i.assigned_to);
    }
    return openItems;
  }, [openItems, filter, currentUser.id]);

  const groupedOpenByCategory = useMemo(() => {
    return SHOPPING_CATEGORY_ORDER.map((cat) => ({
      category: cat,
      meta: SHOPPING_CATEGORY_META[cat],
      items: filteredOpenItems.filter((i) => i.category === cat),
    })).filter((g) => g.items.length > 0);
  }, [filteredOpenItems]);

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || adding) return;
    setAdding(true);
    try {
      await onCreateItem({
        name: name.trim(),
        quantity: quantity.trim(),
        category,
        notes: '',
      });
      setName('');
      setQuantity('');
      nameInputRef.current?.focus();
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Always-visible Quick-Add Bar */}
      <UiCard variant="compact" extraClass="border border-brand-secondary/25">
        <form
          onSubmit={handleQuickAdd}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
        >
          <div className="sm:col-span-5">
            <label htmlFor="shopQuickName" className="form-label">
              Artikel *
            </label>
            <input
              ref={nameInputRef}
              id="shopQuickName"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="z.B. Kartoffeln, Butter, Kerzen..."
              className="input-field min-h-[44px]"
            />
          </div>

          <div className="grid grid-cols-2 sm:contents gap-2.5">
            <div className="sm:col-span-3">
              <label htmlFor="shopQuickQty" className="form-label">
                Menge
              </label>
              <input
                id="shopQuickQty"
                type="text"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="z.B. 2 kg"
                className="input-field min-h-[44px]"
              />
            </div>

            <div className="sm:col-span-3">
              <label htmlFor="shopQuickCat" className="form-label">
                Kategorie
              </label>
              <select
                id="shopQuickCat"
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as ShoppingCategory)
                }
                className="select-field min-h-[44px]"
              >
                {SHOPPING_CATEGORY_ORDER.map((cat) => (
                  <option key={cat} value={cat}>
                    {SHOPPING_CATEGORY_META[cat].emoji}{' '}
                    {SHOPPING_CATEGORY_META[cat].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="sm:col-span-1">
            <UiButton
              type="submit"
              variant="secondary"
              block
              loading={adding}
              disabled={!name.trim() || adding}
              extraClass="min-h-[44px] !px-3 text-base font-bold"
              title="Zur Einkaufsliste hinzufügen"
              aria-label="Zur Einkaufsliste hinzufügen"
            >
              +
            </UiButton>
          </div>
        </form>
      </UiCard>

      {/* Filter Chips */}
      <div className="flex overflow-x-auto no-scrollbar pb-1 sm:pb-0 sm:flex-wrap gap-1.5 items-center">
        <UiButton
          size="sm"
          variant={filter === 'all_open' ? 'primary' : 'outline'}
          extraClass="shrink-0"
          onClick={() => setFilter('all_open')}
        >
          Alle offenen ({openItems.length})
        </UiButton>
        <UiButton
          size="sm"
          variant={filter === 'mine' ? 'primary' : 'outline'}
          extraClass="shrink-0"
          onClick={() => setFilter('mine')}
        >
          Meine ({mineCount})
        </UiButton>
        <UiButton
          size="sm"
          variant={filter === 'unassigned' ? 'primary' : 'outline'}
          extraClass="shrink-0"
          onClick={() => setFilter('unassigned')}
        >
          Noch offen / nicht vergeben ({unassignedCount})
        </UiButton>
      </div>

      {/* Open Items Grouped by Category */}
      {groupedOpenByCategory.length === 0 ? (
        <UiCard extraClass="text-center py-9 space-y-2">
          <div className="text-4xl">🛒</div>
          <h3 className="font-display text-base font-bold text-main">
            {filter === 'mine'
              ? 'Dir sind aktuell keine offenen Einkäufe zugewiesen'
              : filter === 'unassigned'
                ? 'Alle offenen Einkäufe sind bereits vergeben'
                : 'Alles eingekauft!'}
          </h3>
          <p className="text-xs text-muted">
            {filter === 'mine'
              ? 'Tippe bei einem offenen Artikel auf „Kauf ich“, um ihn zu übernehmen.'
              : filter === 'unassigned'
                ? 'Schau unter „Alle offenen“, wer was mitbringt.'
                : 'Füge oben schnell neue Artikel hinzu oder übernimm Zutaten aus einem Rezept.'}
          </p>
        </UiCard>
      ) : (
        <div className="space-y-4">
          {groupedOpenByCategory.map(({ category: cat, meta, items: catItems }) => (
            <section key={cat} className="space-y-2">
              <div className="flex items-center gap-2 px-1">
                <span className="text-base">{meta.emoji}</span>
                <h3 className="font-display text-sm sm:text-base font-bold text-main">
                  {meta.label}
                </h3>
                <UiBadge variant="neutral">{catItems.length}</UiBadge>
              </div>

              <div className="space-y-2">
                {catItems.map((item) => {
                  const assignee = item.assigned_to
                    ? profileMap.get(item.assigned_to)
                    : undefined;
                  const isMine = item.assigned_to === currentUser.id;
                  const isReassigning = reassignItemId === item.id;

                  return (
                    <UiCard
                      key={item.id}
                      variant="compact"
                      extraClass="!p-2.5 sm:!p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="flex items-start sm:items-center gap-2 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => void onCheckOffItem(item)}
                          className="min-w-[44px] min-h-[44px] shrink-0 flex items-center justify-center rounded-input hover:bg-surface-alt transition-colors cursor-pointer"
                          aria-label={`${item.name} abhaken und ins Inventar verschieben`}
                          title="Abhaken → ins Inventar"
                        >
                          <span className="w-6 h-6 rounded-md border-2 border-brand-secondary/60 bg-surface flex items-center justify-center transition-colors hover:border-brand-secondary" />
                        </button>

                        <div className="min-w-0 flex-1 py-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-sm sm:text-base text-main break-words">
                              {item.name}
                            </span>
                            {item.quantity && (
                              <UiBadge variant="accent">
                                {item.quantity}
                              </UiBadge>
                            )}
                          </div>
                          {item.notes && (
                            <p className="text-xs text-muted mt-0.5">
                              {item.notes}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-2 pl-12 sm:pl-0 shrink-0">
                        {isReassigning ? (
                          <div className="flex items-center gap-1.5">
                            <select
                              value={item.assigned_to ?? ''}
                              onChange={(e) => {
                                const val = e.target.value || null;
                                setReassignItemId(null);
                                void onUpdateItem(item.id, {
                                  assigned_to: val,
                                });
                              }}
                              onBlur={() => setReassignItemId(null)}
                              autoFocus
                              className="select-field !py-1.5 !px-2.5 text-xs min-h-[36px] w-auto"
                            >
                              <option value="">Noch offen</option>
                              {profiles.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.username}
                                </option>
                              ))}
                            </select>
                          </div>
                        ) : assignee ? (
                          <button
                            type="button"
                            onClick={() => {
                              if (isMine) {
                                void onUpdateItem(item.id, {
                                  assigned_to: null,
                                });
                              } else {
                                setReassignItemId(item.id);
                              }
                            }}
                            title={
                              isMine
                                ? 'Tippen, um Zuweisung aufzuheben'
                                : 'Tippen, um neu zuzuweisen'
                            }
                            className="inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 min-h-[36px] rounded-full bg-surface-alt hover:bg-surface border border-border text-xs font-semibold text-main transition-colors cursor-pointer"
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
                              void onUpdateItem(item.id, {
                                assigned_to: currentUser.id,
                              })
                            }
                          >
                            🛍️ Kauf ich
                          </UiButton>
                        )}

                        <UiButton
                          variant="ghost"
                          size="sm"
                          extraClass="min-w-[38px] min-h-[38px] !p-1.5 text-danger hover:bg-danger/10"
                          onClick={() => void onDeleteItem(item.id)}
                          title="Artikel löschen"
                          aria-label="Artikel löschen"
                        >
                          🗑️
                        </UiButton>
                      </div>
                    </UiCard>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Compact link card to Inventory */}
      <UiCard
        variant="subtle"
        extraClass="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
      >
        <span className="text-xs sm:text-sm font-semibold text-main">
          📦 {checkedCount}{' '}
          {checkedCount === 1
            ? 'Artikel ist bereits im Inventar'
            : 'Artikel sind bereits im Inventar'}
        </span>
        <UiButton
          variant="outline"
          size="sm"
          extraClass="self-start sm:self-center shrink-0"
          onClick={onOpenInventory}
        >
          Inventar öffnen →
        </UiButton>
      </UiCard>
    </div>
  );
};
