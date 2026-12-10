import { getSupabaseClient } from '../../lib/supabaseClient';
import { DEFAULT_EXERCISES, DEFAULT_TEMPLATES } from '../data/defaultData';
import type { GymState } from '../types';

const STORAGE_KEY = 'family_app_gym_state_v1';

export function createInitialGymState(): GymState {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    exercises: [...DEFAULT_EXERCISES],
    templates: [...DEFAULT_TEMPLATES],
    sessions: [],
    activeWorkout: null,
    readiness: null,
    preferences: {
      defaultRestSeconds: 90,
      soundEnabled: true,
      showRpe: false,
    },
  };
}

export function loadLocalGymState(): GymState {
  if (typeof window === 'undefined') return createInitialGymState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialGymState();
    const parsed = JSON.parse(raw) as Partial<GymState>;
    const base = createInitialGymState();
    return {
      ...base,
      ...parsed,
      exercises:
        Array.isArray(parsed.exercises) && parsed.exercises.length > 0
          ? parsed.exercises
          : base.exercises,
      templates:
        Array.isArray(parsed.templates) && parsed.templates.length > 0
          ? parsed.templates
          : base.templates,
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      activeWorkout: parsed.activeWorkout ?? null,
      readiness: parsed.readiness ?? null,
      preferences: {
        ...base.preferences,
        ...(parsed.preferences ?? {}),
      },
    };
  } catch {
    return createInitialGymState();
  }
}

export function saveLocalGymState(state: GymState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export async function pullCloudGymState(userId: string): Promise<GymState | null> {
  const client = getSupabaseClient();
  if (!client) return null;

  const { data, error } = await client
    .from('gym_user_state')
    .select('state, updated_at')
    .eq('user_id', userId)
    .maybeSingle();

  if (error || !data?.state) return null;
  const remote = data.state as Partial<GymState>;
  const base = createInitialGymState();
  return {
    ...base,
    ...remote,
    updatedAt: remote.updatedAt ?? data.updated_at ?? base.updatedAt,
    exercises:
      Array.isArray(remote.exercises) && remote.exercises.length > 0
        ? remote.exercises
        : base.exercises,
    templates:
      Array.isArray(remote.templates) && remote.templates.length > 0
        ? remote.templates
        : base.templates,
    sessions: Array.isArray(remote.sessions) ? remote.sessions : [],
    activeWorkout: remote.activeWorkout ?? null,
    readiness: remote.readiness ?? null,
    preferences: {
      ...base.preferences,
      ...(remote.preferences ?? {}),
    },
  };
}

export async function pushCloudGymState(
  userId: string,
  state: GymState,
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: 'Kein Supabase-Client' };

  const { error } = await client.from('gym_user_state').upsert(
    {
      user_id: userId,
      state,
      updated_at: state.updatedAt,
    },
    { onConflict: 'user_id' },
  );

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}
