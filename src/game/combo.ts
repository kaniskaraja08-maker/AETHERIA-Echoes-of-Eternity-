export const COMBO_TIMEOUT_SEC = 3.0;
export const COMBO_TIMEOUT_MS = COMBO_TIMEOUT_SEC * 1000;
export const COMBO_MAX_BONUS_HITS = 30;
export const COMBO_STEP_BONUS = 0.05;

export function getComboMultiplier(comboCount: number): number {
  if (comboCount <= 0) return 1;
  const cappedHits = Math.min(COMBO_MAX_BONUS_HITS, comboCount);
  return Number((1 + cappedHits * COMBO_STEP_BONUS).toFixed(2));
}
