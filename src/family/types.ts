export interface Profile {
  id: string;
  email: string;
  username: string;
  role: 'admin' | 'member';
  birthday?: string | null;
  avatar_color?: string;
  wishlist?: string;
  updated_at?: string;
  website?: string;
  avatar_url?: string;
}

export interface WichtelColor {
  name: string;
  hex: string;
}

export interface WichtelExclusion {
  userAId: string;
  userBId: string;
}

export interface WichtelRound {
  id: string;
  title: string;
  year: number;
  budget: string;
  event_date: string;
  status: 'open' | 'drawn' | 'archived';
  colors: WichtelColor[];
  exclusions: WichtelExclusion[];
  created_at?: string;
}

export interface WichtelParticipant {
  id: string;
  round_id: string;
  user_id: string;
  wishlist_note: string;
  assigned_partner_id?: string | null;
  assigned_color_name?: string | null;
  assigned_color_hex?: string | null;
  revealed: boolean;
  profile?: Profile;
}

export interface WichtelAssignmentView {
  participantId: string;
  roundId: string;
  roundTitle: string;
  budget: string;
  eventDate: string;
  giverId: string;
  partnerId: string;
  partnerName: string;
  partnerWishlist: string;
  partnerNote: string;
  colorName: string;
  colorHex: string;
  revealed: boolean;
}

export type RsvpStatus = 'yes' | 'maybe' | 'no';
export type EventCategory = 'christmas' | 'birthday' | 'gathering' | 'vacation' | 'other';

export interface FamilyEvent {
  id: string;
  title: string;
  description: string;
  event_date: string;
  event_time: string;
  location: string;
  category: EventCategory;
  created_by?: string | null;
  attendees: Record<string, RsvpStatus>;
  created_at?: string;
}

export const WICHTEL_COLORS: WichtelColor[] = [
  { name: 'Rot', hex: '#dc2626' },
  { name: 'Blau', hex: '#2563eb' },
  { name: 'Grün', hex: '#16a34a' },
  { name: 'Gelb', hex: '#eab308' },
  { name: 'Orange', hex: '#ea580c' },
  { name: 'Lila', hex: '#9333ea' },
  { name: 'Rosa', hex: '#ec4899' },
  { name: 'Türkis', hex: '#0d9488' },
  { name: 'Braun', hex: '#92400e' },
  { name: 'Schwarz', hex: '#18181b' },
  { name: 'Weiß', hex: '#f8fafc' },
  { name: 'Grau', hex: '#64748b' },
];

// -----------------------------------------------------------------------------
// Shared Family Planning ("Essen & Einkauf")
// -----------------------------------------------------------------------------
export type MealCourse =
  | 'main'
  | 'salad'
  | 'starter'
  | 'side'
  | 'dessert'
  | 'drinks'
  | 'other';

export type MealStatus = 'idea' | 'planned' | 'ready';

export interface FamilyMealItem {
  id: string;
  title: string;
  course: MealCourse;
  day_label: string;
  notes: string;
  assigned_to: string | null;
  status: MealStatus;
  votes: string[];
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export const MEAL_COURSE_ORDER: MealCourse[] = [
  'main',
  'salad',
  'starter',
  'side',
  'dessert',
  'drinks',
  'other',
];

export const MEAL_COURSE_META: Record<
  MealCourse,
  { label: string; emoji: string }
> = {
  main: { label: 'Fleisch & Hauptgerichte', emoji: '🍖' },
  salad: { label: 'Salate', emoji: '🥗' },
  starter: { label: 'Vorspeisen', emoji: '🥣' },
  side: { label: 'Beilagen', emoji: '🥔' },
  dessert: { label: 'Dessert & Gebäck', emoji: '🍰' },
  drinks: { label: 'Getränke', emoji: '🥂' },
  other: { label: 'Sonstiges', emoji: '✨' },
};

export const MEAL_STATUS_META: Record<
  MealStatus,
  { label: string; emoji: string; variant: 'neutral' | 'warning' | 'success' }
> = {
  idea: { label: 'Idee', emoji: '💡', variant: 'neutral' },
  planned: { label: 'Geplant', emoji: '📝', variant: 'warning' },
  ready: { label: 'Fertig', emoji: '✅', variant: 'success' },
};

export const PLANNING_DAY_PRESETS = [
  'Heiligabend (24.12.)',
  '1. Weihnachtstag (25.12.)',
  '2. Weihnachtstag (26.12.)',
  'Allgemein',
] as const;

export type ShoppingCategory =
  | 'produce'
  | 'meat_fish'
  | 'dairy'
  | 'bakery'
  | 'drinks'
  | 'pantry'
  | 'decor'
  | 'other';

export interface FamilyShoppingItem {
  id: string;
  name: string;
  quantity: string;
  category: ShoppingCategory;
  notes: string;
  assigned_to: string | null;
  checked: boolean;
  checked_by: string | null;
  checked_at: string | null;
  created_by: string | null;
  created_at: string;
}

export const SHOPPING_CATEGORY_ORDER: ShoppingCategory[] = [
  'produce',
  'meat_fish',
  'dairy',
  'bakery',
  'drinks',
  'pantry',
  'decor',
  'other',
];

export const SHOPPING_CATEGORY_META: Record<
  ShoppingCategory,
  { label: string; emoji: string }
> = {
  produce: { label: 'Obst & Gemüse', emoji: '🥦' },
  meat_fish: { label: 'Fleisch & Fisch', emoji: '🥩' },
  dairy: { label: 'Käse & Milch', emoji: '🧀' },
  bakery: { label: 'Backwaren', emoji: '🥖' },
  drinks: { label: 'Getränke', emoji: '🍷' },
  pantry: { label: 'Vorrat & Gewürze', emoji: '🧂' },
  decor: { label: 'Deko & Haushalt', emoji: '🕯️' },
  other: { label: 'Sonstiges', emoji: '📦' },
};

export interface FamilyOrgaTask {
  id: string;
  title: string;
  notes: string;
  day_label: string;
  assigned_to: string | null;
  done: boolean;
  created_by: string | null;
  created_at: string;
}
