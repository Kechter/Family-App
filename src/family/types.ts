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
