import type { ShoppingCategory } from '../types';

export type RecipeIngredientPreset = {
  name: string;
  quantity: string;
  category: ShoppingCategory;
};

interface RecipePresetEntry {
  matchers: string[];
  ingredients: RecipeIngredientPreset[];
}

const RECIPE_PRESETS: RecipePresetEntry[] = [
  {
    matchers: ['buzhenina'],
    ingredients: [
      {
        name: 'Schweinenacken / Schweinelende',
        quantity: '1,5–2 kg',
        category: 'meat_fish',
      },
      { name: 'Knoblauch', quantity: '1 Knolle', category: 'produce' },
      { name: 'Karotten', quantity: '2 Stück', category: 'produce' },
      {
        name: 'Lorbeerblätter & Pfefferkörner',
        quantity: '1 Packung',
        category: 'pantry',
      },
      { name: 'Senf', quantity: '1 Glas', category: 'pantry' },
      {
        name: 'Alufolie / Bratschlauch',
        quantity: '1 Rolle',
        category: 'decor',
      },
    ],
  },
  {
    matchers: ['fleisch nach französischer art', 'mjaso po-franzuski'],
    ingredients: [
      {
        name: 'Schweinenacken / Kotelett',
        quantity: '1,5 kg',
        category: 'meat_fish',
      },
      { name: 'Kartoffeln', quantity: '1,5 kg', category: 'produce' },
      { name: 'Zwiebeln', quantity: '4 Stück', category: 'produce' },
      { name: 'Tomaten', quantity: '4 Stück', category: 'produce' },
      { name: 'Champignons', quantity: '400 g', category: 'produce' },
      { name: 'Geriebener Käse', quantity: '300 g', category: 'dairy' },
      { name: 'Mayonnaise', quantity: '1 Glas', category: 'pantry' },
    ],
  },
  {
    matchers: ['gans oder ente', 'äpfeln und backpflaumen'],
    ingredients: [
      { name: 'Gans oder Ente', quantity: '1 Stück', category: 'meat_fish' },
      { name: 'Säuerliche Äpfel', quantity: '4–5 Stück', category: 'produce' },
      { name: 'Entkernte Backpflaumen', quantity: '250 g', category: 'pantry' },
      { name: 'Orangen', quantity: '2 Stück', category: 'produce' },
      {
        name: 'Honig & Beifuß / Majoran',
        quantity: 'nach Bedarf',
        category: 'pantry',
      },
      { name: 'Rotkohl / Klöße', quantity: 'Beilage', category: 'pantry' },
    ],
  },
  {
    matchers: ['schaschlik', 'ofenspieße'],
    ingredients: [
      {
        name: 'Schweinenacken oder Hähnchen',
        quantity: '1,5 kg',
        category: 'meat_fish',
      },
      { name: 'Zwiebeln', quantity: '4 Stück', category: 'produce' },
      { name: 'Paprika bunt', quantity: '3 Stück', category: 'produce' },
      {
        name: 'Essig / Mineralwasser / Gewürze',
        quantity: 'für Marinade',
        category: 'pantry',
      },
      {
        name: 'Holz- oder Metallspieße',
        quantity: '1 Packung',
        category: 'decor',
      },
    ],
  },
  {
    matchers: [
      'rinder- oder schmorbraten',
      'schmorbraten in rotwein-pflaumen-sauce',
      'rotwein-pflaumen-sauce',
    ],
    ingredients: [
      { name: 'Rinderbraten', quantity: '1,5–2 kg', category: 'meat_fish' },
      { name: 'Trockener Rotwein', quantity: '1 Flasche', category: 'drinks' },
      { name: 'Backpflaumen', quantity: '200 g', category: 'pantry' },
      {
        name: 'Suppengrün / Karotten & Sellerie',
        quantity: '1 Bund',
        category: 'produce',
      },
      { name: 'Zwiebeln & Knoblauch', quantity: '3 Stück', category: 'produce' },
      {
        name: 'Rinderfond & Tomatenmark',
        quantity: '1 Glas + 1 Tube',
        category: 'pantry',
      },
    ],
  },
  {
    matchers: ['gefüllte rouladen', 'schweinefilet im speckmantel'],
    ingredients: [
      {
        name: 'Rinderrouladen oder Schweinefilet',
        quantity: '1,2–1,5 kg',
        category: 'meat_fish',
      },
      {
        name: 'Frühstücksspeck / Bacon',
        quantity: '2 Packungen',
        category: 'meat_fish',
      },
      { name: 'Senf', quantity: '1 Glas', category: 'pantry' },
      { name: 'Gewürzgurken', quantity: '1 Glas', category: 'pantry' },
      { name: 'Zwiebeln', quantity: '3 Stück', category: 'produce' },
      { name: 'Sahne & Bratensoße', quantity: '200 ml', category: 'dairy' },
    ],
  },
  {
    matchers: ['hähnchen-tabaka', 'zyplenok tabaka'],
    ingredients: [
      {
        name: 'Kleines Hähnchen / Stubenküken',
        quantity: '1–2 Stück',
        category: 'meat_fish',
      },
      { name: 'Knoblauch', quantity: '1 Knolle', category: 'produce' },
      { name: 'Butter', quantity: '100 g', category: 'dairy' },
      {
        name: 'Adschika / Paprika & Koriander',
        quantity: 'Gewürze',
        category: 'pantry',
      },
      {
        name: 'Frische Kräuter',
        quantity: 'Dill/Petersilie',
        category: 'produce',
      },
    ],
  },
  {
    matchers: ['gefüllte hähnchenoberkeulen', 'schenkel-rouladen'],
    ingredients: [
      {
        name: 'Hähnchenoberkeulen ohne Knochen',
        quantity: '1,2 kg',
        category: 'meat_fish',
      },
      { name: 'Champignons', quantity: '300 g', category: 'produce' },
      { name: 'Käse', quantity: '200 g', category: 'dairy' },
      { name: 'Zwiebeln & Knoblauch', quantity: '2 Stück', category: 'produce' },
      { name: 'Sahne / Frischkäse', quantity: '1 Becher', category: 'dairy' },
      {
        name: 'Zahnstocher / Küchengarn',
        quantity: '1 Packung',
        category: 'decor',
      },
    ],
  },
  {
    matchers: ['olivje'],
    ingredients: [
      {
        name: 'Kartoffeln festkochend',
        quantity: '1 kg',
        category: 'produce',
      },
      { name: 'Karotten', quantity: '4 Stück', category: 'produce' },
      { name: 'Eier', quantity: '6 Stück', category: 'dairy' },
      { name: 'Gewürzgurken', quantity: '1 Glas', category: 'pantry' },
      { name: 'Erbsen aus der Dose', quantity: '1 Dose', category: 'pantry' },
      {
        name: 'Fleischwurst / Hähnchenbrust',
        quantity: '400 g',
        category: 'meat_fish',
      },
      { name: 'Mayonnaise', quantity: '1 Glas', category: 'pantry' },
      { name: 'Frischer Dill', quantity: '1 Bund', category: 'produce' },
    ],
  },
  {
    matchers: ['hering im pelzmantel', 'seld pod schuboj'],
    ingredients: [
      { name: 'Matjes / Heringfilet', quantity: '400 g', category: 'meat_fish' },
      { name: 'Rote Bete', quantity: '500 g', category: 'produce' },
      { name: 'Kartoffeln', quantity: '500 g', category: 'produce' },
      { name: 'Karotten', quantity: '3 Stück', category: 'produce' },
      { name: 'Eier', quantity: '4 Stück', category: 'dairy' },
      { name: 'Zwiebel', quantity: '1 Stück', category: 'produce' },
      { name: 'Mayonnaise', quantity: '1 Glas', category: 'pantry' },
    ],
  },
  {
    matchers: ['vinegret'],
    ingredients: [
      { name: 'Rote Bete', quantity: '500 g', category: 'produce' },
      { name: 'Kartoffeln', quantity: '500 g', category: 'produce' },
      { name: 'Karotten', quantity: '3 Stück', category: 'produce' },
      { name: 'Sauerkraut', quantity: '300 g', category: 'pantry' },
      { name: 'Gewürzgurken', quantity: '1 Glas', category: 'pantry' },
      {
        name: 'Erbsen oder rote Bohnen',
        quantity: '1 Dose',
        category: 'pantry',
      },
      { name: 'Zwiebel', quantity: '1 Stück', category: 'produce' },
      {
        name: 'Sonnenblumenöl',
        quantity: 'nach Bedarf',
        category: 'pantry',
      },
    ],
  },
];

export function getRecipeIngredientsForMeal(
  mealTitle: string,
): RecipeIngredientPreset[] {
  const normalized = mealTitle.trim().toLowerCase();
  if (!normalized) return [];

  const found = RECIPE_PRESETS.find((entry) =>
    entry.matchers.some((m) => normalized.includes(m)),
  );

  return found ? found.ingredients.map((item) => ({ ...item })) : [];
}
