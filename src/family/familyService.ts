import {
  createEphemeralSupabaseClient,
  getSupabaseClient,
  isSupabaseConfigured,
} from '../lib/supabaseClient';
import {
  WICHTEL_COLORS,
  type EventCategory,
  type FamilyEvent,
  type Profile,
  type RsvpStatus,
  type WichtelAssignmentView,
  type WichtelColor,
  type WichtelExclusion,
  type WichtelParticipant,
  type WichtelRound,
} from './types';

const DEMO_STORAGE_KEY = 'family_app_demo_v1';

interface DemoStorageState {
  profiles: Profile[];
  passwords: Record<string, string>;
  currentUserId: string | null;
  rounds: WichtelRound[];
  participants: WichtelParticipant[];
  events: FamilyEvent[];
}

export interface WichtelAssignmentResult {
  giverUserId: string;
  partnerUserId: string;
  color: WichtelColor;
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Pure Wichtel derangement solver with symmetric exclusions and shuffled colors.
 */
export function computeWichtelAssignments(
  participantUserIds: string[],
  exclusions: WichtelExclusion[],
  colors: WichtelColor[] = WICHTEL_COLORS,
): WichtelAssignmentResult[] {
  if (participantUserIds.length < 2) {
    throw new Error('Mindestens 2 Teilnehmer werden für eine Auslosung benötigt.');
  }

  const isExcluded = (giverId: string, receiverId: string): boolean => {
    if (giverId === receiverId) return true;
    return exclusions.some(
      (ex) =>
        (ex.userAId === giverId && ex.userBId === receiverId) ||
        (ex.userAId === receiverId && ex.userBId === giverId),
    );
  };

  let pairedReceivers: string[] | null = null;

  // Attempt 1: up to 500 Fisher-Yates shuffles
  for (let attempt = 0; attempt < 500; attempt += 1) {
    const candidate = shuffleArray(participantUserIds);
    const valid = participantUserIds.every(
      (giver, idx) => !isExcluded(giver, candidate[idx]),
    );
    if (valid) {
      pairedReceivers = candidate;
      break;
    }
  }

  // Attempt 2: randomized backtracking fallback
  if (!pairedReceivers) {
    const used = new Set<string>();
    const assigned: string[] = new Array(participantUserIds.length);

    const solve = (index: number): boolean => {
      if (index === participantUserIds.length) return true;
      const giver = participantUserIds[index];
      const candidates = shuffleArray(
        participantUserIds.filter(
          (recv) => !used.has(recv) && !isExcluded(giver, recv),
        ),
      );
      for (const recv of candidates) {
        used.add(recv);
        assigned[index] = recv;
        if (solve(index + 1)) return true;
        used.delete(recv);
      }
      return false;
    };

    if (solve(0)) {
      pairedReceivers = assigned;
    }
  }

  if (!pairedReceivers) {
    throw new Error(
      'Keine gültige Auslosung möglich. Bitte prüfe die Ausschlussregeln!',
    );
  }

  const colorPool = colors.length > 0 ? colors : WICHTEL_COLORS;
  const shuffledColors = shuffleArray(colorPool);

  return participantUserIds.map((giverUserId, idx) => ({
    giverUserId,
    partnerUserId: pairedReceivers![idx],
    color: shuffledColors[idx % shuffledColors.length],
  }));
}

class FamilyService {
  readonly isDemoMode: boolean;

  constructor() {
    this.isDemoMode = !isSupabaseConfigured();
    if (this.isDemoMode) {
      this.ensureDemoSeed();
    }
  }

  private get client() {
    return getSupabaseClient();
  }

  // ---------------------------------------------------------------------------
  // Demo Storage Helpers
  // ---------------------------------------------------------------------------
  private getDemoState(): DemoStorageState {
    const raw =
      typeof localStorage !== 'undefined'
        ? localStorage.getItem(DEMO_STORAGE_KEY)
        : null;
    if (raw) {
      try {
        return JSON.parse(raw) as DemoStorageState;
      } catch {
        // reseed below
      }
    }
    return this.ensureDemoSeed();
  }

  private saveDemoState(state: DemoStorageState): void {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
    }
  }

  private ensureDemoSeed(): DemoStorageState {
    const defaultProfiles: Profile[] = [
      {
        id: 'demo-user-1',
        email: 'jonathan@familie.de',
        username: 'Jonathan',
        role: 'admin',
        birthday: '1995-04-12',
        avatar_color: '#dc2626',
        wishlist: 'Bücher über Astrophysik, Espressobohnen, Wollsocken',
        updated_at: new Date().toISOString(),
      },
      {
        id: 'demo-user-2',
        email: 'mama@familie.de',
        username: 'Mama',
        role: 'member',
        birthday: '1968-08-20',
        avatar_color: '#db2777',
        wishlist: 'Wollschal in Beerentönen, Gartensamen, Duftkerze Vanille',
        updated_at: new Date().toISOString(),
      },
      {
        id: 'demo-user-3',
        email: 'papa@familie.de',
        username: 'Papa',
        role: 'member',
        birthday: '1965-11-28',
        avatar_color: '#15803d',
        wishlist: 'Gute Grillzange, Wandersocken, Kreuzworträtsel-Buch',
        updated_at: new Date().toISOString(),
      },
      {
        id: 'demo-user-4',
        email: 'anna@familie.de',
        username: 'Anna',
        role: 'member',
        birthday: '1998-02-14',
        avatar_color: '#7c3aed',
        wishlist: 'Gutschein für Kunstbedarf, Teetassen, Skizzenbuch',
        updated_at: new Date().toISOString(),
      },
      {
        id: 'demo-user-5',
        email: 'lukas@familie.de',
        username: 'Lukas',
        role: 'member',
        birthday: '2001-09-05',
        avatar_color: '#2563eb',
        wishlist: 'Gesellschaftsspiel "Cascadia", Kopfhörer-Hülle, Kletterkreide',
        updated_at: new Date().toISOString(),
      },
    ];

    const defaultPasswords: Record<string, string> = {
      'demo-user-1': 'familie2026',
      'demo-user-2': 'familie2026',
      'demo-user-3': 'familie2026',
      'demo-user-4': 'familie2026',
      'demo-user-5': 'familie2026',
    };

    const defaultRound: WichtelRound = {
      id: 'demo-round-2026',
      title: 'Weihnachten 2026',
      year: 2026,
      budget: '',
      event_date: '2026-12-24',
      status: 'open',
      colors: [...WICHTEL_COLORS],
      exclusions: [{ userAId: 'demo-user-2', userBId: 'demo-user-3' }],
      created_at: new Date().toISOString(),
    };

    const defaultParticipants: WichtelParticipant[] = [
      {
        id: 'part-1',
        round_id: 'demo-round-2026',
        user_id: 'demo-user-1',
        wishlist_note: 'Etwas Schönes für den Schreibtisch oder gemütliche Leseabende',
        assigned_partner_id: null,
        assigned_color_name: null,
        assigned_color_hex: null,
        revealed: false,
      },
      {
        id: 'part-2',
        round_id: 'demo-round-2026',
        user_id: 'demo-user-2',
        wishlist_note: 'Liebend gern Selbstgemachtes oder etwas für den Garten',
        assigned_partner_id: null,
        assigned_color_name: null,
        assigned_color_hex: null,
        revealed: false,
      },
      {
        id: 'part-3',
        round_id: 'demo-round-2026',
        user_id: 'demo-user-3',
        wishlist_note: 'Scharfe Chilisaucen oder Zubehör zum Heimwerken',
        assigned_partner_id: null,
        assigned_color_name: null,
        assigned_color_hex: null,
        revealed: false,
      },
      {
        id: 'part-4',
        round_id: 'demo-round-2026',
        user_id: 'demo-user-4',
        wishlist_note: 'Kuschelsocken, feiner Kräutertee oder Kerzen',
        assigned_partner_id: null,
        assigned_color_name: null,
        assigned_color_hex: null,
        revealed: false,
      },
      {
        id: 'part-5',
        round_id: 'demo-round-2026',
        user_id: 'demo-user-5',
        wishlist_note: 'Snacks aus aller Welt oder ein kniffliges Kartenspiel',
        assigned_partner_id: null,
        assigned_color_name: null,
        assigned_color_hex: null,
        revealed: false,
      },
    ];

    const defaultEvents: FamilyEvent[] = [
      {
        id: 'demo-event-1',
        title: 'Heiligabend bei Oma & Opa',
        description: 'Gemeinsames Festessen und Bescherung',
        event_date: '2026-12-24',
        event_time: '17:00',
        location: 'Bei Oma & Opa',
        category: 'christmas',
        created_by: 'demo-user-1',
        attendees: {
          'demo-user-1': 'yes',
          'demo-user-2': 'yes',
          'demo-user-3': 'yes',
          'demo-user-4': 'yes',
          'demo-user-5': 'yes',
        },
        created_at: new Date().toISOString(),
      },
      {
        id: 'demo-event-2',
        title: 'Großes Familien-Wichteln',
        description: 'Auspacken der Wichtel-Geschenke nach Farbcode!',
        event_date: '2026-12-24',
        event_time: '20:00',
        location: 'Wohnzimmer',
        category: 'christmas',
        created_by: 'demo-user-1',
        attendees: {
          'demo-user-1': 'yes',
          'demo-user-2': 'yes',
          'demo-user-3': 'yes',
          'demo-user-4': 'yes',
          'demo-user-5': 'yes',
        },
        created_at: new Date().toISOString(),
      },
      {
        id: 'demo-event-3',
        title: 'Papas Geburtstag',
        description: 'Kaffeetrinken & Kuchen im Esszimmer',
        event_date: '2026-11-28',
        event_time: '15:00',
        location: 'Zu Hause',
        category: 'birthday',
        created_by: 'demo-user-2',
        attendees: {
          'demo-user-1': 'yes',
          'demo-user-2': 'yes',
          'demo-user-3': 'yes',
          'demo-user-4': 'maybe',
          'demo-user-5': 'yes',
        },
        created_at: new Date().toISOString(),
      },
      {
        id: 'demo-event-4',
        title: 'Winterspaziergang & Glühwein',
        description: 'Schöner Rundweg im Wald mit Thermoskanne und Lebkuchen',
        event_date: '2026-12-06',
        event_time: '14:30',
        location: 'Stadtwald Parkplatz',
        category: 'gathering',
        created_by: 'demo-user-3',
        attendees: {
          'demo-user-1': 'yes',
          'demo-user-2': 'yes',
          'demo-user-3': 'yes',
        },
        created_at: new Date().toISOString(),
      },
    ];

    const state: DemoStorageState = {
      profiles: defaultProfiles,
      passwords: defaultPasswords,
      currentUserId: 'demo-user-1',
      rounds: [defaultRound],
      participants: defaultParticipants,
      events: defaultEvents,
    };

    this.saveDemoState(state);
    return state;
  }

  // ---------------------------------------------------------------------------
  // Auth & Profiles
  // ---------------------------------------------------------------------------
  async initSession(): Promise<Profile | null> {
    if (this.isDemoMode) {
      const state = this.getDemoState();
      return state.currentUserId
        ? state.profiles.find((p) => p.id === state.currentUserId) ?? null
        : null;
    }

    try {
      const { data, error } = await this.client!.auth.getSession();
      if (error || !data.session?.user) {
        return null;
      }
      return await this.getCurrentProfile();
    } catch {
      return null;
    }
  }

  async signIn(
    email: string,
    password: string,
  ): Promise<{ user: Profile | null; error: string | null }> {
    const cleanEmail = email.trim();
    if (this.isDemoMode) {
      const state = this.getDemoState();
      const profile = state.profiles.find(
        (p) => p.email.toLowerCase() === cleanEmail.toLowerCase(),
      );
      if (!profile) {
        return {
          user: null,
          error: 'Kein Benutzer mit dieser E-Mail-Adresse gefunden.',
        };
      }
      const userPw = state.passwords[profile.id] || 'familie2026';
      if (password !== userPw && password !== 'familie2026') {
        return {
          user: null,
          error: 'Ungültiges Passwort. (Demo-Passwort: familie2026)',
        };
      }
      state.currentUserId = profile.id;
      this.saveDemoState(state);
      return { user: profile, error: null };
    }

    const res = await this.client!.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });
    if (res.error) {
      return { user: null, error: res.error.message };
    }
    const profile = await this.getCurrentProfile();
    return { user: profile, error: null };
  }

  async demoSignIn(profileId: string): Promise<Profile | null> {
    if (!this.isDemoMode) {
      throw new Error('demoSignIn ist nur im Demo-Modus verfügbar.');
    }
    const state = this.getDemoState();
    const profile = state.profiles.find((p) => p.id === profileId) ?? null;
    if (profile) {
      state.currentUserId = profile.id;
      this.saveDemoState(state);
    }
    return profile;
  }

  async signUp(
    email: string,
    password: string,
    username?: string,
  ): Promise<{ user: Profile | null; hasSession: boolean; error: string | null }> {
    const cleanEmail = email.trim();
    const displayName =
      username?.trim() || cleanEmail.split('@')[0] || 'Familienmitglied';

    if (this.isDemoMode) {
      const state = this.getDemoState();
      const exists = state.profiles.some(
        (p) => p.email.toLowerCase() === cleanEmail.toLowerCase(),
      );
      if (exists) {
        return {
          user: null,
          hasSession: false,
          error: 'Ein Benutzer mit dieser E-Mail existiert bereits.',
        };
      }
      const newProfile: Profile = {
        id: 'demo-user-' + Date.now(),
        email: cleanEmail,
        username: displayName,
        role: state.profiles.length === 0 ? 'admin' : 'member',
        birthday: null,
        avatar_color: '#9E2A2B',
        wishlist: '',
        updated_at: new Date().toISOString(),
      };
      state.profiles.push(newProfile);
      state.passwords[newProfile.id] = password;
      state.currentUserId = newProfile.id;

      const openRound = state.rounds.find((r) => r.status === 'open');
      if (openRound) {
        const existsPart = state.participants.some(
          (p) => p.round_id === openRound.id && p.user_id === newProfile.id,
        );
        if (!existsPart) {
          state.participants.push({
            id: 'part-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
            round_id: openRound.id,
            user_id: newProfile.id,
            wishlist_note: '',
            assigned_partner_id: null,
            assigned_color_name: null,
            assigned_color_hex: null,
            revealed: false,
          });
        }
      }

      this.saveDemoState(state);
      return { user: newProfile, hasSession: true, error: null };
    }

    const res = await this.client!.auth.signUp({
      email: cleanEmail,
      password,
      options: { data: { username: displayName } },
    });
    if (res.error) {
      return { user: null, hasSession: false, error: res.error.message };
    }
    if (res.data.session) {
      const profile = await this.getCurrentProfile();
      return { user: profile, hasSession: true, error: null };
    }
    return { user: null, hasSession: false, error: null };
  }

  async signOut(): Promise<void> {
    if (this.isDemoMode) {
      const state = this.getDemoState();
      state.currentUserId = null;
      this.saveDemoState(state);
      return;
    }
    await this.client!.auth.signOut();
  }

  async changePassword(newPassword: string): Promise<{ error: string | null }> {
    if (this.isDemoMode) {
      const state = this.getDemoState();
      if (!state.currentUserId) return { error: 'Nicht angemeldet.' };
      state.passwords[state.currentUserId] = newPassword;
      this.saveDemoState(state);
      return { error: null };
    }
    const { error } = await this.client!.auth.updateUser({ password: newPassword });
    return { error: error?.message ?? null };
  }

  async getCurrentProfile(): Promise<Profile | null> {
    if (this.isDemoMode) {
      const state = this.getDemoState();
      return state.currentUserId
        ? state.profiles.find((p) => p.id === state.currentUserId) ?? null
        : null;
    }

    const {
      data: { user },
    } = await this.client!.auth.getUser();
    if (!user) return null;

    const { data, error } = await this.client!
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (error || !data) {
      return {
        id: user.id,
        email: user.email || '',
        username:
          (user.user_metadata?.username as string) ||
          (user.email ? user.email.split('@')[0] : 'Benutzer'),
        role: (user.user_metadata?.role as 'admin' | 'member') || 'member',
        birthday: null,
        avatar_color: '#dc2626',
        wishlist: '',
        updated_at: new Date().toISOString(),
      };
    }

    return data as Profile;
  }

  async getAllProfiles(): Promise<Profile[]> {
    if (this.isDemoMode) {
      const state = this.getDemoState();
      return [...state.profiles].sort((a, b) =>
        a.username.localeCompare(b.username),
      );
    }
    const { data, error } = await this.client!
      .from('profiles')
      .select('*')
      .order('username', { ascending: true });
    if (error) return [];
    return (data ?? []) as Profile[];
  }

  async updateProfile(
    profile: Partial<Profile> & { id: string },
  ): Promise<{ data?: Profile; error: string | null }> {
    if (this.isDemoMode) {
      const state = this.getDemoState();
      const idx = state.profiles.findIndex((p) => p.id === profile.id);
      if (idx === -1) return { error: 'Profil nicht gefunden.' };
      const updated: Profile = {
        ...state.profiles[idx],
        ...profile,
        updated_at: new Date().toISOString(),
      };
      state.profiles[idx] = updated;
      this.saveDemoState(state);
      return { data: updated, error: null };
    }

    const payload = {
      ...profile,
      updated_at: new Date().toISOString(),
    };
    const { data, error } = await this.client!
      .from('profiles')
      .update(payload)
      .eq('id', profile.id)
      .select()
      .single();

    return {
      data: (data as Profile | null) ?? undefined,
      error: error?.message ?? null,
    };
  }

  async createFamilyMemberInvite(
    name: string,
    email: string,
    tempPassword: string,
    role: 'admin' | 'member' = 'member',
  ): Promise<{ error: string | null; inviteText: string }> {
    const appUrl =
      typeof window !== 'undefined' && window.location
        ? `${window.location.origin}${window.location.pathname}`
        : 'https://kechter.github.io/Family-App/';
    const cleanEmail = email.trim();
    const cleanName = name.trim();

    const inviteText =
      `Hallo ${cleanName}! 🎄✨\n` +
      `Du bist herzlich zu unserer Familien-App eingeladen!\n\n` +
      `Hier kannst du dich einloggen:\n` +
      `🔗 ${appUrl}\n\n` +
      `Deine Zugangsdaten:\n` +
      `✉️ E-Mail: ${cleanEmail}\n` +
      `🔑 Start-Passwort: ${tempPassword}\n\n` +
      `Bitte ändere dein Passwort nach dem ersten Login unter "Profil & Familie".\n` +
      `Viel Spaß beim Wichteln und Planen unserer Familientreffen! 🎁`;

    if (this.isDemoMode) {
      const state = this.getDemoState();
      const exists = state.profiles.some(
        (p) => p.email.toLowerCase() === cleanEmail.toLowerCase(),
      );
      if (exists) {
        return {
          error: 'Ein Benutzer mit dieser E-Mail existiert bereits.',
          inviteText: '',
        };
      }
      const newProfile: Profile = {
        id: 'demo-user-' + Date.now(),
        email: cleanEmail,
        username: cleanName,
        role,
        birthday: null,
        avatar_color: '#b91c1c',
        wishlist: '',
        updated_at: new Date().toISOString(),
      };
      state.profiles.push(newProfile);
      state.passwords[newProfile.id] = tempPassword;
      this.saveDemoState(state);
      return { error: null, inviteText };
    }

    try {
      const adminClient = createEphemeralSupabaseClient();
      const { data, error } = await adminClient.auth.signUp({
        email: cleanEmail,
        password: tempPassword,
        options: { data: { username: cleanName } },
      });
      if (error) return { error: error.message, inviteText: '' };
      if (role === 'admin' && data?.user?.id) {
        await this.adminSetUserRole(data.user.id, 'admin');
      }
      return { error: null, inviteText };
    } catch (err) {
      return {
        error: err instanceof Error ? err.message : 'Einladung fehlgeschlagen.',
        inviteText: '',
      };
    }
  }

  async adminResetUserPassword(
    targetUserId: string,
    newPassword: string,
    memberName: string,
    memberEmail: string,
  ): Promise<{ error: string | null; messageText: string }> {
    const appUrl =
      typeof window !== 'undefined' && window.location
        ? `${window.location.origin}${window.location.pathname}`
        : 'https://kechter.github.io/Family-App/';
    const cleanName = memberName.trim();
    const cleanEmail = memberEmail.trim();

    const messageText =
      `Hallo ${cleanName}! 🔑\n` +
      `Dein Passwort für die Familien-App wurde zurückgesetzt.\n\n` +
      `Hier kannst du dich einloggen:\n` +
      `🔗 ${appUrl}\n\n` +
      `Deine Zugangsdaten:\n` +
      `✉️ E-Mail: ${cleanEmail}\n` +
      `🔑 Neues Passwort: ${newPassword}\n\n` +
      `Du kannst das Passwort jederzeit unter "Profil & Familie" ändern.`;

    if (this.isDemoMode) {
      const state = this.getDemoState();
      state.passwords[targetUserId] = newPassword;
      this.saveDemoState(state);
      return { error: null, messageText };
    }

    try {
      const { data: sessionData } = await this.client!.auth.getSession();
      if (!sessionData.session) {
        return { error: 'Keine aktive Sitzung.', messageText: '' };
      }
      const { data, error } = await this.client!.functions.invoke(
        'admin-user-actions',
        {
          body: {
            action: 'reset-password',
            targetUserId,
            newPassword,
          },
        },
      );
      if (error) return { error: error.message, messageText: '' };
      if (data?.error) return { error: String(data.error), messageText: '' };
      return { error: null, messageText };
    } catch (err) {
      return {
        error:
          err instanceof Error
            ? err.message
            : 'Passwort-Reset fehlgeschlagen.',
        messageText: '',
      };
    }
  }

  async adminSetUserRole(
    targetUserId: string,
    role: 'admin' | 'member',
  ): Promise<{ error: string | null }> {
    if (this.isDemoMode) {
      const state = this.getDemoState();
      const idx = state.profiles.findIndex((p) => p.id === targetUserId);
      if (idx !== -1) {
        state.profiles[idx] = { ...state.profiles[idx], role };
        this.saveDemoState(state);
      }
      return { error: null };
    }

    try {
      const { data, error } = await this.client!.functions.invoke(
        'admin-user-actions',
        {
          body: {
            action: 'toggle-role',
            targetUserId,
            role,
          },
        },
      );
      if (error) return { error: error.message };
      if (data?.error) return { error: String(data.error) };
      return { error: null };
    } catch (err) {
      return {
        error:
          err instanceof Error ? err.message : 'Rollenänderung fehlgeschlagen.',
      };
    }
  }

  async adminDeleteUser(targetUserId: string): Promise<{ error: string | null }> {
    if (this.isDemoMode) {
      const state = this.getDemoState();
      state.profiles = state.profiles.filter((p) => p.id !== targetUserId);
      state.participants = state.participants.filter(
        (p) => p.user_id !== targetUserId,
      );
      this.saveDemoState(state);
      return { error: null };
    }

    try {
      const { data, error } = await this.client!.functions.invoke(
        'admin-user-actions',
        {
          body: {
            action: 'delete-user',
            targetUserId,
          },
        },
      );
      if (error) return { error: error.message };
      if (data?.error) return { error: String(data.error) };
      return { error: null };
    } catch (err) {
      return {
        error: err instanceof Error ? err.message : 'Löschen fehlgeschlagen.',
      };
    }
  }

  // ---------------------------------------------------------------------------
  // Wichteln
  // ---------------------------------------------------------------------------
  async getActiveWichtelRound(): Promise<{
    round: WichtelRound | null;
    participants: WichtelParticipant[];
  }> {
    if (this.isDemoMode) {
      const state = this.getDemoState();
      const sorted = [...state.rounds].sort((a, b) => b.year - a.year);
      const round = sorted[0] ?? null;
      if (!round) return { round: null, participants: [] };
      const participants = state.participants
        .filter((p) => p.round_id === round.id)
        .map((p) => ({
          ...p,
          profile: state.profiles.find((pr) => pr.id === p.user_id),
        }));
      return { round, participants };
    }

    const { data: rounds, error } = await this.client!
      .from('wichtel_rounds')
      .select('*')
      .order('year', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(1);

    if (error || !rounds || rounds.length === 0) {
      return { round: null, participants: [] };
    }

    const round = rounds[0] as WichtelRound;
    const { data: partRows } = await this.client!
      .from('wichtel_participants')
      .select('*, profile:profiles!wichtel_participants_user_id_fkey(*)')
      .eq('round_id', round.id);

    return {
      round,
      participants: (partRows ?? []) as WichtelParticipant[],
    };
  }

  async createOrUpdateWichtelRound(
    payload: Partial<WichtelRound> & { title: string; year: number },
  ): Promise<WichtelRound> {
    if (this.isDemoMode) {
      const state = this.getDemoState();
      if (payload.id) {
        const idx = state.rounds.findIndex((r) => r.id === payload.id);
        if (idx !== -1) {
          state.rounds[idx] = { ...state.rounds[idx], ...payload };
          this.saveDemoState(state);
          return state.rounds[idx];
        }
      }
      const created: WichtelRound = {
        id: 'demo-round-' + Date.now(),
        title: payload.title,
        year: payload.year,
        budget: payload.budget ?? '',
        event_date: payload.event_date ?? `${payload.year}-12-24`,
        status: payload.status ?? 'open',
        colors: payload.colors ?? [...WICHTEL_COLORS],
        exclusions: payload.exclusions ?? [],
        created_at: new Date().toISOString(),
      };
      state.rounds.push(created);
      this.saveDemoState(state);
      return created;
    }

    if (payload.id) {
      const { id, created_at: _c, ...rest } = payload;
      const { data, error } = await this.client!
        .from('wichtel_rounds')
        .update(rest)
        .eq('id', id)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data as WichtelRound;
    }

    const insertRow = {
      title: payload.title,
      year: payload.year,
      budget: payload.budget ?? '',
      event_date: payload.event_date ?? `${payload.year}-12-24`,
      status: payload.status ?? 'open',
      colors: payload.colors ?? WICHTEL_COLORS,
      exclusions: payload.exclusions ?? [],
    };
    const { data, error } = await this.client!
      .from('wichtel_rounds')
      .insert(insertRow)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data as WichtelRound;
  }

  async setRoundParticipants(roundId: string, userIds: string[]): Promise<void> {
    const uniqueIds = Array.from(new Set(userIds));

    if (this.isDemoMode) {
      const state = this.getDemoState();
      const existing = state.participants.filter((p) => p.round_id === roundId);
      const keep = existing.filter((p) => uniqueIds.includes(p.user_id));
      const existingUserIds = new Set(keep.map((p) => p.user_id));
      const toAdd: WichtelParticipant[] = uniqueIds
        .filter((uid) => !existingUserIds.has(uid))
        .map((uid) => ({
          id: 'part-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
          round_id: roundId,
          user_id: uid,
          wishlist_note: '',
          assigned_partner_id: null,
          assigned_color_name: null,
          assigned_color_hex: null,
          revealed: false,
        }));

      state.participants = [
        ...state.participants.filter((p) => p.round_id !== roundId),
        ...keep,
        ...toAdd,
      ];
      this.saveDemoState(state);
      return;
    }

    const { data: existingRows, error: fetchErr } = await this.client!
      .from('wichtel_participants')
      .select('id, user_id')
      .eq('round_id', roundId);
    if (fetchErr) throw new Error(fetchErr.message);

    const rows = (existingRows ?? []) as Array<{ id: string; user_id: string }>;
    const toDeleteIds = rows
      .filter((r) => !uniqueIds.includes(r.user_id))
      .map((r) => r.id);

    if (toDeleteIds.length > 0) {
      const { error: delErr } = await this.client!
        .from('wichtel_participants')
        .delete()
        .in('id', toDeleteIds);
      if (delErr) throw new Error(delErr.message);
    }

    const existingUserSet = new Set(rows.map((r) => r.user_id));
    const toInsert = uniqueIds
      .filter((uid) => !existingUserSet.has(uid))
      .map((uid) => ({
        round_id: roundId,
        user_id: uid,
        wishlist_note: '',
        revealed: false,
      }));

    if (toInsert.length > 0) {
      const { error: insErr } = await this.client!
        .from('wichtel_participants')
        .insert(toInsert);
      if (insErr) throw new Error(insErr.message);
    }
  }

  async drawWichtelRound(roundId: string): Promise<void> {
    if (this.isDemoMode) {
      const state = this.getDemoState();
      const round = state.rounds.find((r) => r.id === roundId);
      if (!round) throw new Error('Wichtelrunde nicht gefunden.');
      const parts = state.participants.filter((p) => p.round_id === roundId);
      const assignments = computeWichtelAssignments(
        parts.map((p) => p.user_id),
        round.exclusions ?? [],
        round.colors ?? WICHTEL_COLORS,
      );
      const byGiver = new Map(assignments.map((a) => [a.giverUserId, a]));

      state.participants = state.participants.map((p) => {
        if (p.round_id !== roundId) return p;
        const a = byGiver.get(p.user_id);
        if (!a) return p;
        return {
          ...p,
          assigned_partner_id: a.partnerUserId,
          assigned_color_name: a.color.name,
          assigned_color_hex: a.color.hex,
          revealed: false,
        };
      });
      state.rounds = state.rounds.map((r) =>
        r.id === roundId ? { ...r, status: 'drawn' } : r,
      );
      this.saveDemoState(state);
      return;
    }

    const { data: roundRow, error: roundErr } = await this.client!
      .from('wichtel_rounds')
      .select('*')
      .eq('id', roundId)
      .single();
    if (roundErr || !roundRow) throw new Error('Wichtelrunde nicht gefunden.');
    const round = roundRow as WichtelRound;

    const { data: partRows, error: partErr } = await this.client!
      .from('wichtel_participants')
      .select('*')
      .eq('round_id', roundId);
    if (partErr) throw new Error(partErr.message);
    const parts = (partRows ?? []) as WichtelParticipant[];

    const assignments = computeWichtelAssignments(
      parts.map((p) => p.user_id),
      round.exclusions ?? [],
      round.colors ?? WICHTEL_COLORS,
    );
    const byGiver = new Map(assignments.map((a) => [a.giverUserId, a]));

    for (const part of parts) {
      const a = byGiver.get(part.user_id);
      if (!a) continue;
      const { error: updErr } = await this.client!
        .from('wichtel_participants')
        .update({
          assigned_partner_id: a.partnerUserId,
          assigned_color_name: a.color.name,
          assigned_color_hex: a.color.hex,
          revealed: false,
        })
        .eq('id', part.id);
      if (updErr) throw new Error(updErr.message);
    }

    const { error: statusErr } = await this.client!
      .from('wichtel_rounds')
      .update({ status: 'drawn' })
      .eq('id', roundId);
    if (statusErr) throw new Error(statusErr.message);
  }

  async resetWichtelRound(roundId: string): Promise<void> {
    if (this.isDemoMode) {
      const state = this.getDemoState();
      state.participants = state.participants.map((p) =>
        p.round_id === roundId
          ? {
              ...p,
              assigned_partner_id: null,
              assigned_color_name: null,
              assigned_color_hex: null,
              revealed: false,
            }
          : p,
      );
      state.rounds = state.rounds.map((r) =>
        r.id === roundId ? { ...r, status: 'open' } : r,
      );
      this.saveDemoState(state);
      return;
    }

    const { error: partErr } = await this.client!
      .from('wichtel_participants')
      .update({
        assigned_partner_id: null,
        assigned_color_name: null,
        assigned_color_hex: null,
        revealed: false,
      })
      .eq('round_id', roundId);
    if (partErr) throw new Error(partErr.message);

    const { error: roundErr } = await this.client!
      .from('wichtel_rounds')
      .update({ status: 'open' })
      .eq('id', roundId);
    if (roundErr) throw new Error(roundErr.message);
  }

  async getMyWichtelAssignment(
    roundId: string,
    currentUserId: string,
  ): Promise<WichtelAssignmentView | null> {
    if (this.isDemoMode) {
      const state = this.getDemoState();
      const round = state.rounds.find((r) => r.id === roundId);
      if (!round || round.status !== 'drawn') return null;
      const mine = state.participants.find(
        (p) => p.round_id === roundId && p.user_id === currentUserId,
      );
      if (!mine || !mine.assigned_partner_id) return null;
      const partnerPart = state.participants.find(
        (p) =>
          p.round_id === roundId && p.user_id === mine.assigned_partner_id,
      );
      const partnerProfile = state.profiles.find(
        (pr) => pr.id === mine.assigned_partner_id,
      );
      return {
        participantId: mine.id,
        roundId: round.id,
        roundTitle: round.title,
        budget: round.budget,
        eventDate: round.event_date,
        giverId: currentUserId,
        partnerId: mine.assigned_partner_id,
        partnerName: partnerProfile?.username || 'Unbekannt',
        partnerWishlist: partnerProfile?.wishlist || '',
        partnerNote: partnerPart?.wishlist_note || '',
        colorName: mine.assigned_color_name || 'Rot',
        colorHex: mine.assigned_color_hex || '#dc2626',
        revealed: mine.revealed,
      };
    }

    const { round, participants } = await this.getActiveWichtelRound();
    if (!round || round.id !== roundId || round.status !== 'drawn') {
      return null;
    }
    const mine = participants.find((p) => p.user_id === currentUserId);
    if (!mine || !mine.assigned_partner_id) return null;

    const partnerPart = participants.find(
      (p) => p.user_id === mine.assigned_partner_id,
    );
    let partnerProfile = partnerPart?.profile;
    if (!partnerProfile) {
      const profiles = await this.getAllProfiles();
      partnerProfile = profiles.find((p) => p.id === mine.assigned_partner_id);
    }

    return {
      participantId: mine.id,
      roundId: round.id,
      roundTitle: round.title,
      budget: round.budget,
      eventDate: round.event_date,
      giverId: currentUserId,
      partnerId: mine.assigned_partner_id,
      partnerName: partnerProfile?.username || 'Unbekannt',
      partnerWishlist: partnerProfile?.wishlist || '',
      partnerNote: partnerPart?.wishlist_note || '',
      colorName: mine.assigned_color_name || 'Rot',
      colorHex: mine.assigned_color_hex || '#dc2626',
      revealed: mine.revealed,
    };
  }

  async markWichtelRevealed(participantId: string): Promise<void> {
    if (this.isDemoMode) {
      const state = this.getDemoState();
      state.participants = state.participants.map((p) =>
        p.id === participantId ? { ...p, revealed: true } : p,
      );
      this.saveDemoState(state);
      return;
    }

    const { error } = await this.client!
      .from('wichtel_participants')
      .update({ revealed: true })
      .eq('id', participantId);
    if (error) throw new Error(error.message);
  }

  // ---------------------------------------------------------------------------
  // Calendar
  // ---------------------------------------------------------------------------
  async getEvents(): Promise<FamilyEvent[]> {
    if (this.isDemoMode) {
      const state = this.getDemoState();
      return [...state.events].sort((a, b) =>
        a.event_date.localeCompare(b.event_date),
      );
    }
    const { data, error } = await this.client!
      .from('family_events')
      .select('*')
      .order('event_date', { ascending: true });
    if (error) return [];
    return (data ?? []) as FamilyEvent[];
  }

  async createEvent(
    event: {
      title: string;
      description: string;
      event_date: string;
      event_time: string;
      location: string;
      category: EventCategory;
    },
    currentUserId?: string | null,
  ): Promise<FamilyEvent> {
    const initialAttendees: Record<string, RsvpStatus> = currentUserId
      ? { [currentUserId]: 'yes' }
      : {};

    if (this.isDemoMode) {
      const state = this.getDemoState();
      const created: FamilyEvent = {
        id: 'demo-event-' + Date.now(),
        ...event,
        created_by: currentUserId ?? null,
        attendees: initialAttendees,
        created_at: new Date().toISOString(),
      };
      state.events.push(created);
      this.saveDemoState(state);
      return created;
    }

    const { data, error } = await this.client!
      .from('family_events')
      .insert({
        ...event,
        created_by: currentUserId ?? null,
        attendees: initialAttendees,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data as FamilyEvent;
  }

  async deleteEvent(eventId: string): Promise<void> {
    if (this.isDemoMode) {
      const state = this.getDemoState();
      state.events = state.events.filter((e) => e.id !== eventId);
      this.saveDemoState(state);
      return;
    }
    const { error } = await this.client!
      .from('family_events')
      .delete()
      .eq('id', eventId);
    if (error) throw new Error(error.message);
  }

  async toggleRsvp(
    eventId: string,
    userId: string,
    status: RsvpStatus,
  ): Promise<FamilyEvent> {
    if (this.isDemoMode) {
      const state = this.getDemoState();
      const idx = state.events.findIndex((e) => e.id === eventId);
      if (idx === -1) throw new Error('Termin nicht gefunden.');
      const updated: FamilyEvent = {
        ...state.events[idx],
        attendees: {
          ...state.events[idx].attendees,
          [userId]: status,
        },
      };
      state.events[idx] = updated;
      this.saveDemoState(state);
      return updated;
    }

    const { data: currentRow, error: fetchErr } = await this.client!
      .from('family_events')
      .select('attendees')
      .eq('id', eventId)
      .single();
    if (fetchErr || !currentRow) throw new Error('Termin nicht gefunden.');

    const merged = {
      ...((currentRow as { attendees: Record<string, RsvpStatus> }).attendees ??
        {}),
      [userId]: status,
    };

    const { data, error } = await this.client!
      .from('family_events')
      .update({ attendees: merged })
      .eq('id', eventId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data as FamilyEvent;
  }
}

export const familyService = new FamilyService();
