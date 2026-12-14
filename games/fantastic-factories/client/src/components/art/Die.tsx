// A die face in a player's color (white for extra dice); a placed die is dimmed.
import { useTranslation } from 'react-i18next';
import type { DieColor } from '../../lib/dieColor';

const DARK_PIPS: readonly DieColor[] = ['yellow', 'white'];

const [LOW, MID, HIGH] = [15, 28, 41];
const PIPS: Record<number, readonly (readonly [number, number])[]> = {
  1: [[MID, MID]],
  2: [
    [LOW, LOW],
    [HIGH, HIGH],
  ],
  3: [
    [LOW, LOW],
    [MID, MID],
    [HIGH, HIGH],
  ],
  4: [
    [LOW, LOW],
    [HIGH, LOW],
    [LOW, HIGH],
    [HIGH, HIGH],
  ],
  5: [
    [LOW, LOW],
    [HIGH, LOW],
    [MID, MID],
    [LOW, HIGH],
    [HIGH, HIGH],
  ],
  6: [
    [LOW, LOW],
    [LOW, MID],
    [LOW, HIGH],
    [HIGH, LOW],
    [HIGH, MID],
    [HIGH, HIGH],
  ],
};

export function Die({
  value,
  color,
  placed = false,
  size = 56,
}: {
  value: number;
  color: DieColor;
  /** Already placed: drawn dimmed. */
  placed?: boolean;
  /** Width and height, in px or any CSS length. */
  size?: number | string;
}) {
  const { t } = useTranslation('fantastic-factories');
  return (
    <svg
      viewBox="0 0 56 56"
      width={size}
      height={size}
      className={`block flex-none ${placed ? 'opacity-40' : ''}`}
      role="img"
      aria-label={t('art.die', { color: t(`art.dieColors.${color}`), value })}
    >
      <rect
        x="2"
        y="2"
        width="52"
        height="52"
        rx="11"
        fill={`var(--color-ff-die-${color})`}
        stroke={`var(--color-ff-die-${color}-edge)`}
        strokeWidth="3"
      />
      {PIPS[value]?.map(([x, y]) => (
        <circle
          key={`${x}-${y}`}
          cx={x}
          cy={y}
          r="5.4"
          fill={DARK_PIPS.includes(color) ? 'var(--color-ff-ink)' : '#fff'}
        />
      ))}
    </svg>
  );
}
