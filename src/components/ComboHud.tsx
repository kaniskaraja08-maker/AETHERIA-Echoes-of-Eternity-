import React from 'react';
import { ELEMENT_COLORS } from '../data/characters';
import { getComboMultiplier } from '../game/combo';
import type { ElementType } from '../types/game';

interface ComboHudProps {
  comboCount: number;
  timeLeft: number;
  hitNonce: number;
  element: ElementType;
}

function getComboTierLabel(comboCount: number): string {
  if (comboCount >= 20) return 'Overdrive';
  if (comboCount >= 10) return 'Resonance';
  if (comboCount >= 5) return 'Surge';
  return 'Chain';
}

export const ComboHud: React.FC<ComboHudProps> = ({
  comboCount,
  timeLeft,
  hitNonce,
  element,
}) => {
  if (comboCount <= 0) return null;

  const elemColor = ELEMENT_COLORS[element];
  const multiplier = getComboMultiplier(comboCount);
  const bonusPct = Math.round((multiplier - 1) * 100);
  const tierLabel = getComboTierLabel(comboCount);
  const clampedTime = Math.max(0, Math.min(3, timeLeft));

  return (
    <div
      className="pointer-events-none fixed top-4 right-4 z-20 w-52 select-none rounded-xl bg-[#0b101b]/90 backdrop-blur-sm border px-4 py-3 shadow-xl"
      style={{ borderColor: `${elemColor.glow}66` }}
    >
      <div className="flex items-center justify-between text-[10px] font-semibold tracking-[0.18em] uppercase mb-1">
        <span style={{ color: elemColor.hex }}>{tierLabel}</span>
        <span className="font-mono-num text-slate-300">{clampedTime.toFixed(1)}s</span>
      </div>

      <div className="flex items-baseline justify-between gap-2">
        <div key={`hits-${hitNonce}`} className="flex items-baseline gap-1.5 animate-combo-pop">
          <span className="font-mono-num text-3xl font-bold leading-none text-slate-50">
            {comboCount}
          </span>
          <span className="font-display text-xs font-semibold tracking-wider text-slate-300">
            {comboCount === 1 ? 'HIT' : 'HITS'}
          </span>
        </div>

        <div className="text-right">
          <div className="font-mono-num text-base font-bold leading-none text-amber-300">
            {multiplier.toFixed(2)}×
          </div>
          <div className="text-[10px] font-mono-num text-slate-400 mt-0.5">
            +{bonusPct}% DMG
          </div>
        </div>
      </div>

      <div className="mt-2.5 h-1.5 w-full rounded-full bg-slate-800/90 overflow-hidden">
        <div
          key={`bar-${hitNonce}`}
          className="h-full w-full origin-left animate-combo-drain"
          style={{
            background: `linear-gradient(90deg, ${elemColor.glow}, #F59E0B)`,
          }}
        />
      </div>
    </div>
  );
};
