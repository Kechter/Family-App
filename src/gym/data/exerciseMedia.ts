const CDN_BASE =
  'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises';

const EXERCISE_IMAGE_PATHS: Record<string, [string, string]> = {
  barbell_squat: ['Barbell_Full_Squat/0.jpg', 'Barbell_Full_Squat/1.jpg'],
  barbell_rdl: ['Romanian_Deadlift/0.jpg', 'Romanian_Deadlift/1.jpg'],
  db_rdl: ['Romanian_Deadlift_from_Deficit/0.jpg', 'Romanian_Deadlift_from_Deficit/1.jpg'],
  bench_press: ['Barbell_Bench_Press_-_Medium_Grip/0.jpg', 'Barbell_Bench_Press_-_Medium_Grip/1.jpg'],
  floorpress: ['Dumbbell_Floor_Press/0.jpg', 'Dumbbell_Floor_Press/1.jpg'],
  seated_row: ['Seated_Cable_Rows/0.jpg', 'Seated_Cable_Rows/1.jpg'],
  lat_pulldown: ['Wide-Grip_Lat_Pulldown/0.jpg', 'Wide-Grip_Lat_Pulldown/1.jpg'],
  shoulder_press: ['Dumbbell_Shoulder_Press/0.jpg', 'Dumbbell_Shoulder_Press/1.jpg'],
  half_kneeling_db_press: ['Dumbbell_Shoulder_Press/0.jpg', 'Dumbbell_Shoulder_Press/1.jpg'],
  db_row: ['One-Arm_Dumbbell_Row/0.jpg', 'One-Arm_Dumbbell_Row/1.jpg'],
  bicep_curl: ['Dumbbell_Bicep_Curl/0.jpg', 'Dumbbell_Bicep_Curl/1.jpg'],
  calf_raise: ['Calf_Raise_On_A_Dumbbell/0.jpg', 'Calf_Raise_On_A_Dumbbell/1.jpg'],
  soleus_seated_calf_raise: ['Barbell_Seated_Calf_Raise/0.jpg', 'Barbell_Seated_Calf_Raise/1.jpg'],
  db_snatch: ['Hang_Snatch/0.jpg', 'Hang_Snatch/1.jpg'],
  db_push_press: ['Double_Kettlebell_Push_Press/0.jpg', 'Double_Kettlebell_Push_Press/1.jpg'],
  db_high_pull: ['Kettlebell_Sumo_High_Pull/0.jpg', 'Kettlebell_Sumo_High_Pull/1.jpg'],
  db_deficit_pushup: ['Pushups/0.jpg', 'Pushups/1.jpg'],
  bulgarian_split_squat: ['Barbell_Side_Split_Squat/0.jpg', 'Barbell_Side_Split_Squat/1.jpg'],
  cossack_squat: ['Barbell_Side_Split_Squat/0.jpg', 'Barbell_Side_Split_Squat/1.jpg'],
  poliquin_step_up: ['Step-up_with_Knee_Raise/0.jpg', 'Step-up_with_Knee_Raise/1.jpg'],
  cuban_press: ['Cuban_Press/0.jpg', 'Cuban_Press/1.jpg'],
  seated_shoulder_external_rotation: ['External_Rotation/0.jpg', 'External_Rotation/1.jpg'],
  pallof_press: ['Pallof_Press/0.jpg', 'Pallof_Press/1.jpg'],
  depth_jump: ['Depth_Jump_Leap/0.jpg', 'Depth_Jump_Leap/1.jpg'],
  pogo_hops: ['Box_Jump_Multiple_Response/0.jpg', 'Box_Jump_Multiple_Response/1.jpg'],
  approach_jump: ['Bench_Jump/0.jpg', 'Bench_Jump/1.jpg'],
  tibialis_raise: ['Anterior_Tibialis-SMR/0.jpg', 'Anterior_Tibialis-SMR/1.jpg'],
  ytw_scapular_raise: ['Superman/0.jpg', 'Superman/1.jpg'],
  ankle_dorsiflexion: ['Calf_Stretch_Elbows_Against_Wall/0.jpg', 'Calf_Stretch_Elbows_Against_Wall/1.jpg'],
  couch_stretch: ['Kneeling_Hip_Flexor/0.jpg', 'Kneeling_Hip_Flexor/1.jpg'],
  '90_90_hip_stretch': ['All_Fours_Quad_Stretch/0.jpg', 'All_Fours_Quad_Stretch/1.jpg'],
  sleeper_shoulder_stretch: ['Chest_And_Front_Of_Shoulder_Stretch/0.jpg', 'Chest_And_Front_Of_Shoulder_Stretch/1.jpg'],
  t_spine_rotation: ['Behind_Head_Chest_Stretch/0.jpg', 'Behind_Head_Chest_Stretch/1.jpg'],
  worlds_greatest_stretch: ['Kneeling_Hip_Flexor/0.jpg', 'Kneeling_Hip_Flexor/1.jpg'],
};

export function getExerciseDemoImages(exerciseId: string): [string, string] | null {
  const pair = EXERCISE_IMAGE_PATHS[exerciseId];
  if (!pair) return null;
  return [`${CDN_BASE}/${pair[0]}`, `${CDN_BASE}/${pair[1]}`];
}

export function getExerciseYoutubeSearchUrl(exerciseName: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${exerciseName} ausführung technik`)}`;
}
