import ezAutomobileRaw from '../data/ez_automobile.md?raw';
import type { LocalStoreState, UserSettings } from '../types/models';
import { buildDocumentFromMarkdown } from './remnoteParser';

export const LOCAL_STORAGE_KEY = 'flashnotes_state_v2';

export const DEFAULT_SETTINGS: UserSettings = {
  requestRetention: 0.9,
  maximumInterval: 365,
  enableFuzz: true,
  theme: 'light',
};

export function createSeedState(): LocalStoreState {
  const seeded = buildDocumentFromMarkdown(ezAutomobileRaw, {
    title: 'Echtzeitsysteme im Automobil',
    icon: '🚗',
    color: '#9E2A2B',
    examDate: '2027-01-07',
    sortOrder: 0,
  });

  return {
    version: 1,
    documents: [seeded.document],
    nodes: seeded.nodes,
    cards: seeded.cards,
    reviewLogs: [],
    settings: { ...DEFAULT_SETTINGS },
    activeDocumentId: seeded.document.id,
    deletedIds: { documents: [], nodes: [], cards: [] },
  };
}

export function loadLocalState(): LocalStoreState {
  if (typeof window === 'undefined') {
    return createSeedState();
  }
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) {
      const seed = createSeedState();
      saveLocalState(seed);
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<LocalStoreState>;
    if (!parsed || !Array.isArray(parsed.documents)) {
      const seed = createSeedState();
      saveLocalState(seed);
      return seed;
    }
    return {
      version: 1,
      documents: parsed.documents,
      nodes: Array.isArray(parsed.nodes) ? parsed.nodes : [],
      cards: Array.isArray(parsed.cards) ? parsed.cards : [],
      reviewLogs: Array.isArray(parsed.reviewLogs) ? parsed.reviewLogs : [],
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings ?? {}),
      },
      activeDocumentId:
        parsed.activeDocumentId ?? parsed.documents[0]?.id ?? null,
      deletedIds: parsed.deletedIds ?? {
        documents: [],
        nodes: [],
        cards: [],
      },
    };
  } catch {
    return createSeedState();
  }
}

export function saveLocalState(state: LocalStoreState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}
