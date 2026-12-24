// An Info token in front of a wire: a rectangle, gray with the number for a blue wire, yellow
// with no number for a yellow wire. A token just placed (`fresh`) pops in.
import type { InfoValue } from '@bomb-busters/rules';
import { useTranslation } from 'react-i18next';
import { INFO_RATIO } from '../lib/tiles';

const WORD_LABEL = {
  even: 'tiles.infoEven',
  odd: 'tiles.infoOdd',
  x1: 'tiles.infoX1',
  x2: 'tiles.infoX2',
  x3: 'tiles.infoX3',
} as const;
const WORD_MARK = {
  even: 'tiles.markEven',
  odd: 'tiles.markOdd',
  x1: 'tiles.markX1',
  x2: 'tiles.markX2',
  x3: 'tiles.markX3',
} as const;

/** `width` is the width of the tile it sits before; the token is a little narrower. */
export function InfoToken({
  value,
  width,
  fresh = false,
}: {
  value: InfoValue;
  width: number;
  /** Placed by the change just shown: pops in (outlined for a moment with reduced motion). */
  fresh?: boolean;
}) {
  const { t } = useTranslation('bomb-busters');
  const w = Math.round(width * INFO_RATIO.width);
  const h = Math.round(w * INFO_RATIO.height);
  const yellow = value === 'yellow';
  // Mission 21's even / odd and mission 24's x1 / x2 / x3 are words, drawn smaller.
  const word = typeof value === 'string' && !yellow;
  return (
    <div
      role="img"
      aria-label={
        yellow
          ? t('tiles.infoYellow')
          : typeof value === 'string'
            ? t(WORD_LABEL[value])
            : t('tiles.infoNumber', { value })
      }
      className={`flex items-center justify-center rounded-[3px] border font-bb-num leading-none font-bold ${
        yellow
          ? 'border-[#c49300] bg-bb-wire-yellow'
          : 'border-[#98a3ae] bg-bb-info-gray text-bb-ink'
      } ${fresh ? 'bb-token-new' : ''}`}
      style={{ width: w, height: h, fontSize: Math.round(h * (word ? 0.4 : 0.62)) }}
    >
      {yellow ? null : word ? t(WORD_MARK[value]) : value}
    </div>
  );
}
