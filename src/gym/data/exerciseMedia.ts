export interface ExerciseMedia {
  thumbUrl: string;
  gifUrl: string;
}

const CDN_BASE =
  'https://cdn.jsdelivr.net/gh/JahelCuadrado/ExerciseGymGifsDB@main';

function toMedia(id: string): ExerciseMedia {
  return {
    thumbUrl: `${CDN_BASE}/${id}.thumb.webp`,
    gifUrl: `${CDN_BASE}/${id}.gif`,
  };
}

/**
 * Strictly verified exact exercise matches from JahelCuadrado/ExerciseGymGifsDB.
 * Exercises without an accurate animation are intentionally omitted (returns null)
 * so we never display a wrong or misleading movement.
 */
const EXERCISE_GIF_IDS: Record<string, string> = {
  barbell_squat: 'glutes/barbell-full-squat',
  barbell_rdl: 'glutes/barbell-romanian-deadlift',
  db_rdl: 'glutes/dumbbell-romanian-deadlift',
  bench_press: 'pectorals/barbell-bench-press',
  seated_row: 'upper-back/cable-low-seated-row',
  lat_pulldown: 'lats/cable-lat-pulldown-full-range-of-motion',
  shoulder_press: 'delts/dumbbell-seated-shoulder-press',
  db_row: 'upper-back/dumbbell-one-arm-bent-over-row',
  bicep_curl: 'biceps/dumbbell-alternate-biceps-curl',
  calf_raise: 'calves/dumbbell-single-leg-calf-raise',
  soleus_seated_calf_raise: 'calves/dumbbell-seated-calf-raise',
  db_snatch: 'glutes/dumbbell-one-arm-snatch',
  db_push_press: 'delts/dumbbell-push-press',
  db_deficit_pushup: 'pectorals/deep-push-up',
  bulgarian_split_squat: 'quads/dumbbell-single-leg-split-squat',
  cossack_squat: 'glutes/weighted-cossack-squats-male',
  cuban_press: 'delts/dumbbell-cuban-press',
  seated_shoulder_external_rotation:
    'delts/dumbbell-upright-shoulder-external-rotation',
  pallof_press: 'abs/band-horizontal-pallof-press',
  ankle_dorsiflexion: 'calves/calf-stretch-with-hands-against-wall',
  couch_stretch: 'quads/intermediate-hip-flexor-and-quad-stretch',
  worlds_greatest_stretch: 'hamstrings/world-greatest-stretch',
  bw_pushup: 'pectorals/push-up',
  bw_squat_jump: 'glutes/jump-squat',
  bw_split_squat: 'quads/split-squats',
  bw_plank_pushup: 'abs/push-up-to-side-plank',
};

export function getExerciseMedia(exerciseId: string): ExerciseMedia | null {
  const id = EXERCISE_GIF_IDS[exerciseId];
  return id ? toMedia(id) : null;
}

const STRETCH_KEYWORD_GIFS: Array<{ keywords: string[]; id: string }> = [
  {
    keywords: ["world's greatest", 'worlds greatest'],
    id: 'hamstrings/world-greatest-stretch',
  },
  {
    keywords: ['wade', 'calf', 'achilles', 'sprunggelenk', 'ankle'],
    id: 'calves/calf-stretch-with-hands-against-wall',
  },
  {
    keywords: ['hamstring', 'beinbeuger', 'rückseite', 'vorbeuge'],
    id: 'hamstrings/hamstring-stretch',
  },
  {
    keywords: ['couch', 'hüftbeuger', 'hip flexor', 'quad', 'oberschenkel'],
    id: 'quads/intermediate-hip-flexor-and-quad-stretch',
  },
  {
    keywords: ['piriformis', 'gesäß', 'glute', 'taube', 'pigeon'],
    id: 'glutes/seated-piriformis-stretch',
  },
  {
    keywords: ['frosch', 'frog', 'adduktor', 'leiste', 'groin'],
    id: 'glutes/rocking-frog-stretch',
  },
  {
    keywords: ['hintere schulter', 'rear delt', 'deltoid'],
    id: 'delts/rear-deltoid-stretch',
  },
  {
    keywords: ['brust', 'chest', 'pektoral', 'schulter', 'shoulder'],
    id: 'pectorals/chest-and-front-of-shoulder-stretch',
  },
  {
    keywords: ['lat', 'latissimus', 'child', 'kind', 'stellung des kindes'],
    id: 'lats/kneeling-lat-stretch',
  },
  {
    keywords: ['nacken', 'neck', 'hals'],
    id: 'levator-scapulae/neck-side-stretch',
  },
  {
    keywords: ['trizeps', 'tricep'],
    id: 'triceps/overhead-triceps-stretch',
  },
  {
    keywords: ['oberer rücken', 'upper back', 'bws', 'brustwirbel'],
    id: 'upper-back/upper-back-stretch',
  },
  {
    keywords: ['iron cross', 'scorpion'],
    id: 'glutes/iron-cross-stretch',
  },
  {
    keywords: ['kobra', 'cobra', 'sphinx'],
    id: 'spine/sphinx',
  },
  {
    keywords: ['handgelenk', 'wrist', 'unterarm', 'forearm'],
    id: 'forearms/side-wrist-pull-stretch',
  },
  {
    keywords: ['unterer rücken', 'lower back', 'lws', 'wirbelsäule', 'spine'],
    id: 'spine/spine-stretch',
  },
];

export function getStretchMedia(
  name: string,
  focusArea = ''
): ExerciseMedia | null {
  const haystack = `${name} ${focusArea}`.toLowerCase();
  for (const rule of STRETCH_KEYWORD_GIFS) {
    if (rule.keywords.some((kw) => haystack.includes(kw))) {
      return toMedia(rule.id);
    }
  }
  return null;
}

export function getExerciseYoutubeSearchUrl(exerciseName: string): string {
  // sp=EgIYAQ%3D%3D filters YouTube directly to short videos (< 4 min)
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${exerciseName} technik kurz`)}&sp=EgIYAQ%253D%253D`;
}
