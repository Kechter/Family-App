import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getRecipeIngredientsForMeal } from '../data/recipeIngredients';
import {
  SHOPPING_CATEGORY_META,
  SHOPPING_CATEGORY_ORDER,
  type FamilyMealItem,
  type FamilyShoppingItem,
  type ShoppingCategory,
} from '../types';
import { UiBadge, UiButton } from '../ui';

export interface RecipeToShoppingModalProps {
  open: boolean;
  meal: FamilyMealItem | null;
  shoppingItems: FamilyShoppingItem[];
  onClose: () => void;
  onAddRecipeIngredients: (
    meal: FamilyMealItem,
    items: Array<{
      name: string;
      quantity: string;
      category: ShoppingCategory;
    }>,
  ) => Promise<void>;
}

type ExistingStatus = 'on_list' | 'in_inventory' | null;

interface DraftIngredientRow {
  id: string;
  name: string;
  quantity: string;
  category: ShoppingCategory;
  selected: boolean;
  existingStatus: ExistingStatus;
  isCustom: boolean;
}

function normalizeIngredientName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export const RecipeToShoppingModal: React.FC<RecipeToShoppingModalProps> = ({
  open,
  meal,
  shoppingItems,
  onClose,
  onAddRecipeIngredients,
}) => {
  const [rows, setRows] = useState<DraftIngredientRow[]>([]);
  const [hasPresets, setHasPresets] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const nextCustomRowIdRef = useRef(0);
  const focusLastRowRef = useRef(false);
  const lastRowInputRef = useRef<HTMLInputElement | null>(null);

  const existingStatusMap = useMemo(() => {
    const map = new Map<string, ExistingStatus>();
    for (const item of shoppingItems) {
      const key = normalizeIngredientName(item.name);
      if (!key) continue;
      const current = map.get(key);
      if (!item.checked) {
        map.set(key, 'on_list');
      } else if (!current) {
        map.set(key, 'in_inventory');
      }
    }
    return map;
  }, [shoppingItems]);

  useEffect(() => {
    if (!open || !meal) {
      setRows([]);
      return;
    }

    const presets = getRecipeIngredientsForMeal(meal.title);
    if (presets.length > 0) {
      setHasPresets(true);
      setRows(
        presets.map((preset, idx) => {
          const existingStatus =
            existingStatusMap.get(normalizeIngredientName(preset.name)) ?? null;
          return {
            id: `preset-${idx}`,
            name: preset.name,
            quantity: preset.quantity,
            category: preset.category,
            selected: existingStatus === null,
            existingStatus,
            isCustom: false,
          };
        }),
      );
    } else {
      setHasPresets(false);
      const existingStatus =
        existingStatusMap.get(normalizeIngredientName(meal.title)) ?? null;
      setRows([
        {
          id: 'custom-initial',
          name: meal.title,
          quantity: '',
          category: 'other',
          selected: true,
          existingStatus,
          isCustom: true,
        },
      ]);
    }
  }, [open, meal, existingStatusMap]);

  useEffect(() => {
    if (focusLastRowRef.current) {
      focusLastRowRef.current = false;
      lastRowInputRef.current?.focus();
    }
  }, [rows.length]);

  if (!open || !meal) return null;

  const selectedRows = rows.filter(
    (r) => r.selected && r.name.trim().length > 0,
  );
  const selectedCount = selectedRows.length;
  const allSelected =
    rows.length > 0 && rows.every((r) => r.selected);

  const toggleRow = (id: string) => {
    setRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, selected: !r.selected } : r)),
    );
  };

  const updateRow = (
    id: string,
    patch: Partial<Pick<DraftIngredientRow, 'name' | 'quantity' | 'category'>>,
  ) => {
    setRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    );
  };

  const removeCustomRow = (id: string) => {
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  const handleAddCustomLine = () => {
    nextCustomRowIdRef.current += 1;
    focusLastRowRef.current = true;
    setRows((prev) => [
      ...prev,
      {
        id: `custom-${Date.now()}-${nextCustomRowIdRef.current}`,
        name: '',
        quantity: '',
        category: 'produce',
        selected: true,
        existingStatus: null,
        isCustom: true,
      },
    ]);
  };

  const handleToggleAll = () => {
    const target = !allSelected;
    setRows((prev) => prev.map((r) => ({ ...r, selected: target })));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedCount === 0 || submitting) return;
    setSubmitting(true);
    try {
      await onAddRecipeIngredients(
        meal,
        selectedRows.map((r) => ({
          name: r.name.trim(),
          quantity: r.quantity.trim(),
          category: r.category,
        })),
      );
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4 backdrop-blur-sm"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="recipe-to-shopping-title"
        className="card w-full sm:max-w-xl max-h-[92dvh] flex flex-col rounded-b-none sm:rounded-card !p-0 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3.5 sm:px-6 sm:py-4 border-b border-border flex items-start justify-between gap-3 bg-surface">
          <div className="min-w-0">
            <h2
              id="recipe-to-shopping-title"
              className="font-display text-base sm:text-lg font-bold text-main break-words"
            >
              🛒 Zutaten für „{meal.title}“
            </h2>
            <p className="text-xs text-muted mt-0.5">
              {hasPresets
                ? 'Hake ab, was noch gekauft werden muss, und passe Mengen bei Bedarf an.'
                : 'Kein Rezept-Preset hinterlegt – übernimm das Gericht oder füge eigene Zutaten hinzu.'}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="min-w-[36px] min-h-[36px] rounded-input flex items-center justify-center text-muted hover:text-main hover:bg-surface-alt transition-colors cursor-pointer shrink-0"
            aria-label="Modal schließen"
          >
            ✕
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto px-4 py-3 sm:px-6 sm:py-4 space-y-3">
            {rows.length > 1 && (
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted font-medium">
                  {selectedCount} von {rows.length} ausgewählt
                </span>
                <button
                  type="button"
                  onClick={handleToggleAll}
                  className="font-semibold text-brand-primary hover:underline cursor-pointer"
                >
                  {allSelected ? 'Alle abwählen' : 'Alle auswählen'}
                </button>
              </div>
            )}

            <div className="space-y-2">
              {rows.map((row, idx) => {
                const isLast = idx === rows.length - 1;
                const catMeta = SHOPPING_CATEGORY_META[row.category];

                return (
                  <div
                    key={row.id}
                    className={`rounded-input border p-2.5 transition-colors ${
                      row.selected
                        ? 'bg-surface border-brand-secondary/35'
                        : 'bg-surface-alt/60 border-border opacity-80'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <button
                        type="button"
                        onClick={() => toggleRow(row.id)}
                        className="min-w-[40px] min-h-[40px] shrink-0 flex items-center justify-center rounded-input hover:bg-surface-alt transition-colors cursor-pointer"
                        aria-pressed={row.selected}
                        aria-label={`${row.name || 'Zutat'} auswählen`}
                      >
                        <span
                          className={`w-5 h-5 rounded-md border-2 flex items-center justify-center text-xs font-bold transition-colors ${
                            row.selected
                              ? 'bg-brand-secondary border-brand-secondary text-white'
                              : 'bg-surface border-border text-transparent'
                          }`}
                        >
                          ✓
                        </span>
                      </button>

                      <div className="min-w-0 flex-1 space-y-2">
                        {row.isCustom ? (
                          <div className="flex items-center gap-2">
                            <input
                              ref={isLast ? lastRowInputRef : undefined}
                              type="text"
                              value={row.name}
                              onChange={(e) =>
                                updateRow(row.id, { name: e.target.value })
                              }
                              placeholder="Zutat / Artikelname *"
                              className="input-field !py-1.5 !px-2.5 text-sm min-h-[38px]"
                            />
                            {rows.length > 1 && (
                              <button
                                type="button"
                                onClick={() => removeCustomRow(row.id)}
                                className="min-w-[34px] min-h-[34px] rounded-input text-muted hover:text-danger hover:bg-danger/10 flex items-center justify-center cursor-pointer shrink-0"
                                aria-label="Zeile entfernen"
                                title="Zeile entfernen"
                              >
                                ×
                              </button>
                            )}
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <span className="text-sm font-semibold text-main break-words">
                              {row.name}
                            </span>
                            {row.existingStatus === 'in_inventory' && (
                              <UiBadge variant="success">
                                Schon im Inventar
                              </UiBadge>
                            )}
                            {row.existingStatus === 'on_list' && (
                              <UiBadge variant="warning">
                                Schon auf Liste
                              </UiBadge>
                            )}
                          </div>
                        )}

                        <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={row.quantity}
                            onChange={(e) =>
                              updateRow(row.id, { quantity: e.target.value })
                            }
                            placeholder="Menge (optional)"
                            aria-label={`Menge für ${row.name || 'Zutat'}`}
                            className="input-field !py-1.5 !px-2.5 text-xs min-h-[36px]"
                          />

                          {row.isCustom ? (
                            <select
                              value={row.category}
                              onChange={(e) =>
                                updateRow(row.id, {
                                  category: e.target.value as ShoppingCategory,
                                })
                              }
                              aria-label={`Kategorie für ${row.name || 'Zutat'}`}
                              className="select-field !py-1.5 !px-2.5 text-xs min-h-[36px]"
                            >
                              {SHOPPING_CATEGORY_ORDER.map((cat) => (
                                <option key={cat} value={cat}>
                                  {SHOPPING_CATEGORY_META[cat].emoji}{' '}
                                  {SHOPPING_CATEGORY_META[cat].label}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-input bg-surface-alt/70 border border-border/60 text-xs text-muted min-h-[36px]">
                              <span>{catMeta.emoji}</span>
                              <span className="truncate">{catMeta.label}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <UiButton
              type="button"
              variant="outline"
              size="sm"
              block
              onClick={handleAddCustomLine}
            >
              + Weitere Zutat
            </UiButton>
          </div>

          {/* Footer */}
          <div className="px-4 py-3 sm:px-6 sm:py-4 border-t border-border bg-surface-alt/40 flex flex-col-reverse sm:flex-row justify-end gap-2">
            <UiButton
              type="button"
              variant="ghost"
              disabled={submitting}
              onClick={onClose}
            >
              Abbrechen
            </UiButton>
            <UiButton
              type="submit"
              variant="secondary"
              loading={submitting}
              disabled={selectedCount === 0 || submitting}
            >
              🛒 {selectedCount} Artikel auf Einkaufsliste
            </UiButton>
          </div>
        </form>
      </div>
    </div>
  );
};
