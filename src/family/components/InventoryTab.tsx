import React, { useMemo, useRef, useState } from 'react';
import {
  SHOPPING_CATEGORY_META,
  SHOPPING_CATEGORY_ORDER,
  type FamilyShoppingItem,
  type Profile,
  type ShoppingCategory,
} from '../types';
import { UiAvatar, UiBadge, UiButton, UiCard, UiConfirmModal } from '../ui';

export interface InventoryTabProps {
  items: FamilyShoppingItem[];
  profiles: Profile[];
  currentUser: Profile;
  onCreateInventoryItem: (input: {
    name: string;
    quantity: string;
    category: ShoppingCategory;
  }) => Promise<void>;
  onMoveBackToList: (item: FamilyShoppingItem) => Promise<void>;
  onDeleteItem: (id: string) => Promise<void>;
  onClearInventory: () => Promise<void>;
}

export const InventoryTab: React.FC<InventoryTabProps> = ({
  items,
  profiles,
  onCreateInventoryItem,
  onMoveBackToList,
  onDeleteItem,
  onClearInventory,
}) => {
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('');
  const [category, setCategory] = useState<ShoppingCategory>('pantry');
  const [adding, setAdding] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<
    ShoppingCategory | 'all'
  >('all');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);

  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const profileMap = useMemo(
    () => new Map(profiles.map((p) => [p.id, p])),
    [profiles],
  );

  const inventoryItems = useMemo(
    () => items.filter((i) => i.checked),
    [items],
  );

  const availableCategories = useMemo(() => {
    const present = new Set(inventoryItems.map((i) => i.category));
    return SHOPPING_CATEGORY_ORDER.filter((cat) => present.has(cat));
  }, [inventoryItems]);

  const effectiveCategory =
    selectedCategory !== 'all' && !availableCategories.includes(selectedCategory)
      ? 'all'
      : selectedCategory;

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return inventoryItems.filter((item) => {
      if (effectiveCategory !== 'all' && item.category !== effectiveCategory) {
        return false;
      }
      if (q) {
        const matchesName = item.name.toLowerCase().includes(q);
        const matchesNotes = item.notes.toLowerCase().includes(q);
        if (!matchesName && !matchesNotes) return false;
      }
      return true;
    });
  }, [inventoryItems, effectiveCategory, searchQuery]);

  const groupedByCategory = useMemo(() => {
    return SHOPPING_CATEGORY_ORDER.map((cat) => ({
      category: cat,
      meta: SHOPPING_CATEGORY_META[cat],
      items: filteredItems.filter((i) => i.category === cat),
    })).filter((g) => g.items.length > 0);
  }, [filteredItems]);

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || adding) return;
    setAdding(true);
    try {
      await onCreateInventoryItem({
        name: name.trim(),
        quantity: quantity.trim(),
        category,
      });
      setName('');
      setQuantity('');
      nameInputRef.current?.focus();
    } finally {
      setAdding(false);
    }
  };

  const handleConfirmClear = async () => {
    setClearing(true);
    try {
      await onClearInventory();
      setConfirmClearOpen(false);
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Note */}
      <UiCard
        variant="subtle"
        extraClass="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
      >
        <p className="text-xs sm:text-sm font-medium text-main">
          📦 Alles, was in der Einkaufsliste abgehakt wurde – oder was schon zu
          Hause da ist.
        </p>
        {inventoryItems.length > 0 && (
          <UiButton
            variant="outline"
            size="sm"
            extraClass="text-danger border-danger/30 hover:bg-danger/10 self-start sm:self-center shrink-0"
            onClick={() => setConfirmClearOpen(true)}
          >
            🧹 Inventar leeren
          </UiButton>
        )}
      </UiCard>

      {/* Quick-Add Directly to Inventar */}
      <UiCard variant="compact" extraClass="border border-brand-secondary/25">
        <form
          onSubmit={handleQuickAdd}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
        >
          <div className="sm:col-span-4">
            <label htmlFor="invQuickName" className="form-label">
              Schon daheim *
            </label>
            <input
              ref={nameInputRef}
              id="invQuickName"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="z.B. Senf, Gewürzgurken, Alufolie..."
              className="input-field min-h-[44px]"
            />
          </div>

          <div className="grid grid-cols-2 sm:contents gap-2.5">
            <div className="sm:col-span-3">
              <label htmlFor="invQuickQty" className="form-label">
                Menge
              </label>
              <input
                id="invQuickQty"
                type="text"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="z.B. 1 Glas"
                className="input-field min-h-[44px]"
              />
            </div>

            <div className="sm:col-span-3">
              <label htmlFor="invQuickCat" className="form-label">
                Kategorie
              </label>
              <select
                id="invQuickCat"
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

          <div className="sm:col-span-2">
            <UiButton
              type="submit"
              variant="secondary"
              block
              loading={adding}
              disabled={!name.trim() || adding}
              extraClass="min-h-[44px] !px-3 text-xs sm:text-sm font-bold"
            >
              + Ins Inventar
            </UiButton>
          </div>
        </form>
      </UiCard>

      {/* Optional Search & Category Filter when there are multiple items */}
      {inventoryItems.length >= 4 && (
        <div className="space-y-2">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Im Inventar suchen..."
              aria-label="Im Inventar suchen"
              className="input-field !py-2 text-sm min-h-[40px]"
            />
          </div>

          {availableCategories.length > 1 && (
            <div className="flex overflow-x-auto no-scrollbar pb-1 sm:pb-0 sm:flex-wrap gap-1.5 items-center">
              <UiButton
                size="sm"
                variant={effectiveCategory === 'all' ? 'primary' : 'outline'}
                extraClass="shrink-0 !min-h-[32px] !py-1"
                onClick={() => setSelectedCategory('all')}
              >
                Alle ({inventoryItems.length})
              </UiButton>
              {availableCategories.map((cat) => {
                const count = inventoryItems.filter(
                  (i) => i.category === cat,
                ).length;
                return (
                  <UiButton
                    key={cat}
                    size="sm"
                    variant={effectiveCategory === cat ? 'primary' : 'outline'}
                    extraClass="shrink-0 !min-h-[32px] !py-1"
                    onClick={() => setSelectedCategory(cat)}
                  >
                    {SHOPPING_CATEGORY_META[cat].emoji}{' '}
                    {SHOPPING_CATEGORY_META[cat].label} ({count})
                  </UiButton>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Inventory Items Grouped by Category */}
      {groupedByCategory.length === 0 ? (
        <UiCard extraClass="text-center py-9 space-y-2">
          <div className="text-4xl">📦</div>
          <h3 className="font-display text-base font-bold text-main">
            {inventoryItems.length === 0
              ? 'Noch keine Artikel im Inventar'
              : 'Keine passenden Artikel gefunden'}
          </h3>
          <p className="text-xs text-muted max-w-xs mx-auto">
            {inventoryItems.length === 0
              ? 'Hake Artikel in der Einkaufsliste ab oder trage oben ein, was schon zu Hause vorrätig ist.'
              : 'Passe deine Suche oder den Kategorie-Filter an.'}
          </p>
        </UiCard>
      ) : (
        <div className="space-y-4">
          {groupedByCategory.map(({ category: cat, meta, items: catItems }) => (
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
                  const ownerId = item.checked_by ?? item.created_by;
                  const owner = ownerId ? profileMap.get(ownerId) : undefined;

                  return (
                    <UiCard
                      key={item.id}
                      variant="compact"
                      extraClass="!p-2.5 sm:!p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <span
                          className="mt-0.5 text-base leading-none shrink-0"
                          aria-hidden="true"
                        >
                          ✅
                        </span>

                        <div className="min-w-0 flex-1 space-y-1">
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

                          <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                            {item.notes && <span>{item.notes}</span>}
                            {owner && (
                              <span className="inline-flex items-center gap-1">
                                <UiAvatar
                                  name={owner.username}
                                  color={owner.avatar_color}
                                  size="xs"
                                />
                                <span>Von {owner.username}</span>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 pl-7 sm:pl-0 shrink-0">
                        <UiButton
                          variant="outline"
                          size="sm"
                          extraClass="!min-h-[36px] text-xs"
                          onClick={() => void onMoveBackToList(item)}
                        >
                          ↩️ Wieder auf Liste
                        </UiButton>

                        <UiButton
                          variant="ghost"
                          size="sm"
                          extraClass="min-w-[36px] min-h-[36px] !p-1 text-base font-bold text-danger hover:bg-danger/10"
                          onClick={() => void onDeleteItem(item.id)}
                          title="Artikel löschen"
                          aria-label="Artikel löschen"
                        >
                          ×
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

      <UiConfirmModal
        open={confirmClearOpen}
        icon="🧹"
        title="Inventar leeren?"
        message={`Möchtest du alle ${inventoryItems.length} Artikel dauerhaft aus dem Inventar entfernen?`}
        confirmLabel="Ja, leeren"
        cancelLabel="Abbrechen"
        variant="danger"
        loading={clearing}
        onConfirm={() => void handleConfirmClear()}
        onCancel={() => {
          if (!clearing) setConfirmClearOpen(false);
        }}
      />
    </div>
  );
};
