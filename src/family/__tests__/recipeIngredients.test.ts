import { describe, expect, it } from 'vitest';
import { getRecipeIngredientsForMeal } from '../data/recipeIngredients';

const SEEDED_DISHES = [
  'Buzhenina',
  'Fleisch nach französischer Art (Mjaso po-franzuski)',
  'Gans oder Ente mit Äpfeln und Backpflaumen',
  'Schaschlik-Pfanne / Ofenspieße',
  'Rinder- oder Schmorbraten in Rotwein-Pflaumen-Sauce',
  'Gefüllte Rouladen / Schweinefilet im Speckmantel',
  'Hähnchen-Tabaka (Zyplenok tabaka)',
  'Gefüllte Hähnchenoberkeulen / Schenkel-Rouladen',
  'Olivje',
  'Hering im Pelzmantel (Seld pod schuboj)',
  'Vinegret',
];

describe('getRecipeIngredientsForMeal', () => {
  it('returns curated ingredient presets for all 11 seeded dishes (case-insensitive)', () => {
    for (const dish of SEEDED_DISHES) {
      const exact = getRecipeIngredientsForMeal(dish);
      const lower = getRecipeIngredientsForMeal(dish.toLowerCase());
      expect(exact.length).toBeGreaterThan(0);
      expect(lower).toEqual(exact);
    }
  });

  it('returns an empty array for unknown custom dishes', () => {
    expect(getRecipeIngredientsForMeal('Spaghetti Bolognese')).toEqual([]);
    expect(getRecipeIngredientsForMeal('')).toEqual([]);
  });
});
