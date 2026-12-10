export type ThemeId = 'atelier' | 'chalet';

export interface ThemeOption {
  id: ThemeId;
  label: string;
  shortLabel: string;
  description: string;
  previewPrimary: string;
  previewSecondary: string;
  previewCanvas: string;
}

export const DESIGN_THEMES: ThemeOption[] = [
  {
    id: 'atelier',
    label: 'Weihnachten',
    shortLabel: 'Weihnachten',
    description: 'Warmes Elfenbein, Cranberry-Rot & Tannengrün',
    previewPrimary: '#9E2A2B',
    previewSecondary: '#1B4332',
    previewCanvas: '#FAF6EE',
  },
  {
    id: 'chalet',
    label: 'Alpen-Chalet',
    shortLabel: 'Chalet',
    description: 'Gemütliche Berghütte mit warmem Holz & tiefem Tannengrün',
    previewPrimary: '#B45309',
    previewSecondary: '#14532D',
    previewCanvas: '#F2EFE9',
  },
];

export function getSeasonalTheme(now: Date = new Date()): ThemeId {
  const month = now.getMonth(); // 0=Jan .. 11=Dec
  const day = now.getDate();
  if (month === 10 || month === 11 || (month === 0 && day <= 10)) {
    return 'atelier';
  }
  return 'chalet';
}

export function applyFamilyTheme(themeId?: ThemeId): ThemeId {
  const valid: ThemeId =
    themeId && DESIGN_THEMES.some((t) => t.id === themeId)
      ? themeId
      : getSeasonalTheme();

  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', valid);
    const option = DESIGN_THEMES.find((t) => t.id === valid);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme && option) {
      metaTheme.setAttribute('content', option.previewPrimary);
    }
  }
  return valid;
}
